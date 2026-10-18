import radarFeedbackService, { ErroRadar } from '../services/radarFeedbackService.js';
import { obterStatusErro } from '../utils/httpErrors.js';

function responderErro(res, error) {
    if (error instanceof ErroRadar) {
        return res.status(error.status).json({ error: error.message });
    }
    const status = obterStatusErro(error);
    return res.status(status).json({ error: error.message || 'Erro interno no Radar de Feedbacks.' });
}

async function obterConfiguracao(req, res) {
    try {
        res.json(radarFeedbackService.obterConfiguracao());
    } catch (error) {
        responderErro(res, error);
    }
}

async function obterDemo(req, res) {
    try {
        res.json(radarFeedbackService.obterDemo());
    } catch (error) {
        responderErro(res, error);
    }
}

async function criarExecucao(req, res) {
    try {
        const resultado = await radarFeedbackService.criarExecucao(req.usuario, req.body);
        res.status(201).json(resultado);
    } catch (error) {
        responderErro(res, error);
    }
}

async function listarExecucoes(req, res) {
    try {
        const execucoes = await radarFeedbackService.listarExecucoes(req.usuario);
        res.json(execucoes);
    } catch (error) {
        responderErro(res, error);
    }
}

async function obterExecucao(req, res) {
    try {
        const { id } = req.params;
        const { sessao_manual_id } = req.query;
        const sessaoManualId = sessao_manual_id ? Number(sessao_manual_id) : undefined;
        const execucao = await radarFeedbackService.obterExecucao(req.usuario, Number(id), { sessaoManualId });
        res.json(execucao);
    } catch (error) {
        responderErro(res, error);
    }
}

async function revisarAnalise(req, res) {
    try {
        const { id } = req.params;
        const analise = await radarFeedbackService.revisarAnalise(req.usuario, Number(id), req.body);
        res.json(analise);
    } catch (error) {
        responderErro(res, error);
    }
}

async function registrarSessaoManual(req, res) {
    try {
        const sessao = await radarFeedbackService.registrarSessaoManual(req.usuario, req.body);
        res.status(201).json(sessao);
    } catch (error) {
        responderErro(res, error);
    }
}

async function listarSessoesManuais(req, res) {
    try {
        const sessoes = await radarFeedbackService.listarSessoesManuais(req.usuario);
        res.json(sessoes);
    } catch (error) {
        responderErro(res, error);
    }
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
