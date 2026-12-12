import { readFileSync } from 'node:fs';

/**
 * Carregamento do dataset fictício de demonstração.
 * Entradas e rótulos ficam em arquivos e funções SEPARADAS: o pipeline de
 * classificação (analisador.js / clienteLLM.js) nunca importa este módulo de rótulos.
 */

const DIR = new URL('../../data/radarFeedbacks/', import.meta.url);

let cacheEntradas;
let cacheRotulos;

export function carregarAvaliacoesDemo() {
    if (!cacheEntradas) {
        const json = JSON.parse(readFileSync(new URL('avaliacoes_ficticias.json', DIR), 'utf8'));
        cacheEntradas = {
            versao: json.versao,
            aviso: json.aviso,
            avaliacoes: json.avaliacoes.map((a) => ({
                origem_id: a.id,
                restaurante: a.restaurante,
                prato: a.prato,
                nota: a.nota,
                texto: a.texto
            }))
        };
    }
    return cacheEntradas;
}

/** @returns {{ versao: string, aviso: string, porId: Map<string, object> }} */
export function carregarRotulosReferencia() {
    if (!cacheRotulos) {
        const json = JSON.parse(readFileSync(new URL('rotulos_referencia.json', DIR), 'utf8'));
        cacheRotulos = {
            versao: json.versao,
            aviso: json.aviso,
            porId: new Map(json.rotulos.map((r) => [r.id, r]))
        };
    }
    return cacheRotulos;
}
