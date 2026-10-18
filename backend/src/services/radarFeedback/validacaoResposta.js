import {
    CATEGORIAS,
    PRIORIDADES,
    SENTIMENTOS,
    LIMIAR_CONFIANCA_REVISAO
} from './taxonomia.js';

/**
 * Valida a resposta estruturada do modelo (ou do classificador simulado).
 * Validação manual (sem dependência extra) e estrita: qualquer campo ausente,
 * tipo errado ou valor fora do enum invalida a resposta.
 *
 * @param {unknown} dados
 * @returns {{ valido: boolean, erros: string[], valor?: object }}
 */
export function validarRespostaClassificacao(dados) {
    const erros = [];

    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        return { valido: false, erros: ['A resposta não é um objeto JSON.'] };
    }

    const textoObrigatorio = (campo, max = 600) => {
        const v = dados[campo];
        if (typeof v !== 'string' || v.trim() === '') {
            erros.push(`Campo "${campo}" ausente ou vazio.`);
        } else if (v.length > max) {
            erros.push(`Campo "${campo}" excede ${max} caracteres.`);
        }
    };

    if (!CATEGORIAS.includes(dados.categoria_principal)) {
        erros.push(`categoria_principal inválida: ${JSON.stringify(dados.categoria_principal)}.`);
    }

    if (!Array.isArray(dados.categorias_secundarias)) {
        erros.push('categorias_secundarias deve ser uma lista.');
    } else {
        const invalidas = dados.categorias_secundarias.filter((c) => !CATEGORIAS.includes(c));
        if (invalidas.length) erros.push(`categorias_secundarias inválidas: ${invalidas.join(', ')}.`);
        if (dados.categorias_secundarias.length > CATEGORIAS.length) erros.push('categorias_secundarias com itens demais.');
    }

    if (!PRIORIDADES.includes(dados.prioridade)) {
        erros.push(`prioridade inválida: ${JSON.stringify(dados.prioridade)}.`);
    }
    if (!SENTIMENTOS.includes(dados.sentimento)) {
        erros.push(`sentimento inválido: ${JSON.stringify(dados.sentimento)}.`);
    }
    if (typeof dados.suspeita_seguranca_alimentar !== 'boolean') {
        erros.push('suspeita_seguranca_alimentar deve ser booleano.');
    }
    if (typeof dados.ambigua !== 'boolean') {
        erros.push('ambigua deve ser booleano.');
    }
    if (typeof dados.confianca !== 'number' || Number.isNaN(dados.confianca) || dados.confianca < 0 || dados.confianca > 1) {
        erros.push('confianca deve ser um número entre 0 e 1.');
    }

    textoObrigatorio('resumo', 400);
    textoObrigatorio('evidencia', 600);
    textoObrigatorio('acao_recomendada', 400);
    textoObrigatorio('justificativa_prioridade', 400);

    if (erros.length) return { valido: false, erros };

    const secundarias = [...new Set(dados.categorias_secundarias)].filter((c) => c !== dados.categoria_principal);

    return {
        valido: true,
        erros: [],
        valor: {
            categoria_principal: dados.categoria_principal,
            categorias_secundarias: secundarias,
            prioridade: dados.prioridade,
            sentimento: dados.sentimento,
            suspeita_seguranca_alimentar: dados.suspeita_seguranca_alimentar,
            ambigua: dados.ambigua,
            confianca: Math.round(dados.confianca * 100) / 100,
            resumo: dados.resumo.trim(),
            evidencia: dados.evidencia.trim(),
            acao_recomendada: dados.acao_recomendada.trim(),
            justificativa_prioridade: dados.justificativa_prioridade.trim()
        }
    };
}

/**
 * Normaliza texto para comparação de evidência: Unicode NFC, minúsculas,
 * aspas tipográficas → retas, espaços colapsados. NÃO remove acentos nem
 * palavras: a evidência precisa ser um trecho literal do original.
 */
export function normalizarParaComparacao(texto) {
    return String(texto ?? '')
        .normalize('NFC')
        .toLowerCase()
        .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Verifica se a evidência retornada existe literalmente no texto original
 * (tolerando apenas caixa, espaços, aspas envolventes e reticências nas pontas).
 *
 * @returns {boolean}
 */
export function evidenciaExisteNoTexto(evidencia, textoOriginal) {
    let ev = normalizarParaComparacao(evidencia);
    // Remove aspas e reticências nas extremidades, que o modelo costuma adicionar.
    ev = ev.replace(/^["'.…\s]+|["'.…\s]+$/g, '').trim();
    if (ev.length < 3) return false;
    const original = normalizarParaComparacao(textoOriginal);
    return original.includes(ev);
}

/**
 * Determina os motivos que exigem revisão humana para uma classificação já validada.
 * @returns {string[]}
 */
export function motivosDeRevisao(classificacao, { evidenciaValida }) {
    const motivos = [];
    if (classificacao.suspeita_seguranca_alimentar) motivos.push('suspeita_seguranca_alimentar');
    if (classificacao.prioridade === 'alta') motivos.push('prioridade_alta');
    if (classificacao.ambigua) motivos.push('avaliacao_ambigua');
    if (!evidenciaValida) motivos.push('evidencia_invalida');
    if (classificacao.confianca < LIMIAR_CONFIANCA_REVISAO) motivos.push('baixa_confianca');
    if (classificacao.categoria_principal === 'outros') motivos.push('categoria_outros');
    return motivos;
}
