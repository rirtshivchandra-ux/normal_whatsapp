import express from 'express';
import { body } from 'express-validator';
import { RoleController } from '../controllers/role.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';

const router = express.Router();
const roleController = new RoleController();

// Role validation
const createRoleValidation = [
  body('name').notEmpty().withMessage('Name is required'),
  body('description').optional().isString()
];

const updateRoleValidation = [
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('description').optional().isString(),
  body('isActive').optional().isBoolean()
];

// All role routes require authentication and admin role
router.use(authenticateToken);
router.use(requireRole('admin'));

router.get('/', roleController.getAll);
router.get('/:id', roleController.getById);
router.post('/', createRoleValidation, roleController.create);
router.put('/:id', updateRoleValidation, roleController.update);
router.delete('/:id', roleController.delete);

export default router;