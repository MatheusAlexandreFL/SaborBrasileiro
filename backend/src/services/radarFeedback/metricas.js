/**
 * Métricas puras do Radar de Feedbacks. Nenhuma função aqui acessa banco
 * ou rede, para que possam ser testadas e reproduzidas facilmente.
 *
 * Convenção: quando o denominador é zero, o valor é `null` ("não calculável"),
 * nunca 0 nem 100%, para não fabricar resultados.
 */

export function dividirSeguro(numerador, denominador) {
    if (!denominador) return null;
    return numerador / denominador;
}

const arred = (v, casas = 4) => (v === null || v === undefined ? null : Math.round(v * 10 ** casas) / 10 ** casas);

/** Acurácia = previsões corretas / total avaliado. */
export function acuracia(pares) {
    const total = pares.length;
    const corretos = pares.filter((p) => p.previsto !== null && p.previsto !== undefined && p.previsto === p.referencia).length;
    return { corretos, total, valor: arred(dividirSeguro(corretos, total)) };
}

/**
 * Precisão e recall para uma classe positiva (ex.: prioridade "alta").
 * Precisão = VP / (VP + FP); Recall = VP / (VP + FN).
 */
export function precisaoRecall(pares, classePositiva) {
    let vp = 0, fp = 0, fn = 0, vn = 0;
    for (const { previsto, referencia } of pares) {
        const prevPos = previsto === classePositiva;
        const refPos = referencia === classePositiva;
        if (prevPos && refPos) vp++;
        else if (prevPos && !refPos) fp++;
        else if (!prevPos && refPos) fn++;
        else vn++;
    }
    const precisao = dividirSeguro(vp, vp + fp);
    const recall = dividirSeguro(vp, vp + fn);
    const f1 = precisao !== null && recall !== null && precisao + recall > 0
        ? (2 * precisao * recall) / (precisao + recall)
        : null;
    return { vp, fp, fn, vn, precisao: arred(precisao), recall: arred(recall), f1: arred(f1) };
}

/** Redução de tempo (%) = (manual − IA com revisão) / manual × 100. Pode ser negativa. */
export function reducaoTempoPercentual(tempoManualMs, tempoIaComRevisaoMs) {
    if (!(tempoManualMs > 0) || tempoIaComRevisaoMs === null || tempoIaComRevisaoMs === undefined) return null;
    return arred(((tempoManualMs - tempoIaComRevisaoMs) / tempoManualMs) * 100, 2);
}

/** Pares (referência → previsto) mais frequentes entre os erros. */
export function principaisErros(pares, limite = 5) {
    const contagem = new Map();
    for (const { previsto, referencia } of pares) {
        if (previsto === referencia) continue;
        const chave = `${referencia} → ${previsto ?? 'sem_previsao'}`;
        contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    }
    return [...contagem.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limite)
        .map(([par, quantidade]) => ({ par, quantidade }));
}

/** Valores finais: revisão humana, quando existe, prevalece sobre a IA. */
export function categoriaFinal(a) {
    return a.revisao_categoria ?? a.ia_categoria ?? null;
}
export function prioridadeFinal(a) {
    return a.revisao_prioridade ?? a.ia_prioridade ?? null;
}

export function foiCorrigida(a) {
    if (!a.revisado_em) return false;
    return (a.revisao_categoria && a.revisao_categoria !== a.ia_categoria)
        || (a.revisao_prioridade && a.revisao_prioridade !== a.ia_prioridade)
        || false;
}

/**
 * Compara a previsão ORIGINAL da IA e o resultado FINAL (pós-revisão)
 * com rótulos de referência independentes.
 *
 * @param {object[]} analises linhas de radar_analises (com ia_* e revisao_*)
 * @param {Map<string, object>} rotulosPorId rótulos de referência indexados por origem_id
 */
export function avaliarContraReferencia(analises, rotulosPorId) {
    const comRef = analises.filter((a) => rotulosPorId.has(a.origem_id));
    if (!comRef.length) return null;

    const ref = (a) => rotulosPorId.get(a.origem_id);

    const paresCategoriaIa = comRef.map((a) => ({ previsto: a.ia_categoria ?? null, referencia: ref(a).categoria_principal }));
    const paresPrioridadeIa = comRef.map((a) => ({ previsto: a.ia_prioridade ?? null, referencia: ref(a).prioridade }));
    const paresSeguranca = comRef.map((a) => ({
        previsto: a.ia_suspeita_seguranca ? 'sim' : 'nao',
        referencia: ref(a).suspeita_seguranca_alimentar ? 'sim' : 'nao'
    }));

    // Acurácia "flexível": acerta se a categoria principal da IA é a principal OU uma secundária da referência.
    const flexCorretos = comRef.filter((a) => {
        const r = ref(a);
        return a.ia_categoria && (a.ia_categoria === r.categoria_principal || (r.categorias_secundarias ?? []).includes(a.ia_categoria));
    }).length;

    const revisadas = comRef.filter((a) => a.revisado_em);
    const paresCategoriaFinal = comRef.map((a) => ({ previsto: categoriaFinal(a), referencia: ref(a).categoria_principal }));
    const paresPrioridadeFinal = comRef.map((a) => ({ previsto: prioridadeFinal(a), referencia: ref(a).prioridade }));

    const errosDetalhados = comRef
        .filter((a) => a.ia_categoria !== ref(a).categoria_principal || a.ia_prioridade !== ref(a).prioridade)
        .map((a) => ({
            analise_id: a.id,
            origem_id: a.origem_id,
            texto: a.texto,
            ia_categoria: a.ia_categoria ?? null,
            ia_prioridade: a.ia_prioridade ?? null,
            ref_categoria: ref(a).categoria_principal,
            ref_prioridade: ref(a).prioridade,
            ref_justificativa: ref(a).justificativa,
            erro_ia: a.ia_erro_codigo ?? null
        }));

    return {
        total_com_referencia: comRef.length,
        falhas_ia: comRef.filter((a) => !a.ia_categoria).length,
        ia: {
            acuracia_categoria: acuracia(paresCategoriaIa),
            acuracia_categoria_flexivel: { corretos: flexCorretos, total: comRef.length, valor: arred(dividirSeguro(flexCorretos, comRef.length)) },
            acuracia_prioridade: acuracia(paresPrioridadeIa),
            prioridade_alta: precisaoRecall(paresPrioridadeIa, 'alta'),
            suspeita_seguranca: precisaoRecall(paresSeguranca, 'sim'),
            principais_erros_categoria: principaisErros(paresCategoriaIa),
            principais_erros_prioridade: principaisErros(paresPrioridadeIa)
        },
        pos_revisao: {
            itens_revisados: revisadas.length,
            acuracia_categoria: acuracia(paresCategoriaFinal),
            acuracia_prioridade: acuracia(paresPrioridadeFinal),
            prioridade_alta: precisaoRecall(paresPrioridadeFinal, 'alta')
        },
        erros_detalhados: errosDetalhados
    };
}

function contarPor(lista, chaveFn) {
    const m = {};
    for (const item of lista) {
        const k = chaveFn(item);
        if (k === null || k === undefined) continue;
        m[k] = (m[k] ?? 0) + 1;
    }
    return m;
}

const ehProblema = (a) => prioridadeFinal(a) === 'alta' || prioridadeFinal(a) === 'media' || ['negativo', 'misto'].includes(a.ia_sentimento);

/**
 * Indicadores agregados (usando valores finais) para painel e gráficos.
 */
export function agregarIndicadores(analises) {
    const validas = analises.filter((a) => categoriaFinal(a));
    const problemas = validas.filter(ehProblema);

    const agrupar = (chaveFn) => {
        const grupos = new Map();
        for (const a of validas) {
            const k = chaveFn(a);
            if (!k) continue;
            if (!grupos.has(k)) grupos.set(k, []);
            grupos.get(k).push(a);
        }
        return [...grupos.entries()].map(([nome, itens]) => {
            const probs = itens.filter(ehProblema);
            const cats = contarPor(probs, categoriaFinal);
            const topCategoria = Object.entries(cats).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
            const notas = itens.map((i) => Number(i.nota)).filter((n) => Number.isFinite(n) && n > 0);
            return {
                nome,
                total: itens.length,
                problemas: probs.length,
                alta: itens.filter((i) => prioridadeFinal(i) === 'alta').length,
                suspeitas_seguranca: itens.filter((i) => i.ia_suspeita_seguranca).length,
                nota_media: notas.length ? arred(notas.reduce((s, n) => s + n, 0) / notas.length, 2) : null,
                categoria_mais_recorrente: topCategoria
            };
        }).sort((x, y) => y.alta - x.alta || y.problemas - x.problemas || x.nome.localeCompare(y.nome));
    };

    // Problemas recorrentes: categorias com >= 2 ocorrências entre os problemas.
    const porCategoriaProblemas = contarPor(problemas, categoriaFinal);
    const recorrentes = Object.entries(porCategoriaProblemas)
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1])
        .map(([categoria, quantidade]) => ({
            categoria,
            quantidade,
            alta: problemas.filter((a) => categoriaFinal(a) === categoria && prioridadeFinal(a) === 'alta').length,
            restaurantes: [...new Set(problemas.filter((a) => categoriaFinal(a) === categoria).map((a) => a.restaurante).filter(Boolean))]
        }));

    return {
        total: analises.length,
        analisadas_com_sucesso: validas.length,
        falhas: analises.length - validas.length,
        requer_revisao: analises.filter((a) => a.requer_revisao).length,
        revisadas: analises.filter((a) => a.revisado_em).length,
        pendentes_revisao: analises.filter((a) => a.requer_revisao && !a.revisado_em).length,
        corrigidas: analises.filter(foiCorrigida).length,
        ambiguas: analises.filter((a) => a.ia_ambigua).length,
        evidencias_invalidas: analises.filter((a) => a.ia_categoria && a.ia_evidencia_valida === false).length,
        suspeitas_seguranca: analises.filter((a) => a.ia_suspeita_seguranca).length,
        por_categoria: contarPor(validas, categoriaFinal),
        por_prioridade: contarPor(validas, prioridadeFinal),
        por_sentimento: contarPor(validas, (a) => a.ia_sentimento),
        problemas_recorrentes: recorrentes,
        por_restaurante: agrupar((a) => a.restaurante),
        por_prato: agrupar((a) => a.prato)
    };
}

/**
 * Comparação de tempo processo manual × assistido por IA, na MESMA amostra:
 * considera apenas os itens que foram classificados na sessão manual.
 *
 * Tempo IA com revisão = (tempo de processamento rateado por item) + tempo de revisão humana desses itens.
 */
export function compararTempo({ analises, tempoProcessamentoMs, classificacoesManuais }) {
    const total = analises.length;
    const revisadas = analises.filter((a) => a.revisado_em);
    const tempoRevisaoTotal = revisadas.reduce((s, a) => s + (Number(a.revisao_tempo_ms) || 0), 0);

    const base = {
        tempo_processamento_ms: tempoProcessamentoMs ?? null,
        tempo_revisao_total_ms: tempoRevisaoTotal,
        itens_revisados: revisadas.length,
        itens_que_exigiam_revisao: analises.filter((a) => a.requer_revisao).length,
        pendentes_revisao: analises.filter((a) => a.requer_revisao && !a.revisado_em).length,
        mesma_amostra: null
    };

    if (!classificacoesManuais?.length || !total || !(tempoProcessamentoMs >= 0)) return base;

    const porOrigem = new Map(analises.map((a) => [a.origem_id, a]));
    const comuns = classificacoesManuais.filter((m) => porOrigem.has(m.origem_id));
    if (!comuns.length) return base;

    const manualMs = comuns.reduce((s, m) => s + (Number(m.tempo_ms) || 0), 0);
    const processamentoRateadoMs = (tempoProcessamentoMs / total) * comuns.length;
    const revisaoMs = comuns.reduce((s, m) => {
        const a = porOrigem.get(m.origem_id);
        return s + (a.revisado_em ? Number(a.revisao_tempo_ms) || 0 : 0);
    }, 0);
    const pendentesNaAmostra = comuns.filter((m) => {
        const a = porOrigem.get(m.origem_id);
        return a.requer_revisao && !a.revisado_em;
    }).length;
    const iaComRevisaoMs = processamentoRateadoMs + revisaoMs;

    return {
        ...base,
        mesma_amostra: {
            itens: comuns.length,
            tempo_manual_ms: manualMs,
            tempo_processamento_rateado_ms: Math.round(processamentoRateadoMs),
            tempo_revisao_ms: revisaoMs,
            tempo_ia_com_revisao_ms: Math.round(iaComRevisaoMs),
            reducao_percentual: reducaoTempoPercentual(manualMs, iaComRevisaoMs),
            pendentes_revisao_na_amostra: pendentesNaAmostra,
            aviso: pendentesNaAmostra > 0
                ? `${pendentesNaAmostra} item(ns) da amostra exigem revisão e ainda não foram revisados: a redução está superestimada.`
                : null
        }
    };
}
