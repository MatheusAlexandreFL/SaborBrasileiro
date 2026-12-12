import express from 'express';
import restaurantController from '../controller/restaurantController.js';
import auth from '../middleware/auth.js';
import autorizarPerfis from '../middleware/autorizarPerfis.js';
import validarRestaurante from '../middleware/validarRestaurante.js';

const router = express.Router();

router.get('/', restaurantController.listar);
router.get('/:id', restaurantController.buscarPorId);
router.post('/', auth, autorizarPerfis('dono', 'admin'), validarRestaurante, restaurantController.criar);
router.put('/:id', auth, autorizarPerfis('dono', 'admin'), validarRestaurante, restaurantController.atualizar);
router.delete('/:id', auth, autorizarPerfis('dono', 'admin'), restaurantController.remover);

export default router;
