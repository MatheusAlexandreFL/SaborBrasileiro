/**
 * Classificador SIMULADO baseado em regras de palavras-chave.
 *
 * NÃO é um modelo de linguagem. Existe para:
 *  1) permitir demonstrar o fluxo completo sem credenciais;
 *  2) servir de baseline ingênuo para comparar com o modelo real.
 * Toda execução feita com ele é marcada como modo "simulado" no banco, nos
 * relatórios e na interface.
 */

const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const REGRAS = [
    {
        categoria: 'higiene_seguranca_alimentar',
        termos: ['cabelo', 'barata', 'inseto', 'mosca', 'intoxica', 'passei mal', 'vomit', 'diarreia', 'estragad', 'azed', 'cru por dentro', 'crua por dentro', 'sujo', 'suja', 'mofo', 'mofad', 'alergi', 'cheiro estranho', 'plastico']
    },
    { categoria: 'entrega_embalagem', termos: ['entrega', 'entregador', 'embalagem', 'vazou', 'vazando', 'motoboy', 'delivery', 'chegou'] },
    { categoria: 'espera', termos: ['demor', 'espera', 'esperei', 'esperamos', 'atras', 'minutos', 'hora para'] },
    { categoria: 'atendimento', termos: ['atendente', 'garcom', 'garconete', 'atendimento', 'grosseir', 'educad', 'simpatic', 'mal educad', 'ignorad'] },
    { categoria: 'porcao', termos: ['porcao', 'pouca comida', 'pequen', 'quantidade', 'farta', 'bem servido'] },
    { categoria: 'preco_custo_beneficio', termos: ['caro', 'preco', 'custo', 'cobrad', 'cobranca', 'conta', 'r$', 'barato', 'vale a pena'] },
    { categoria: 'ambiente_acessibilidade', termos: ['ambiente', 'barulh', 'cadeira', 'rampa', 'acessib', 'escada', 'banheiro', 'ar condicionado', 'calor', 'musica'] },
    { categoria: 'cardapio', termos: ['cardapio', 'opcao', 'opcoes', 'vegetarian', 'vegan', 'sem gluten', 'acabou', 'nao tinha'] },
    { categoria: 'qualidade_preparo', termos: ['frio', 'fria', 'salgad', 'sem sal', 'queimad', 'cru', 'crua', 'duro', 'dura', 'sabor', 'gostoso', 'delicios', 'temper', 'ponto', 'seco', 'seca', 'oleos'] }
];

const TERMOS_ALTA_EXTRA = ['nao chegou', 'nunca chegou', 'cobrado duas vezes', 'cobraram duas vezes', 'cobranca indevida', 'cadeirante', 'cai ', 'machuc', 'queimei'];
const TERMOS_NEGATIVOS = ['nao ', 'ruim', 'pessim', 'horrivel', 'demor', 'frio', 'fria', 'caro', 'grosseir', 'decepc', 'pequen', 'errad', 'sujo', 'suja', 'nunca', 'pior', 'passei mal', 'reclam', 'atras'];
const TERMOS_POSITIVOS = ['otim', 'excelente', 'maravilh', 'delicios', 'gostos', 'perfeit', 'adorei', 'amei', 'recomendo', 'bom', 'boa', 'simpatic', 'educad', 'rapid', 'farta', 'bem servido'];

function dividirFrases(texto) {
    return String(texto)
        .split(/(?<=[.!?;])\s+|\n+/)
        .map((f) => f.trim())
        .filter(Boolean);
}

function contar(textoNorm, termos) {
    return termos.reduce((n, t) => n + (textoNorm.includes(t) ? 1 : 0), 0);
}

/**
 * @param {{ texto: string }} item
 * @returns {object} classificação no mesmo formato do schema do modelo
 */
export function classificarSimulado(item) {
    const texto = String(item.texto ?? '');
    const norm = semAcento(texto);
    const frases = dividirFrases(texto);

    const encontradas = [];
    for (const regra of REGRAS) {
        const termo = regra.termos.find((t) => norm.includes(t));
        if (termo) encontradas.push({ categoria: regra.categoria, termo });
    }

    const neg = contar(norm, TERMOS_NEGATIVOS);
    const pos = contar(norm, TERMOS_POSITIVOS);
    const sentimento = neg && pos ? 'misto' : neg ? 'negativo' : pos ? 'positivo' : 'neutro';

    const seguranca = encontradas.some((e) => e.categoria === 'higiene_seguranca_alimentar');
    const altaExtra = TERMOS_ALTA_EXTRA.some((t) => norm.includes(t));

    let prioridade = 'baixa';
    if (seguranca || altaExtra) prioridade = 'alta';
    else if (neg > 0 && encontradas.length > 0) prioridade = 'media';

    const principal = encontradas[0]?.categoria ?? 'outros';
    const termoPrincipal = encontradas[0]?.termo;
    const evidencia = (termoPrincipal && frases.find((f) => semAcento(f).includes(termoPrincipal))) || frases[0] || texto;
    const ambigua = encontradas.length === 0 || (sentimento === 'misto' && encontradas.length === 1);

    return {
        categoria_principal: principal,
        categorias_secundarias: encontradas.slice(1).map((e) => e.categoria),
        prioridade,
        sentimento,
        suspeita_seguranca_alimentar: seguranca,
        ambigua,
        confianca: encontradas.length === 0 ? 0.3 : ambigua ? 0.5 : 0.7,
        resumo: encontradas.length
            ? `[Simulado] Menção a ${principal.replace(/_/g, ' ')} detectada por palavra-chave ("${termoPrincipal}").`
            : '[Simulado] Nenhuma palavra-chave reconhecida.',
        evidencia: evidencia.slice(0, 600),
        acao_recomendada: seguranca
            ? '[Simulado] Encaminhar para verificação humana de higiene/segurança alimentar.'
            : '[Simulado] Revisar manualmente; regra de palavra-chave não sugere ação específica.',
        justificativa_prioridade: `[Simulado] Regra: ${seguranca ? 'termo de segurança alimentar' : altaExtra ? 'termo crítico' : prioridade === 'media' ? 'termo negativo + categoria' : 'sem termo negativo relevante'}.`
    };
}
