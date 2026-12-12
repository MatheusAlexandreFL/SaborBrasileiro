import { CATEGORIAS, PRIORIDADES, LIMITES } from '../services/radarFeedback/taxonomia.js';

const FONTES = ['demo', 'avaliacoes', 'manual'];
const MODOS = ['gemini', 'openai', 'simulado'];

const ehInteiroPositivo = (v) => Number.isInteger(v) && v > 0;

function validarExecucao(req, res, next) {
    const body = req.body ?? {};
    const { fonte, modo, itens, id_restaurante } = body;

    if (!FONTES.includes(fonte)) {
        return res.status(400).json({ error: `A fonte deve ser uma de: ${FONTES.join(', ')}.` });
    }
    if (modo !== undefined && !MODOS.includes(modo)) {
        return res.status(400).json({ error: 'O modo deve ser "gemini", "openai" ou "simulado".' });
    }
    if (id_restaurante !== undefined && id_restaurante !== null && !ehInteiroPositivo(id_restaurante)) {
        return res.status(400).json({ error: 'id_restaurante deve ser um número inteiro positivo.' });
    }

    if (fonte === 'manual') {
        if (!Array.isArray(itens) || itens.length === 0) {
            return res.status(400).json({ error: 'Envie ao menos uma avaliação em "itens".' });
        }
        if (itens.length > LIMITES.maxItensPorLote) {
            return res.status(400).json({ error: `O lote excede o limite de ${LIMITES.maxItensPorLote} avaliações.` });
        }
        for (let i = 0; i < itens.length; i++) {
            const it = itens[i];
            const pos = `Item ${i + 1}`;
            if (!it || typeof it !== 'object') return res.status(400).json({ error: `${pos}: formato inválido.` });
            if (typeof it.texto !== 'string' || it.texto.trim().length < LIMITES.minCaracteresTexto) {
                return res.status(400).json({ error: `${pos}: o texto da avaliação é obrigatório (mín. ${LIMITES.minCaracteresTexto} caracteres).` });
            }
            if (it.texto.length > LIMITES.maxCaracteresTexto) {
                return res.status(400).json({ error: `${pos}: o texto excede ${LIMITES.maxCaracteresTexto} caracteres.` });
            }
            for (const campo of ['restaurante', 'prato']) {
                if (it[campo] !== undefined && it[campo] !== null
                    && (typeof it[campo] !== 'string' || it[campo].length > LIMITES.maxCaracteresCampoCurto)) {
                    return res.status(400).json({ error: `${pos}: "${campo}" deve ser texto de até ${LIMITES.maxCaracteresCampoCurto} caracteres.` });
                }
            }
            if (it.nota !== undefined && it.nota !== null && (typeof it.nota !== 'number' || it.nota < 0 || it.nota > 5)) {
                return res.status(400).json({ error: `${pos}: a nota deve ser um número entre 0 e 5.` });
            }
        }
    } else if (itens !== undefined) {
        return res.status(400).json({ error: '"itens" só é aceito com a fonte "manual".' });
    }

    next();
}

function validarRevisao(req, res, next) {
    const { categoria, prioridade, suspeita_seguranca, comentario, tempo_revisao_ms } = req.body ?? {};

    if (!CATEGORIAS.includes(categoria)) {
        return res.status(400).json({ error: 'Categoria de revisão inválida.' });
    }
    if (!PRIORIDADES.includes(prioridade)) {
        return res.status(400).json({ error: 'Prioridade de revisão inválida.' });
    }
    if (suspeita_seguranca !== undefined && suspeita_seguranca !== null && typeof suspeita_seguranca !== 'boolean') {
        return res.status(400).json({ error: 'suspeita_seguranca deve ser booleano.' });
    }
    if (comentario !== undefined && comentario !== null
        && (typeof comentario !== 'string' || comentario.length > LIMITES.maxCaracteresComentarioRevisao)) {
        return res.status(400).json({ error: `O comentário deve ter até ${LIMITES.maxCaracteresComentarioRevisao} caracteres.` });
    }
    if (tempo_revisao_ms !== undefined && (typeof tempo_revisao_ms !== 'number' || tempo_revisao_ms < 0 || !Number.isFinite(tempo_revisao_ms))) {
        return res.status(400).json({ error: 'tempo_revisao_ms deve ser um número não negativo.' });
    }
    next();
}

function validarSessaoManual(req, res, next) {
    const { classificacoes } = req.body ?? {};
    if (!Array.isArray(classificacoes) || classificacoes.length === 0) {
        return res.status(400).json({ error: 'Envie ao menos uma classificação manual.' });
    }
    if (classificacoes.length > LIMITES.maxItensPorLote) {
        return res.status(400).json({ error: `A sessão excede o limite de ${LIMITES.maxItensPorLote} itens.` });
    }
    for (const [i, c] of classificacoes.entries()) {
        const pos = `Classificação ${i + 1}`;
        if (!c || typeof c.origem_id !== 'string' || !c.origem_id.trim()) {
            return res.status(400).json({ error: `${pos}: origem_id obrigatório.` });
        }
        if (!CATEGORIAS.includes(c.categoria)) return res.status(400).json({ error: `${pos}: categoria inválida.` });
        if (!PRIORIDADES.includes(c.prioridade)) return res.status(400).json({ error: `${pos}: prioridade inválida.` });
        if (typeof c.tempo_ms !== 'number' || !Number.isFinite(c.tempo_ms) || c.tempo_ms <= 0 || c.tempo_ms > LIMITES.maxTempoMsPorItem) {
            return res.status(400).json({ error: `${pos}: tempo_ms deve estar entre 1 e ${LIMITES.maxTempoMsPorItem}.` });
        }
    }
    next();
}

function validarIdParam(req, res, next) {
    const id = Number(req.params.id);
    if (!ehInteiroPositivo(id)) {
        return res.status(400).json({ error: 'ID inválido.' });
    }
    next();
}

export default { validarExecucao, validarRevisao, validarSessaoManual, validarIdParam };
