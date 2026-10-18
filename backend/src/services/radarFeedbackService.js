import database from '../database/exports.js';
import { analisarLote, resolverModo } from './radarFeedback/analisador.js';
import { obterConfiguracaoLLM } from './radarFeedback/clienteLLM.js';
import { carregarAvaliacoesDemo, carregarRotulosReferencia } from './radarFeedback/dataset.js';
import { agregarIndicadores, avaliarContraReferencia, compararTempo, acuracia, precisaoRecall } from './radarFeedback/metricas.js';
import {
    CATEGORIAS, ROTULOS_CATEGORIA, PRIORIDADES, CRITERIOS_PRIORIDADE, LIMITES, VERSAO_PROMPT
} from './radarFeedback/taxonomia.js';

/** Erro de domínio com status HTTP explícito. */
export class ErroRadar extends Error {
    constructor(mensagem, status = 400) {
        super(mensagem);
        this.status = status;
    }
}

const ehAdmin = (usuario) => usuario?.tipoUsuario?.toLowerCase() === 'admin';

const parseJson = (v, padrao) => {
    if (v === null || v === undefined) return padrao;
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch { return padrao; }
};

function obterConfiguracao() {
    const cfgGemini = obterConfiguracaoLLM(process.env, 'gemini');
    const cfgOpenai = obterConfiguracaoLLM(process.env, 'openai');
    const modoPadrao = cfgGemini.configurado
        ? 'gemini'
        : cfgOpenai.configurado
            ? 'openai'
            : 'simulado';
    return {
        gemini_configurado: cfgGemini.configurado,
        modelo_gemini: cfgGemini.configurado ? cfgGemini.modelo : null,
        openai_configurado: cfgOpenai.configurado,
        modelo: cfgOpenai.configurado ? cfgOpenai.modelo : (cfgGemini.configurado ? cfgGemini.modelo : null),
        modo_padrao: modoPadrao,
        versao_prompt: VERSAO_PROMPT,
        limites: LIMITES,
        categorias: CATEGORIAS.map((c) => ({ valor: c, rotulo: ROTULOS_CATEGORIA[c] })),
        prioridades: PRIORIDADES,
        criterios_prioridade: CRITERIOS_PRIORIDADE
    };
}

/** Somente entradas: rótulos de referência não são expostos aqui. */
function obterDemo() {
    return carregarAvaliacoesDemo();
}

async function carregarItensDoBanco(usuario, idRestaurante) {
    let query = database('avaliacoes')
        .join('restaurantes', 'avaliacoes.id_restaurante', 'restaurantes.id')
        .leftJoin('pratos', 'avaliacoes.id_prato', 'pratos.id')
        .select(
            'avaliacoes.id',
            'avaliacoes.id_restaurante',
            'avaliacoes.nota',
            'avaliacoes.comentario',
            'restaurantes.nome as restaurante_nome',
            'restaurantes.usuario_id as dono_id',
            'pratos.nome as prato_nome'
        )
        .orderBy('avaliacoes.created_at', 'desc')
        .limit(LIMITES.maxItensPorLote);

    if (!ehAdmin(usuario)) {
        // Dono só analisa avaliações dos próprios restaurantes.
        query = query.where('restaurantes.usuario_id', usuario.id);
    }
    if (idRestaurante) {
        query = query.where('avaliacoes.id_restaurante', idRestaurante);
    }

    const linhas = await query;
    // Não enviamos nome/foto de usuário ao modelo: apenas texto, nota, restaurante e prato.
    return linhas
        .filter((l) => typeof l.comentario === 'string' && l.comentario.trim().length >= LIMITES.minCaracteresTexto)
        .map((l) => ({
            origem_id: `AV-${l.id}`,
            id_avaliacao: l.id,
            id_restaurante: l.id_restaurante,
            restaurante: l.restaurante_nome,
            prato: l.prato_nome ?? null,
            nota: l.nota !== null ? Number(l.nota) : null,
            texto: l.comentario.slice(0, LIMITES.maxCaracteresTexto)
        }));
}

function linhaDeAnalise(execucaoId, item, r) {
    return {
        execucao_id: execucaoId,
        origem_id: item.origem_id,
        id_avaliacao: item.id_avaliacao ?? null,
        id_restaurante: item.id_restaurante ?? null,
        restaurante: item.restaurante?.slice(0, 150) ?? null,
        prato: item.prato?.slice(0, 150) ?? null,
        nota: item.nota ?? null,
        texto: item.texto,
        ia_categoria: r.sucesso ? r.categoria_principal : null,
        ia_categorias_secundarias: r.sucesso ? JSON.stringify(r.categorias_secundarias) : null,
        ia_prioridade: r.sucesso ? r.prioridade : null,
        ia_sentimento: r.sucesso ? r.sentimento : null,
        ia_suspeita_seguranca: r.sucesso ? r.suspeita_seguranca_alimentar : false,
        ia_ambigua: r.sucesso ? r.ambigua : false,
        ia_confianca: r.sucesso ? r.confianca : null,
        ia_resumo: r.sucesso ? r.resumo : null,
        ia_evidencia: r.sucesso ? r.evidencia : null,
        ia_evidencia_valida: r.sucesso ? r.evidencia_valida : null,
        ia_acao_recomendada: r.sucesso ? r.acao_recomendada : null,
        ia_justificativa: r.sucesso ? r.justificativa_prioridade : null,
        ia_resposta_bruta: r.resposta_bruta ?? null,
        ia_erro_codigo: r.sucesso ? null : r.erro_codigo,
        ia_erro_mensagem: r.sucesso ? null : r.erro_mensagem,
        ia_tentativas: r.tentativas ?? null,
        ia_duracao_ms: r.duracao_ms ?? null,
        requer_revisao: r.requer_revisao,
        motivos_revisao: JSON.stringify(r.motivos_revisao ?? [])
    };
}

/**
 * Executa uma análise em lote e persiste execução + previsões originais.
 * @param {{ id: number, tipoUsuario: string }} usuario
 * @param {{ fonte: 'demo'|'avaliacoes'|'manual', modo?: string, itens?: object[], id_restaurante?: number }} dados
 * @param {object} [dependencias] injeção para testes (fetchImpl, esperar)
 */
async function criarExecucao(usuario, dados, dependencias = {}) {
    let modoResolvido;
    try {
        modoResolvido = resolverModo(dados.modo);
    } catch (e) {
        throw new ErroRadar(e.message, 400);
    }

    let itens;
    let datasetVersao = null;
    if (dados.fonte === 'demo') {
        const demo = carregarAvaliacoesDemo();
        itens = demo.avaliacoes;
        datasetVersao = demo.versao;
    } else if (dados.fonte === 'avaliacoes') {
        if (dados.id_restaurante && !ehAdmin(usuario)) {
            const rest = await database('restaurantes').where({ id: dados.id_restaurante }).first();
            if (!rest) throw new ErroRadar('Restaurante não encontrado.', 404);
            if (String(rest.usuario_id) !== String(usuario.id)) {
                throw new ErroRadar('Você não tem permissão para analisar este restaurante.', 403);
            }
        }
        itens = await carregarItensDoBanco(usuario, dados.id_restaurante);
        if (!itens.length) throw new ErroRadar('Nenhuma avaliação com comentário encontrada para análise.', 404);
    } else {
        itens = dados.itens.map((it, i) => ({
            origem_id: `MAN-${i + 1}`,
            restaurante: it.restaurante?.trim() || null,
            prato: it.prato?.trim() || null,
            nota: it.nota ?? null,
            texto: it.texto.trim()
        }));
    }

    const { resultados, tempo_processamento_ms, total_falhas } = await analisarLote(itens, {
        modo: modoResolvido.modo,
        config: modoResolvido.config,
        concorrencia: 4,
        ...dependencias
    });

    const status = total_falhas === 0 ? 'concluida' : total_falhas === itens.length ? 'falhou' : 'concluida_com_falhas';

    const execucaoId = await database.transaction(async (trx) => {
        const [id] = await trx('radar_execucoes').insert({
            usuario_id: usuario.id,
            fonte: dados.fonte,
            modo: modoResolvido.modo,
            modelo: modoResolvido.modelo,
            versao_prompt: VERSAO_PROMPT,
            dataset_versao: datasetVersao,
            total_itens: itens.length,
            total_falhas,
            tempo_processamento_ms,
            status
        });
        const linhas = itens.map((item, i) => linhaDeAnalise(id, item, resultados[i]));
        await trx.batchInsert('radar_analises', linhas, 30);
        return id;
    });

    return obterExecucao(usuario, execucaoId);
}

async function listarExecucoes(usuario) {
    let query = database('radar_execucoes')
        .join('usuarios', 'radar_execucoes.usuario_id', 'usuarios.id')
        .select('radar_execucoes.*', 'usuarios.nome as usuario_nome')
        .orderBy('radar_execucoes.id', 'desc')
        .limit(50);
    if (!ehAdmin(usuario)) query = query.where('radar_execucoes.usuario_id', usuario.id);
    return query;
}

async function carregarExecucaoAutorizada(usuario, id) {
    const execucao = await database('radar_execucoes').where({ id }).first();
    if (!execucao) throw new ErroRadar('Execução não encontrada.', 404);
    if (!ehAdmin(usuario) && String(execucao.usuario_id) !== String(usuario.id)) {
        throw new ErroRadar('Você não tem permissão para acessar esta execução.', 403);
    }
    return execucao;
}

function normalizarAnalise(a) {
    return {
        ...a,
        nota: a.nota !== null ? Number(a.nota) : null,
        ia_confianca: a.ia_confianca !== null ? Number(a.ia_confianca) : null,
        ia_suspeita_seguranca: Boolean(a.ia_suspeita_seguranca),
        ia_ambigua: Boolean(a.ia_ambigua),
        ia_evidencia_valida: a.ia_evidencia_valida === null ? null : Boolean(a.ia_evidencia_valida),
        requer_revisao: Boolean(a.requer_revisao),
        revisao_suspeita_seguranca: a.revisao_suspeita_seguranca === null ? null : Boolean(a.revisao_suspeita_seguranca),
        ia_categorias_secundarias: parseJson(a.ia_categorias_secundarias, []),
        motivos_revisao: parseJson(a.motivos_revisao, [])
    };
}

async function obterExecucao(usuario, id, { sessaoManualId } = {}) {
    const execucao = await carregarExecucaoAutorizada(usuario, id);
    const analises = (await database('radar_analises').where({ execucao_id: id }).orderBy('id')).map(normalizarAnalise);

    let avaliacao = null;
    if (execucao.fonte === 'demo') {
        avaliacao = avaliarContraReferencia(analises, carregarRotulosReferencia().porId);
    }

    // Sessão manual usada na comparação de tempo: a indicada, ou a mais recente do usuário.
    let sessao = null;
    let classificacoesManuais = [];
    if (execucao.fonte === 'demo') {
        let q = database('radar_sessoes_manuais').where({ usuario_id: usuario.id });
        if (sessaoManualId) q = database('radar_sessoes_manuais').where({ id: sessaoManualId, usuario_id: usuario.id });
        sessao = await q.orderBy('id', 'desc').first() ?? null;
        if (sessao) classificacoesManuais = await database('radar_classificacoes_manuais').where({ sessao_id: sessao.id });
    }

    return {
        execucao: { ...execucao, simulado: execucao.modo === 'simulado' },
        analises,
        indicadores: agregarIndicadores(analises),
        avaliacao_referencia: avaliacao,
        comparacao_tempo: {
            sessao_manual_id: sessao?.id ?? null,
            ...compararTempo({
                analises,
                tempoProcessamentoMs: execucao.tempo_processamento_ms,
                classificacoesManuais
            })
        }
    };
}

async function revisarAnalise(usuario, analiseId, dados) {
    const analise = await database('radar_analises').where({ id: analiseId }).first();
    if (!analise) throw new ErroRadar('Análise não encontrada.', 404);
    await carregarExecucaoAutorizada(usuario, analise.execucao_id);

    const tempo = Math.min(Math.max(Math.round(dados.tempo_revisao_ms ?? 0), 0), LIMITES.maxTempoMsPorItem);

    await database('radar_analises').where({ id: analiseId }).update({
        revisao_categoria: dados.categoria,
        revisao_prioridade: dados.prioridade,
        revisao_suspeita_seguranca: typeof dados.suspeita_seguranca === 'boolean' ? dados.suspeita_seguranca : null,
        revisao_comentario: dados.comentario?.trim() || null,
        // Revisões repetidas acumulam o esforço humano total.
        revisao_tempo_ms: (Number(analise.revisao_tempo_ms) || 0) + tempo,
        revisado_por: usuario.id,
        revisado_em: database.fn.now()
    });

    return normalizarAnalise(await database('radar_analises').where({ id: analiseId }).first());
}

async function registrarSessaoManual(usuario, dados) {
    const demo = carregarAvaliacoesDemo();
    const idsValidos = new Set(demo.avaliacoes.map((a) => a.origem_id));
    const invalidos = dados.classificacoes.filter((c) => !idsValidos.has(c.origem_id));
    if (invalidos.length) {
        throw new ErroRadar(`origem_id desconhecido no dataset de demonstração: ${invalidos.map((c) => c.origem_id).join(', ')}.`, 400);
    }
    const unicos = new Set(dados.classificacoes.map((c) => c.origem_id));
    if (unicos.size !== dados.classificacoes.length) throw new ErroRadar('Há avaliações repetidas na sessão manual.', 400);

    const tempoTotal = dados.classificacoes.reduce((s, c) => s + c.tempo_ms, 0);

    const sessaoId = await database.transaction(async (trx) => {
        const [id] = await trx('radar_sessoes_manuais').insert({
            usuario_id: usuario.id,
            dataset_versao: demo.versao,
            total_itens: dados.classificacoes.length,
            tempo_total_ms: tempoTotal
        });
        await trx.batchInsert('radar_classificacoes_manuais', dados.classificacoes.map((c) => ({
            sessao_id: id,
            origem_id: c.origem_id,
            categoria: c.categoria,
            prioridade: c.prioridade,
            tempo_ms: Math.round(c.tempo_ms)
        })), 30);
        return id;
    });

    return (await listarSessoesManuais(usuario)).find((s) => s.id === sessaoId);
}

/** Lista sessões manuais com a qualidade da classificação humana vs. referência. */
async function listarSessoesManuais(usuario) {
    const sessoes = await database('radar_sessoes_manuais').where({ usuario_id: usuario.id }).orderBy('id', 'desc').limit(20);
    if (!sessoes.length) return [];
    const classificacoes = await database('radar_classificacoes_manuais').whereIn('sessao_id', sessoes.map((s) => s.id));
    const ref = carregarRotulosReferencia().porId;

    return sessoes.map((s) => {
        const itens = classificacoes.filter((c) => c.sessao_id === s.id && ref.has(c.origem_id));
        const paresCat = itens.map((c) => ({ previsto: c.categoria, referencia: ref.get(c.origem_id).categoria_principal }));
        const paresPri = itens.map((c) => ({ previsto: c.prioridade, referencia: ref.get(c.origem_id).prioridade }));
        return {
            ...s,
            tempo_medio_ms: s.total_itens ? Math.round(s.tempo_total_ms / s.total_itens) : null,
            acuracia_categoria: acuracia(paresCat),
            acuracia_prioridade: acuracia(paresPri),
            prioridade_alta: precisaoRecall(paresPri, 'alta')
        };
    });
}

export default {
    obterConfiguracao,
    obterDemo,
    criarExecucao,
    listarExecucoes,
    obterExecucao,
    revisarAnalise,
    registrarSessaoManual,
    listarSessoesManuais
};
