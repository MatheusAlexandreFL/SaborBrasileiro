import express from 'express';
import rateLimit from 'express-rate-limit';
import auth from '../middleware/auth.js';
import autorizarPerfis from '../middleware/autorizarPerfis.js';
import validarRadarFeedback from '../middleware/validarRadarFeedback.js';
import radarFeedbackController from '../controller/radarFeedbackController.js';

const router = express.Router();

const execucaoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { error: 'Limite de execuções atingido para este IP. Tente novamente em alguns minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Todas as rotas de análise interna exigem autenticação e perfil dono ou admin.
router.use(auth, autorizarPerfis('dono', 'admin'));

router.get('/configuracao', radarFeedbackController.obterConfiguracao);
router.get('/demo', radarFeedbackController.obterDemo);
router.get('/execucoes', radarFeedbackController.listarExecucoes);
router.post('/execucoes', execucaoLimiter, validarRadarFeedback.validarExecucao, radarFeedbackController.criarExecucao);
router.get('/execucoes/:id', validarRadarFeedback.validarIdParam, radarFeedbackController.obterExecucao);
router.patch('/analises/:id/revisao', validarRadarFeedback.validarIdParam, validarRadarFeedback.validarRevisao, radarFeedbackController.revisarAnalise);
router.get('/sessoes-manuais', radarFeedbackController.listarSessoesManuais);
router.post('/sessoes-manuais', validarRadarFeedback.validarSessaoManual, radarFeedbackController.registrarSessaoManual);

export default router;
