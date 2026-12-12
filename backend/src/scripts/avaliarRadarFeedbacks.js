import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import 'dotenv/config.js';
import { carregarAvaliacoesDemo, carregarRotulosReferencia } from '../services/radarFeedback/dataset.js';
import { analisarLote, resolverModo } from '../services/radarFeedback/analisador.js';
import { avaliarContraReferencia, agregarIndicadores } from '../services/radarFeedback/metricas.js';
import { VERSAO_PROMPT, ROTULOS_CATEGORIA } from '../services/radarFeedback/taxonomia.js';

/**
 * Script reproduzível de avaliação do Radar de Feedbacks.
 *
 * Uso:
 *   node src/scripts/avaliarRadarFeedbacks.js [--modo=simulado|openai]
 *
 * Executa o classificador sobre as 54 avaliações fictícias (sem acesso aos
 * rótulos de referência durante a previsão), valida schema e evidências,
 * compara as previsões originais com rotulos_referencia.json e grava o
 * relatório completo em src/data/radarFeedbacks/ultima_avaliacao.json.
 */

const argModo = process.argv.find((a) => a.startsWith('--modo='))?.split('=')[1];
const { modo, modelo, config } = resolverModo(argModo);

const demo = carregarAvaliacoesDemo();
const rotulos = carregarRotulosReferencia();

console.log(`=== Avaliação reproduzível — Radar de Feedbacks ===`);
console.log(`Dataset: ${demo.versao} (${demo.avaliacoes.length} avaliações fictícias)`);
console.log(`Modo: ${modo} | Modelo: ${modelo} | Prompt: ${VERSAO_PROMPT}`);

const inicio = Date.now();
const { resultados, tempo_processamento_ms, total_falhas } = await analisarLote(demo.avaliacoes, {
    modo,
    config,
    concorrencia: 4
});

// Converte para o formato esperado por avaliarContraReferencia / agregarIndicadores
const analises = resultados.map((r, idx) => ({
    id: idx + 1,
    origem_id: r.origem_id,
    restaurante: r.restaurante,
    prato: r.prato,
    nota: r.nota,
    texto: r.texto,
    ia_categoria: r.sucesso ? r.categoria_principal : null,
    ia_categorias_secundarias: r.sucesso ? r.categorias_secundarias : [],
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
    ia_erro_codigo: r.sucesso ? null : r.erro_codigo,
    ia_erro_mensagem: r.sucesso ? null : r.erro_mensagem,
    ia_duracao_ms: r.duracao_ms,
    requer_revisao: r.requer_revisao,
    motivos_revisao: r.motivos_revisao,
    revisado_em: null
}));

const avaliacao = avaliarContraReferencia(analises, rotulos.porId);
const indicadores = agregarIndicadores(analises);

const relatorio = {
    executado_em: new Date(inicio).toISOString(),
    modo,
    simulado: modo === 'simulado',
    modelo,
    versao_prompt: VERSAO_PROMPT,
    dataset_versao: demo.versao,
    total_avaliacoes: demo.avaliacoes.length,
    total_falhas,
    tempo_processamento_ms,
    indicadores,
    avaliacao_referencia: avaliacao,
    previsoes: analises
};

const dirSaida = path.dirname(fileURLToPath(new URL('../data/radarFeedbacks/avaliacoes_ficticias.json', import.meta.url)));
mkdirSync(dirSaida, { recursive: true });
const arquivoSaida = path.join(dirSaida, 'ultima_avaliacao.json');
writeFileSync(arquivoSaida, JSON.stringify(relatorio, null, 2), 'utf8');

const pct = (v) => (v === null || v === undefined ? 'N/A' : `${(v * 100).toFixed(1)}%`);
console.log(`\nTempo de processamento (${modo}): ${tempo_processamento_ms} ms | Falhas: ${total_falhas}`);
console.log(`Acurácia de categoria (estrita): ${avaliacao.ia.acuracia_categoria.corretos}/${avaliacao.ia.acuracia_categoria.total} (${pct(avaliacao.ia.acuracia_categoria.valor)})`);
console.log(`Acurácia de categoria (flexível c/ secundárias): ${avaliacao.ia.acuracia_categoria_flexivel.corretos}/${avaliacao.ia.acuracia_categoria_flexivel.total} (${pct(avaliacao.ia.acuracia_categoria_flexivel.valor)})`);
console.log(`Acurácia de prioridade: ${avaliacao.ia.acuracia_prioridade.corretos}/${avaliacao.ia.acuracia_prioridade.total} (${pct(avaliacao.ia.acuracia_prioridade.valor)})`);
console.log(`Prioridade ALTA — Precisão: ${pct(avaliacao.ia.prioridade_alta.precisao)} (VP=${avaliacao.ia.prioridade_alta.vp}, FP=${avaliacao.ia.prioridade_alta.fp}) | Recall: ${pct(avaliacao.ia.prioridade_alta.recall)} (FN=${avaliacao.ia.prioridade_alta.fn})`);
console.log(`Suspeita segurança alimentar — Precisão: ${pct(avaliacao.ia.suspeita_seguranca.precisao)} | Recall: ${pct(avaliacao.ia.suspeita_seguranca.recall)}`);
console.log(`Itens encaminhados para revisão humana: ${indicadores.requer_revisao}/${indicadores.total} | Evidências inválidas: ${indicadores.evidencias_invalidas}`);
console.log(`\nPrincipais confusões de categoria:`);
for (const e of avaliacao.ia.principais_erros_categoria) {
    const [de, para] = e.par.split(' → ');
    console.log(`  - ${ROTULOS_CATEGORIA[de] ?? de} → ${ROTULOS_CATEGORIA[para] ?? para}: ${e.quantidade}`);
}
console.log(`\nRelatório salvo em: ${arquivoSaida}`);
