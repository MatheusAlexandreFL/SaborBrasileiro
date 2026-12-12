import { classificarComLLM, classificarSubLoteGemini, obterConfiguracaoLLM, ErroLLM } from './clienteLLM.js';
import { classificarSimulado } from './classificadorSimulado.js';
import { validarRespostaClassificacao, evidenciaExisteNoTexto, motivosDeRevisao } from './validacaoResposta.js';

/**
 * Pipeline puro (sem banco) de análise: classificar → validar schema →
 * verificar evidência → decidir revisão. Reutilizado pela API e pelo
 * script de avaliação reproduzível.
 */

export const MODOS = Object.freeze(['gemini', 'openai', 'simulado']);

function construirResultadoValidado(item, bruto, { respostaBruta = null, tentativas = 1, duracaoMs = 0 }) {
    const base = {
        origem_id: item.origem_id,
        texto: item.texto,
        restaurante: item.restaurante ?? null,
        prato: item.prato ?? null,
        nota: item.nota ?? null
    };

    const validacao = validarRespostaClassificacao(bruto);
    if (!validacao.valido) {
        return {
            ...base,
            sucesso: false,
            erro_codigo: 'schema_invalido',
            erro_mensagem: validacao.erros.join(' '),
            resposta_bruta: respostaBruta,
            tentativas,
            requer_revisao: true,
            motivos_revisao: ['resposta_invalida'],
            duracao_ms: duracaoMs
        };
    }

    const c = validacao.valor;
    const evidenciaValida = evidenciaExisteNoTexto(c.evidencia, item.texto);
    const motivos = motivosDeRevisao(c, { evidenciaValida });

    return {
        ...base,
        sucesso: true,
        ...c,
        evidencia_valida: evidenciaValida,
        requer_revisao: motivos.length > 0,
        motivos_revisao: motivos,
        resposta_bruta: respostaBruta,
        tentativas,
        duracao_ms: duracaoMs
    };
}

/**
 * @param {{ origem_id: string, texto: string, restaurante?: string, prato?: string, nota?: number }} item
 * @param {{ modo: 'gemini'|'openai'|'simulado', config?: object, fetchImpl?: typeof fetch, esperar?: Function }} opcoes
 * @returns {Promise<object>} registro de análise com a previsão ORIGINAL da IA
 */
export async function analisarItem(item, opcoes) {
    const inicio = Date.now();
    const base = {
        origem_id: item.origem_id,
        texto: item.texto,
        restaurante: item.restaurante ?? null,
        prato: item.prato ?? null,
        nota: item.nota ?? null
    };

    let bruto;
    let respostaBruta = null;
    let tentativas = 1;
    try {
        if (opcoes.modo === 'openai' || opcoes.modo === 'gemini') {
            const r = await classificarComLLM(item, opcoes);
            bruto = r.dados;
            respostaBruta = r.respostaBruta;
            tentativas = r.tentativas;
        } else {
            bruto = classificarSimulado(item);
            respostaBruta = JSON.stringify(bruto);
        }
    } catch (erro) {
        const e = erro instanceof ErroLLM ? erro : new ErroLLM(erro?.message, 'erro_api');
        return {
            ...base,
            sucesso: false,
            erro_codigo: e.codigo,
            erro_mensagem: e.message,
            resposta_bruta: e.respostaBruta ?? null,
            tentativas: e.tentativas ?? 1,
            requer_revisao: true,
            motivos_revisao: ['falha_ia'],
            duracao_ms: Date.now() - inicio
        };
    }

    return construirResultadoValidado(item, bruto, {
        respostaBruta,
        tentativas,
        duracaoMs: Date.now() - inicio
    });
}

/**
 * Processa um lote com concorrência limitada. No modo Gemini com múltiplos
 * itens, divide em sub-lotes de até 27 avaliações processados em paralelo
 * (apenas 2 requisições para 54 avaliações) e falha rápido sem disparar
 * dezenas de chamadas individuais caso a cota da API esteja esgotada.
 */
export async function analisarLote(itens, opcoes) {
    const inicio = Date.now();

    if (opcoes.modo === 'gemini' && !opcoes.fetchImpl && itens.length > 1) {
        const tamanhoSubLote = 18;
        const resultados = new Array(itens.length);
        const fatias = [];

        for (let offset = 0; offset < itens.length; offset += tamanhoSubLote) {
            fatias.push({
                offset,
                itensFatia: itens.slice(offset, offset + tamanhoSubLote)
            });
        }

        await Promise.all(fatias.map(async ({ offset, itensFatia }) => {
            const inicioFatia = Date.now();
            try {
                const respLote = await classificarSubLoteGemini(itensFatia, opcoes);
                const listaBruta = Array.isArray(respLote.dados) ? respLote.dados : [];
                const porOrigemId = new Map(
                    listaBruta
                        .filter((d) => d && typeof d.origem_id === 'string')
                        .map((d) => [d.origem_id, d])
                );
                const duracaoPorItem = Math.max(1, Math.round((Date.now() - inicioFatia) / itensFatia.length));

                for (let j = 0; j < itensFatia.length; j++) {
                    const item = itensFatia[j];
                    const candidato = porOrigemId.get(item.origem_id) ?? listaBruta[j];
                    if (candidato) {
                        const { origem_id: _ignorado, ...camposClassificacao } = candidato;
                        resultados[offset + j] = construirResultadoValidado(item, camposClassificacao, {
                            respostaBruta: JSON.stringify(candidato),
                            tentativas: respLote.tentativas,
                            duracaoMs: duracaoPorItem
                        });
                    } else {
                        resultados[offset + j] = {
                            origem_id: item.origem_id,
                            texto: item.texto,
                            restaurante: item.restaurante ?? null,
                            prato: item.prato ?? null,
                            nota: item.nota ?? null,
                            sucesso: false,
                            erro_codigo: 'resposta_invalida',
                            erro_mensagem: 'Item ausente na resposta em lote do modelo.',
                            resposta_bruta: null,
                            tentativas: respLote.tentativas ?? 1,
                            requer_revisao: true,
                            motivos_revisao: ['falha_ia'],
                            duracao_ms: duracaoPorItem
                        };
                    }
                }
            } catch (erro) {
                const e = erro instanceof ErroLLM ? erro : new ErroLLM(erro?.message, 'erro_api');
                const duracaoPorItem = Math.max(1, Math.round((Date.now() - inicioFatia) / itensFatia.length));
                for (let j = 0; j < itensFatia.length; j++) {
                    const item = itensFatia[j];
                    resultados[offset + j] = {
                        origem_id: item.origem_id,
                        texto: item.texto,
                        restaurante: item.restaurante ?? null,
                        prato: item.prato ?? null,
                        nota: item.nota ?? null,
                        sucesso: false,
                        erro_codigo: e.codigo,
                        erro_mensagem: e.message,
                        resposta_bruta: e.respostaBruta ?? null,
                        tentativas: e.tentativas ?? 1,
                        requer_revisao: true,
                        motivos_revisao: ['falha_ia'],
                        duracao_ms: duracaoPorItem
                    };
                }
            }
            opcoes.aoProgredir?.(resultados.filter(Boolean).length, itens.length);
        }));

        return {
            resultados,
            tempo_processamento_ms: Date.now() - inicio,
            total_falhas: resultados.filter((r) => !r.sucesso).length
        };
    }

    const concorrencia = Math.max(1, Math.min(opcoes.concorrencia ?? 4, 8));
    const resultados = new Array(itens.length);
    let proximo = 0;

    async function trabalhador() {
        while (proximo < itens.length) {
            const i = proximo++;
            resultados[i] = await analisarItem(itens[i], opcoes);
            opcoes.aoProgredir?.(resultados.filter(Boolean).length, itens.length);
        }
    }

    await Promise.all(Array.from({ length: Math.min(concorrencia, itens.length) }, trabalhador));

    return {
        resultados,
        tempo_processamento_ms: Date.now() - inicio,
        total_falhas: resultados.filter((r) => !r.sucesso).length
    };
}

/** Resolve o modo efetivo; nunca troca silenciosamente gemini/openai → simulado. */
export function resolverModo(modoSolicitado, env = process.env) {
    const padrao = env.GEMINI_API_KEY?.trim()
        ? 'gemini'
        : env.OPENAI_API_KEY?.trim()
            ? 'openai'
            : 'simulado';
    const modo = modoSolicitado ?? padrao;
    if (!MODOS.includes(modo)) {
        throw new Error(`Modo inválido: ${modo}. Use "gemini", "openai" ou "simulado".`);
    }
    const config = obterConfiguracaoLLM(env, modo === 'gemini' ? 'gemini' : 'openai');
    if (modo === 'gemini' && !config.configurado) {
        throw new Error('Modo "gemini" solicitado, mas GEMINI_API_KEY não está configurada no servidor.');
    }
    if (modo === 'openai' && !config.configurado) {
        throw new Error('Modo "openai" solicitado, mas OPENAI_API_KEY não está configurada no servidor.');
    }
    return {
        modo,
        modelo: modo === 'simulado' ? 'regras-palavras-chave-v1' : config.modelo,
        config
    };
}
