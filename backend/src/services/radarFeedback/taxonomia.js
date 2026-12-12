/**
 * Taxonomia do Radar de Feedbacks.
 * Fonte única de verdade para categorias, prioridades e critérios usados
 * pelo prompt do modelo, pela validação, pelo classificador simulado e pela UI.
 */

export const CATEGORIAS = Object.freeze([
    'qualidade_preparo',
    'higiene_seguranca_alimentar',
    'atendimento',
    'espera',
    'entrega_embalagem',
    'porcao',
    'preco_custo_beneficio',
    'ambiente_acessibilidade',
    'cardapio',
    'outros'
]);

export const ROTULOS_CATEGORIA = Object.freeze({
    qualidade_preparo: 'Qualidade/preparo',
    higiene_seguranca_alimentar: 'Higiene e segurança alimentar',
    atendimento: 'Atendimento',
    espera: 'Espera',
    entrega_embalagem: 'Entrega/embalagem',
    porcao: 'Porção',
    preco_custo_beneficio: 'Preço/custo-benefício',
    ambiente_acessibilidade: 'Ambiente/acessibilidade',
    cardapio: 'Cardápio',
    outros: 'Outros'
});

export const PRIORIDADES = Object.freeze(['baixa', 'media', 'alta']);

export const SENTIMENTOS = Object.freeze(['positivo', 'neutro', 'negativo', 'misto']);

/**
 * Critérios explícitos de prioridade. Também são enviados ao modelo.
 * Sentimento negativo, sozinho, NÃO implica prioridade alta.
 */
export const CRITERIOS_PRIORIDADE = Object.freeze({
    alta: 'Possível risco à saúde ou segurança (suspeita de contaminação, corpo estranho, alimento estragado, frango/carne suína/frutos do mar crus, mal-estar após consumo, alergia/restrição informada e desrespeitada), acidente, cobrança indevida, pedido não entregue, ou discriminação/barreira que impediu o atendimento.',
    media: 'Problema concreto e acionável que prejudicou a experiência, sem risco à saúde: atraso relevante, prato frio ou mal executado, erro no pedido, atendimento rude, porção menor que o esperado, preço considerado injusto, ambiente desconfortável.',
    baixa: 'Elogio, sugestão, preferência pessoal, incômodo menor, ou comentário vago sem problema acionável identificável.'
});

/** Limites operacionais (validados no middleware e no service). */
export const LIMITES = Object.freeze({
    maxItensPorLote: 60,
    maxCaracteresTexto: 2000,
    minCaracteresTexto: 3,
    maxCaracteresCampoCurto: 120,
    maxCaracteresComentarioRevisao: 500,
    maxTempoMsPorItem: 30 * 60 * 1000 // 30 min: acima disso consideramos medição inválida (aba esquecida aberta)
});

/** Limiar abaixo do qual a confiança autodeclarada do modelo exige revisão. */
export const LIMIAR_CONFIANCA_REVISAO = 0.6;

export const VERSAO_PROMPT = 'radar-v1';
