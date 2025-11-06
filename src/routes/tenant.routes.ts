import express from 'express';
import { body } from 'express-validator';
import { TenantController } from '../controllers/tenant.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';

const router = express.Router();
const tenantController = new TenantController();

// Tenant validation
const createTenantValidation = [
  body('name').notEmpty().withMessage('Name is required'),
  body('domain').optional().isLength({ min: 3 }).withMessage('Domain must be at least 3 characters'),
  body('ConnectionString').optional().isString()
];

const updateTenantValidation = [
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('domain').optional().isLength({ min: 3 }).withMessage('Domain must be at least 3 characters'),
  body('ConnectionString').optional().isString(),
  body('isActive').optional().isBoolean()
];

// All tenant routes require authentication and admin role
//router.use(authenticateToken);
//router.use(requireRole('admin'));

router.get('/', tenantController.getAll);
router.get('/:id', tenantController.getById);
router.post('/', createTenantValidation, tenantController.create);
router.put('/:id', updateTenantValidation, tenantController.update);
router.delete('/:id', tenantController.delete);

export default router;