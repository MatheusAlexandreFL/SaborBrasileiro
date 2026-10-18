import test from 'node:test';
import assert from 'node:assert/strict';

import { CATEGORIAS, PRIORIDADES } from '../src/services/radarFeedback/taxonomia.js';
import {
    validarRespostaClassificacao,
    evidenciaExisteNoTexto,
    motivosDeRevisao
} from '../src/services/radarFeedback/validacaoResposta.js';
import {
    classificarComLLM,
    ErroLLM,
    sanitizarMensagem,
    montarMensagemUsuario
} from '../src/services/radarFeedback/clienteLLM.js';
import { analisarItem, analisarLote, resolverModo } from '../src/services/radarFeedback/analisador.js';
import {
    acuracia,
    precisaoRecall,
    reducaoTempoPercentual,
    avaliarContraReferencia,
    compararTempo,
    agregarIndicadores
} from '../src/services/radarFeedback/metricas.js';
import { carregarAvaliacoesDemo, carregarRotulosReferencia } from '../src/services/radarFeedback/dataset.js';
import validarRadarFeedback from '../src/middleware/validarRadarFeedback.js';
import autorizarPerfis from '../src/middleware/autorizarPerfis.js';

function criarMockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; }
    };
}

function respostaValidaBase(overrides = {}) {
    return {
        categoria_principal: 'qualidade_preparo',
        categorias_secundarias: ['espera'],
        prioridade: 'media',
        sentimento: 'negativo',
        suspeita_seguranca_alimentar: false,
        ambigua: false,
        confianca: 0.85,
        resumo: 'Cliente relatou prato frio após espera.',
        evidencia: 'chegou frio e murcho',
        acao_recomendada: 'Revisar tempo de expedição da fritura.',
        justificativa_prioridade: 'Prato mal executado sem risco à saúde.',
        ...overrides
    };
}

test('Validação de schema aceita resposta válida e deduplica categoria secundária igual à principal', () => {
    const r = validarRespostaClassificacao(respostaValidaBase({
        categorias_secundarias: ['qualidade_preparo', 'espera', 'espera']
    }));
    assert.equal(r.valido, true);
    assert.deepEqual(r.valor.categorias_secundarias, ['espera']);
});

test('Validação de schema rejeita categorias fora do enum, prioridade inválida e campos ausentes', () => {
    const invalida = validarRespostaClassificacao({
        ...respostaValidaBase(),
        categoria_principal: 'inexistente',
        prioridade: 'urgente',
        confianca: 1.5,
        evidencia: '   '
    });
    assert.equal(invalida.valido, false);
    assert.ok(invalida.erros.some((e) => e.includes('categoria_principal')));
    assert.ok(invalida.erros.some((e) => e.includes('prioridade')));
    assert.ok(invalida.erros.some((e) => e.includes('confianca')));
    assert.ok(invalida.erros.some((e) => e.includes('evidencia')));
});

test('Verificação de evidência exige trecho literal do texto original e detecta alucinação', () => {
    const texto = 'O acarajé chegou frio e murcho, parecia ter sido frito horas antes.';
    assert.equal(evidenciaExisteNoTexto('"chegou frio e murcho..."', texto), true);
    assert.equal(evidenciaExisteNoTexto('ACARAJÉ CHEGOU FRIO', texto), true);
    // Paráfrase inventada pelo modelo não existe literalmente no texto
    assert.equal(evidenciaExisteNoTexto('a comida veio gelada', texto), false);
    assert.equal(evidenciaExisteNoTexto('ab', texto), false);
});

test('Regras de revisão destacam segurança alimentar, ambiguidade, evidência inválida e baixa confiança', () => {
    const c = validarRespostaClassificacao(respostaValidaBase({
        suspeita_seguranca_alimentar: true,
        prioridade: 'alta',
        ambigua: true,
        confianca: 0.45
    })).valor;

    const motivos = motivosDeRevisao(c, { evidenciaValida: false });
    assert.deepEqual(
        motivos.sort(),
        ['avaliacao_ambigua', 'baixa_confianca', 'evidencia_invalida', 'prioridade_alta', 'suspeita_seguranca_alimentar'].sort()
    );
});

test('Avaliações ambíguas ou apenas com sentimento negativo ("Péssimo!!!") não viram prioridade alta sem evidência', async () => {
    const item = { origem_id: 'FB-052', texto: 'Péssimo!!!', nota: 1, restaurante: 'Cantinho Baiano (fictício)' };
    const r = await analisarItem(item, { modo: 'simulado' });
    assert.equal(r.sucesso, true);
    assert.notEqual(r.prioridade, 'alta');
    assert.equal(r.ambigua, true);
    assert.equal(r.requer_revisao, true);
    assert.ok(r.motivos_revisao.includes('avaliacao_ambigua'));
});

test('Middleware valida tamanho de lote, texto vazio, fonte inválida e bloqueia cliente comum', () => {
    // Cliente comum bloqueado por autorizarPerfis
    const middlewareRole = autorizarPerfis('dono', 'admin');
    const resRole = criarMockRes();
    let chamouNext = false;
    middlewareRole({ usuario: { id: 1, tipoUsuario: 'cliente' } }, resRole, () => { chamouNext = true; });
    assert.equal(chamouNext, false);
    assert.equal(resRole.statusCode, 403);

    // Lote acima do limite
    const resLote = criarMockRes();
    validarRadarFeedback.validarExecucao(
        { body: { fonte: 'manual', itens: Array.from({ length: 61 }, () => ({ texto: 'Texto válido' })) } },
        resLote,
        () => {}
    );
    assert.equal(resLote.statusCode, 400);
    assert.match(resLote.body.error, /limite/i);

    // Texto curto demais
    const resCurto = criarMockRes();
    validarRadarFeedback.validarExecucao(
        { body: { fonte: 'manual', itens: [{ texto: 'oi' }] } },
        resCurto,
        () => {}
    );
    assert.equal(resCurto.statusCode, 400);

    // Revisão com tempo negativo
    const resRev = criarMockRes();
    validarRadarFeedback.validarRevisao(
        { body: { categoria: 'atendimento', prioridade: 'media', tempo_revisao_ms: -5 } },
        resRev,
        () => {}
    );
    assert.equal(resRev.statusCode, 400);
});

test('Cliente LLM trata 429 com retry, timeout, JSON malformado e nunca vaza a chave em erros', async () => {
    const config = {
        configurado: true,
        apiKey: 'sk-test-chave-secreta-123456789',
        modelo: 'gpt-4o-mini',
        url: 'https://api.openai.com/v1/chat/completions',
        timeoutMs: 50,
        maxTentativas: 2
    };

    // 1) 429 na 1ª tentativa e sucesso na 2ª
    let chamadas = 0;
    const fetch429DepoisOk = async () => {
        chamadas++;
        if (chamadas === 1) {
            return {
                ok: false,
                status: 429,
                headers: new Map([['retry-after', '0']]),
                json: async () => ({ error: { message: 'Rate limit com sk-test-chave-secreta-123456789' } })
            };
        }
        return {
            ok: true,
            status: 200,
            json: async () => ({
                model: 'gpt-4o-mini',
                choices: [{ message: { content: JSON.stringify(respostaValidaBase()) } }]
            })
        };
    };

    const ok = await classificarComLLM(
        { texto: 'O acarajé chegou frio e murcho.' },
        { config, fetchImpl: fetch429DepoisOk, esperar: async () => {} }
    );
    assert.equal(ok.tentativas, 2);
    assert.equal(ok.dados.categoria_principal, 'qualidade_preparo');

    // 2) JSON malformado não tenta novamente e retorna resposta_invalida
    const fetchJsonRuim = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '{json quebrado' } }] })
    });
    await assert.rejects(
        () => classificarComLLM({ texto: 'Teste' }, { config, fetchImpl: fetchJsonRuim, esperar: async () => {} }),
        (err) => err instanceof ErroLLM && err.codigo === 'resposta_invalida'
    );

    // 3) Timeout (AbortError)
    const fetchTimeout = (_url, opts) => new Promise((_, reject) => {
        opts.signal.addEventListener('abort', () => {
            const e = new Error('The operation was aborted');
            e.name = 'AbortError';
            reject(e);
        });
    });
    await assert.rejects(
        () => classificarComLLM({ texto: 'Teste' }, { config: { ...config, timeoutMs: 10, maxTentativas: 1 }, fetchImpl: fetchTimeout }),
        (err) => err instanceof ErroLLM && err.codigo === 'timeout'
    );

    // 4) Sanitização de chave
    assert.ok(!sanitizarMensagem('Erro com sk-proj-ABCDEF123456 e Bearer tok_secreto').includes('ABCDEF123456'));
    assert.ok(!sanitizarMensagem('Bearer tok_secreto').includes('tok_secreto'));
});

test('Pipeline marca evidência alucinada como inválida e não derruba o lote quando um item falha na API', async () => {
    const config = {
        configurado: true,
        apiKey: 'sk-test-123456',
        modelo: 'gpt-4o-mini',
        url: 'https://api.openai.com/v1/chat/completions',
        timeoutMs: 500,
        maxTentativas: 1
    };

    let idx = 0;
    const fetchMisto = async () => {
        idx++;
        if (idx === 1) {
            // Evidência inventada (não está no texto original)
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    choices: [{ message: { content: JSON.stringify(respostaValidaBase({ evidencia: 'frase inventada pelo modelo' })) } }]
                })
            };
        }
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Falha interna' } }) };
    };

    const lote = await analisarLote(
        [
            { origem_id: 'T-1', texto: 'O acarajé chegou frio e murcho.' },
            { origem_id: 'T-2', texto: 'Demorou uma hora para chegar.' }
        ],
        { modo: 'openai', config, fetchImpl: fetchMisto, concorrencia: 1 }
    );

    assert.equal(lote.resultados.length, 2);
    assert.equal(lote.resultados[0].sucesso, true);
    assert.equal(lote.resultados[0].evidencia_valida, false);
    assert.ok(lote.resultados[0].motivos_revisao.includes('evidencia_invalida'));
    assert.equal(lote.resultados[1].sucesso, false);
    assert.equal(lote.resultados[1].erro_codigo, 'erro_api');
    assert.equal(lote.total_falhas, 1);
});

test('Métricas: fórmulas exatas, precisão != recall e tratamento de denominador zero', () => {
    assert.equal(acuracia([]).valor, null);
    assert.equal(precisaoRecall([], 'alta').precisao, null);
    assert.equal(precisaoRecall([], 'alta').recall, null);
    assert.equal(reducaoTempoPercentual(0, 100), null);

    // 2 VP, 1 FP, 3 FN → precisão = 2/3 (0.6667), recall = 2/5 (0.4)
    const pares = [
        { previsto: 'alta', referencia: 'alta' },
        { previsto: 'alta', referencia: 'alta' },
        { previsto: 'alta', referencia: 'media' },
        { previsto: 'media', referencia: 'alta' },
        { previsto: 'baixa', referencia: 'alta' },
        { previsto: 'media', referencia: 'alta' },
        { previsto: 'baixa', referencia: 'baixa' }
    ];
    const pr = precisaoRecall(pares, 'alta');
    assert.equal(pr.vp, 2);
    assert.equal(pr.fp, 1);
    assert.equal(pr.fn, 3);
    assert.equal(pr.precisao, 0.6667);
    assert.equal(pr.recall, 0.4);
    assert.notEqual(pr.precisao, pr.recall);

    // Redução de tempo: (100000 - 25000) / 100000 * 100 = 75%
    assert.equal(reducaoTempoPercentual(100000, 25000), 75);
    // Se revisão humana demorar mais que o manual, redução fica negativa
    assert.equal(reducaoTempoPercentual(10000, 15000), -50);
});

test('Dataset de demonstração separa entradas e rótulos e nunca envia rótulos ao modelo', () => {
    const demo = carregarAvaliacoesDemo();
    const rotulos = carregarRotulosReferencia();

    assert.ok(demo.avaliacoes.length >= 40 && demo.avaliacoes.length <= 60);
    assert.equal(demo.avaliacoes.length, rotulos.porId.size);

    for (const item of demo.avaliacoes) {
        assert.equal('categoria_principal' in item, false);
        assert.equal('prioridade' in item, false);
        assert.equal('justificativa' in item, false);
        const msg = JSON.parse(montarMensagemUsuario(item));
        assert.deepEqual(Object.keys(msg).sort(), ['avaliacao', 'nota', 'prato', 'restaurante']);

        const ref = rotulos.porId.get(item.origem_id);
        assert.ok(ref, `Falta rótulo para ${item.origem_id}`);
        assert.ok(CATEGORIAS.includes(ref.categoria_principal));
        assert.ok(PRIORIDADES.includes(ref.prioridade));
    }
});

test('Avaliação contra referência e pós-revisão refletem correções humanas e comparação na mesma amostra', async () => {
    const demo = carregarAvaliacoesDemo();
    const rotulos = carregarRotulosReferencia();
    const amostra = demo.avaliacoes.slice(0, 10);
    const { resultados } = await analisarLote(amostra, { modo: 'simulado' });

    const analises = resultados.map((r, i) => ({
        id: i + 1,
        origem_id: r.origem_id,
        restaurante: r.restaurante,
        prato: r.prato,
        nota: r.nota,
        texto: r.texto,
        ia_categoria: r.categoria_principal,
        ia_prioridade: r.prioridade,
        ia_sentimento: r.sentimento,
        ia_suspeita_seguranca: r.suspeita_seguranca_alimentar,
        ia_ambigua: r.ambigua,
        ia_evidencia_valida: r.evidencia_valida,
        requer_revisao: r.requer_revisao,
        revisado_em: null,
        revisao_categoria: null,
        revisao_prioridade: null,
        revisao_tempo_ms: null
    }));

    const antes = avaliarContraReferencia(analises, rotulos.porId);
    // Corrige todos os itens divergentes com o rótulo de referência
    for (const a of analises) {
        const ref = rotulos.porId.get(a.origem_id);
        if (a.ia_categoria !== ref.categoria_principal || a.ia_prioridade !== ref.prioridade) {
            a.revisado_em = new Date().toISOString();
            a.revisao_categoria = ref.categoria_principal;
            a.revisao_prioridade = ref.prioridade;
            a.revisao_tempo_ms = 4000;
        }
    }
    const depois = avaliarContraReferencia(analises, rotulos.porId);
    assert.equal(depois.pos_revisao.acuracia_categoria.valor, 1);
    assert.equal(depois.pos_revisao.acuracia_prioridade.valor, 1);
    assert.ok(depois.pos_revisao.acuracia_categoria.valor >= antes.ia.acuracia_categoria.valor);

    const comp = compararTempo({
        analises,
        tempoProcessamentoMs: 200,
        classificacoesManuais: amostra.slice(0, 5).map((a) => ({ origem_id: a.origem_id, tempo_ms: 15000 }))
    });
    assert.equal(comp.mesma_amostra.itens, 5);
    assert.equal(comp.mesma_amostra.tempo_manual_ms, 75000);
    assert.ok(typeof comp.mesma_amostra.reducao_percentual === 'number');

    const ind = agregarIndicadores(analises);
    assert.equal(ind.total, 10);
});

test('resolverModo recusa modo gemini/openai sem chave (sem fallback silencioso) e seleciona gemini quando GEMINI_API_KEY está presente', () => {
    assert.throws(() => resolverModo('gemini', {}), /GEMINI_API_KEY/);
    assert.throws(() => resolverModo('openai', {}), /OPENAI_API_KEY/);
    assert.equal(resolverModo(undefined, {}).modo, 'simulado');
    const resolvidoGemini = resolverModo(undefined, { GEMINI_API_KEY: 'AIzaSyChaveTeste123456' });
    assert.equal(resolvidoGemini.modo, 'gemini');
    assert.equal(resolvidoGemini.modelo, 'gemini-3.5-flash-lite');
    assert.ok(!sanitizarMensagem('Erro com AIzaSyChaveTeste123456').includes('ChaveTeste123456'));
});

test('Integração com banco: persiste previsão original separada da revisão humana e isola execuções entre donos', async () => {
    const { default: database } = await import('../src/database/exports.js');
    const { default: radarFeedbackService } = await import('../src/services/radarFeedbackService.js');

    const dono = await database('usuarios').where({ tipoUsuario: 'dono' }).first();
    const outroDono = await database('usuarios').where({ tipoUsuario: 'dono' }).whereNot({ id: dono.id }).first();
    assert.ok(dono, 'Seed deve conter usuário dono');

    let execucaoId;
    let sessaoId;
    try {
        const criada = await radarFeedbackService.criarExecucao(
            { id: dono.id, tipoUsuario: 'dono' },
            {
                fonte: 'manual',
                modo: 'simulado',
                itens: [
                    { restaurante: 'Restaurante Teste (fictício)', prato: 'Moqueca', nota: 1, texto: 'Encontrei um fio de cabelo no prato e demorou muito.' },
                    { restaurante: 'Restaurante Teste (fictício)', prato: 'Acarajé', nota: 2, texto: 'Nossa, que rapidez... só 50 minutos pra trazer.' }
                ]
            }
        );
        execucaoId = criada.execucao.id;
        assert.equal(criada.execucao.simulado, true);
        assert.equal(criada.analises.length, 2);

        // Outro dono não pode acessar a execução
        if (outroDono) {
            await assert.rejects(
                () => radarFeedbackService.obterExecucao({ id: outroDono.id, tipoUsuario: 'dono' }, execucaoId),
                (e) => e.status === 403
            );
        }

        // Revisão humana corrige o 2º item (ironia) mantendo ia_categoria / ia_prioridade intactos
        const alvo = criada.analises[1];
        const categoriaOriginalIA = alvo.ia_categoria;
        const prioridadeOriginalIA = alvo.ia_prioridade;

        const revisada = await radarFeedbackService.revisarAnalise(
            { id: dono.id, tipoUsuario: 'dono' },
            alvo.id,
            {
                categoria: 'espera',
                prioridade: 'media',
                suspeita_seguranca: false,
                comentario: 'Ironia sobre atraso de 50 min.',
                tempo_revisao_ms: 6200
            }
        );

        assert.equal(revisada.ia_categoria, categoriaOriginalIA);
        assert.equal(revisada.ia_prioridade, prioridadeOriginalIA);
        assert.equal(revisada.revisao_categoria, 'espera');
        assert.equal(revisada.revisao_prioridade, 'media');
        assert.equal(revisada.revisao_tempo_ms, 6200);

        // Sessão manual
        const sessao = await radarFeedbackService.registrarSessaoManual(
            { id: dono.id, tipoUsuario: 'dono' },
            {
                classificacoes: [
                    { origem_id: 'FB-001', categoria: 'higiene_seguranca_alimentar', prioridade: 'alta', tempo_ms: 14000 },
                    { origem_id: 'FB-003', categoria: 'espera', prioridade: 'media', tempo_ms: 11000 }
                ]
            }
        );
        sessaoId = sessao.id;
        assert.equal(sessao.total_itens, 2);
        assert.equal(sessao.acuracia_categoria.valor, 1);
    } finally {
        if (execucaoId) await database('radar_execucoes').where({ id: execucaoId }).del();
        if (sessaoId) await database('radar_sessoes_manuais').where({ id: sessaoId }).del();
        await database.destroy();
    }
});

