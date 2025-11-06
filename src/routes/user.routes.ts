import express from "express";
import { body } from 'express-validator';
import { UserController } from "../controllers/user.controller";
import { authenticateToken, requireRole } from '../middleware/auth.middleware';

const router = express.Router();
const userController = new UserController();

// User validation
const createUserValidation = [
  body('name').notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('phoneNumber').notEmpty().withMessage('Phone number is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('tenantId').isUUID().withMessage('Valid tenant ID is required'),
  body('roleIds').optional().isArray().withMessage('Role IDs must be an array')
];

const updateUserValidation = [
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('phoneNumber').optional().notEmpty().withMessage('Phone number cannot be empty'),
  body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('isActive').optional().isBoolean()
];

const assignRolesValidation = [
  body('roleIds').isArray({ min: 1 }).withMessage('At least one role ID is required')
];

// All user routes require authentication
router.use(authenticateToken);

router.get("/", userController.getAll);
router.get("/:id", userController.getById);
router.post("/", requireRole('admin'), createUserValidation, userController.create);
router.put("/:id", requireRole('admin'), updateUserValidation, userController.update);
router.delete("/:id", requireRole('admin'), userController.delete);
router.post("/:id/roles", requireRole('admin'), assignRolesValidation, userController.assignRoles);
router.get("/:id/roles", userController.getUserRoles);

export default router;
