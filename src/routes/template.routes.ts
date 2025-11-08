import { Router } from "express";
import { TemplateController } from "../controllers/TemplateController";

const router = Router();
const templateController = new TemplateController();

// Template CRUD operations
router.post("/:userId", templateController.createTemplate.bind(templateController));
router.get("/:userId", templateController.getTemplates.bind(templateController));
router.get("/:userId/:templateId", templateController.getTemplate.bind(templateController));
router.put("/:userId/:templateId", templateController.updateTemplate.bind(templateController));
router.delete("/:userId/:templateId", templateController.deleteTemplate.bind(templateController));

// Template operations
router.post("/:userId/:templateId/render", templateController.renderTemplate.bind(templateController));
router.post("/:userId/:templateId/preview", templateController.previewTemplate.bind(templateController));
router.post("/:userId/:templateId/duplicate", templateController.duplicateTemplate.bind(templateController));

// Template analytics
router.get("/:userId/categories", templateController.getTemplatesByCategory.bind(templateController));
router.get("/:userId/stats", templateController.getTemplateStats.bind(templateController));

export default router;