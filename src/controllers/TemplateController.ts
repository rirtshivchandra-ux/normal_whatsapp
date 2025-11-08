import { Request, Response } from "express";
import { TemplateManager } from "../services/TemplateManager";
import { 
  CreateTemplateDto, 
  UpdateTemplateDto, 
  RenderTemplateDto, 
  PreviewTemplateDto,
  TemplateFiltersDto
} from "../dtos/template.dto";
import { validate } from "class-validator";
import { plainToClass } from "class-transformer";

export class TemplateController {
  private templateManager: TemplateManager;

  constructor() {
    this.templateManager = new TemplateManager();
  }

  /** ✅ Create a new template */
  async createTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const templateDto = plainToClass(CreateTemplateDto, req.body);
      
      const errors = await validate(templateDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const template = await this.templateManager.createTemplate(userId, templateDto);

      res.status(201).json({
        success: true,
        message: "Template created successfully",
        data: template,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get all templates for user */
  async getTemplates(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const filtersDto = plainToClass(TemplateFiltersDto, req.query);
      
      const filters = {
        type: filtersDto.type,
        category: filtersDto.category,
        search: filtersDto.search,
        limit: filtersDto.limit ? parseInt(filtersDto.limit) : undefined,
        offset: filtersDto.offset ? parseInt(filtersDto.offset) : undefined
      };

      const templates = await this.templateManager.listTemplates(userId, filters);

      res.status(200).json({
        success: true,
        message: "Templates retrieved successfully",
        data: templates,
        count: templates.length
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get single template */
  async getTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      const template = await this.templateManager.getTemplate(userId, templateId);

      res.status(200).json({
        success: true,
        message: "Template retrieved successfully",
        data: template,
      });
    } catch (error: any) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Update template */
  async updateTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      const updateDto = plainToClass(UpdateTemplateDto, req.body);
      
      const errors = await validate(updateDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const template = await this.templateManager.updateTemplate(userId, templateId, updateDto);

      res.status(200).json({
        success: true,
        message: "Template updated successfully",
        data: template,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Delete template */
  async deleteTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      await this.templateManager.deleteTemplate(userId, templateId);

      res.status(200).json({
        success: true,
        message: "Template deleted successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Render template with variables */
  async renderTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      const renderDto = plainToClass(RenderTemplateDto, { 
        templateId, 
        variables: req.body.variables || req.body 
      });
      
      const errors = await validate(renderDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const rendered = await this.templateManager.renderTemplate(templateId, renderDto.variables);

      res.status(200).json({
        success: true,
        message: "Template rendered successfully",
        data: rendered,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Preview template with sample data */
  async previewTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      const previewDto = plainToClass(PreviewTemplateDto, { 
        templateId, 
        sampleData: req.body.sampleData || req.body 
      });
      
      const errors = await validate(previewDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const preview = await this.templateManager.previewTemplate(templateId, previewDto.sampleData);

      res.status(200).json({
        success: true,
        message: "Template preview generated successfully",
        data: preview,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get templates by category */
  async getTemplatesByCategory(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const categorizedTemplates = await this.templateManager.getTemplatesByCategory(userId);

      res.status(200).json({
        success: true,
        message: "Templates by category retrieved successfully",
        data: categorizedTemplates,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get template usage statistics */
  async getTemplateStats(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const stats = await this.templateManager.getTemplateUsageStats(userId);

      res.status(200).json({
        success: true,
        message: "Template statistics retrieved successfully",
        data: stats,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Duplicate template */
  async duplicateTemplate(req: Request, res: Response): Promise<void> {
    try {
      const { userId, templateId } = req.params;
      const { name } = req.body;

      if (!name) {
        res.status(400).json({
          success: false,
          message: "New template name is required",
        });
        return;
      }

      const duplicatedTemplate = await this.templateManager.duplicateTemplate(userId, templateId, name);

      res.status(201).json({
        success: true,
        message: "Template duplicated successfully",
        data: duplicatedTemplate,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}