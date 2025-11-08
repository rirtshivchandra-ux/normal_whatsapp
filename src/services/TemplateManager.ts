import { AppDataSource } from '../config/data-source';
import { Template, TemplateType } from '../models/Template';
import { ITemplateManager, TemplateFilters, RenderedTemplate, TemplatePreview } from '../interfaces/whatsapp.interface';
import { CreateTemplateDto, UpdateTemplateDto } from '../dtos';
import { Repository } from 'typeorm';

export class TemplateManager implements ITemplateManager {
  private templateRepository: Repository<Template>;

  constructor() {
    this.templateRepository = AppDataSource.getRepository(Template);
  }

  async createTemplate(userId: string, templateDto: CreateTemplateDto): Promise<Template> {
    // Validate template syntax
    const validation = this.validateTemplateSyntax(templateDto.body, templateDto.interactiveData);
    if (!validation.isValid) {
      throw new Error(`Template validation failed: ${validation.errors.join(', ')}`);
    }

    // Extract variables from template body
    const variables = this.extractVariables(templateDto.body, templateDto.interactiveData);

    // Create template entity
    const template = this.templateRepository.create({
      userId,
      name: templateDto.name,
      type: templateDto.type,
      body: templateDto.body,
      variables,
      mediaUrl: templateDto.mediaUrl,
      mediaType: templateDto.mediaType,
      interactiveData: templateDto.interactiveData,
      description: templateDto.description,
      category: templateDto.category,
      usageCount: 0
    });

    const savedTemplate = await this.templateRepository.save(template);
    console.log(`✅ Template created: ${savedTemplate.name} (${savedTemplate.id})`);
    
    return savedTemplate;
  }

  async updateTemplate(userId: string, templateId: string, updates: UpdateTemplateDto): Promise<Template> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId, userId }
    });

    if (!template) {
      throw new Error('Template not found');
    }

    // If body is being updated, validate and extract variables
    if (updates.body) {
      const validation = this.validateTemplateSyntax(updates.body, updates.interactiveData || template.interactiveData);
      if (!validation.isValid) {
        throw new Error(`Template validation failed: ${validation.errors.join(', ')}`);
      }

      const variables = this.extractVariables(updates.body, updates.interactiveData || template.interactiveData);
      (updates as any).variables = variables;
    }

    // Update template
    Object.assign(template, updates);
    const updatedTemplate = await this.templateRepository.save(template);
    
    console.log(`✅ Template updated: ${updatedTemplate.name} (${updatedTemplate.id})`);
    return updatedTemplate;
  }

  async deleteTemplate(userId: string, templateId: string): Promise<void> {
    const result = await this.templateRepository.delete({
      id: templateId,
      userId
    });

    if (result.affected === 0) {
      throw new Error('Template not found');
    }

    console.log(`✅ Template deleted: ${templateId}`);
  }

  async getTemplate(userId: string, templateId: string): Promise<Template> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId, userId }
    });

    if (!template) {
      throw new Error('Template not found');
    }

    return template;
  }

  async listTemplates(userId: string, filters?: TemplateFilters): Promise<Template[]> {
    const queryBuilder = this.templateRepository.createQueryBuilder('template')
      .where('template.userId = :userId', { userId })
      .andWhere('template.isActive = :isActive', { isActive: true });

    // Apply filters
    if (filters?.type) {
      queryBuilder.andWhere('template.type = :type', { type: filters.type });
    }

    if (filters?.category) {
      queryBuilder.andWhere('template.category = :category', { category: filters.category });
    }

    if (filters?.search) {
      queryBuilder.andWhere(
        '(template.name ILIKE :search OR template.description ILIKE :search OR template.body ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    // Apply pagination
    if (filters?.limit) {
      queryBuilder.limit(filters.limit);
    }

    if (filters?.offset) {
      queryBuilder.offset(filters.offset);
    }

    // Order by usage and creation date
    queryBuilder.orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.createdAt', 'DESC');

    return await queryBuilder.getMany();
  }

  async renderTemplate(templateId: string, variables: Record<string, any>): Promise<RenderedTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId }
    });

    if (!template) {
      throw new Error('Template not found');
    }

    // Validate that all required variables are provided
    const missingVariables = template.variables.filter(variable => 
      variables[variable] === undefined || variables[variable] === null
    );

    if (missingVariables.length > 0) {
      throw new Error(`Missing required variables: ${missingVariables.join(', ')}`);
    }

    // Render template body
    let renderedBody = template.body;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      renderedBody = renderedBody.replace(regex, String(value));
    }

    // Render interactive data if present
    let renderedInteractiveData = template.interactiveData;
    if (renderedInteractiveData) {
      const interactiveJson = JSON.stringify(renderedInteractiveData);
      let renderedInteractiveJson = interactiveJson;
      
      for (const [key, value] of Object.entries(variables)) {
        const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        renderedInteractiveJson = renderedInteractiveJson.replace(regex, String(value));
      }
      
      renderedInteractiveData = JSON.parse(renderedInteractiveJson);
    }

    // Update usage statistics
    await this.templateRepository.update(templateId, {
      usageCount: template.usageCount + 1,
      lastUsedAt: new Date()
    });

    return {
      body: renderedBody,
      mediaUrl: template.mediaUrl,
      interactiveData: renderedInteractiveData,
      variables
    };
  }

  async previewTemplate(templateId: string, sampleData: Record<string, any>[]): Promise<TemplatePreview> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId }
    });

    if (!template) {
      throw new Error('Template not found');
    }

    const samples = [];
    const maxSamples = Math.min(sampleData.length, 10); // Limit to 10 samples

    for (let i = 0; i < maxSamples; i++) {
      const variables = sampleData[i];
      
      try {
        const rendered = await this.renderTemplateWithoutStats(template, variables);
        samples.push({
          variables,
          rendered
        });
      } catch (error) {
        console.warn(`Failed to render sample ${i + 1}:`, error);
        samples.push({
          variables,
          rendered: {
            body: `Error: ${error}`,
            variables
          }
        });
      }
    }

    return { samples };
  }

  private async renderTemplateWithoutStats(template: Template, variables: Record<string, any>): Promise<RenderedTemplate> {
    // Render template body
    let renderedBody = template.body;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      renderedBody = renderedBody.replace(regex, String(value || ''));
    }

    // Render interactive data if present
    let renderedInteractiveData = template.interactiveData;
    if (renderedInteractiveData) {
      const interactiveJson = JSON.stringify(renderedInteractiveData);
      let renderedInteractiveJson = interactiveJson;
      
      for (const [key, value] of Object.entries(variables)) {
        const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        renderedInteractiveJson = renderedInteractiveJson.replace(regex, String(value || ''));
      }
      
      renderedInteractiveData = JSON.parse(renderedInteractiveJson);
    }

    return {
      body: renderedBody,
      mediaUrl: template.mediaUrl,
      interactiveData: renderedInteractiveData,
      variables
    };
  }

  private validateTemplateSyntax(body: string, interactiveData?: any): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    // Check for unmatched braces in body
    const openBraces = (body.match(/\{\{/g) || []).length;
    const closeBraces = (body.match(/\}\}/g) || []).length;
    
    if (openBraces !== closeBraces) {
      errors.push('Unmatched template braces in body');
    }
    
    // Check for empty variable names in body
    const emptyVariables = body.match(/\{\{\s*\}\}/g);
    if (emptyVariables) {
      errors.push('Empty variable names found in body');
    }
    
    // Check for invalid variable names in body (should only contain letters, numbers, underscore)
    const invalidVariables = body.match(/\{\{[^a-zA-Z0-9_\s]+\}\}/g);
    if (invalidVariables) {
      errors.push('Invalid variable names in body (use only letters, numbers, and underscores)');
    }

    // Validate interactive data if present
    if (interactiveData) {
      const interactiveJson = JSON.stringify(interactiveData);
      
      // Check braces in interactive data
      const interactiveOpenBraces = (interactiveJson.match(/\{\{/g) || []).length;
      const interactiveCloseBraces = (interactiveJson.match(/\}\}/g) || []).length;
      
      if (interactiveOpenBraces !== interactiveCloseBraces) {
        errors.push('Unmatched template braces in interactive data');
      }

      // Validate interactive structure
      if (interactiveData.type === 'buttons' && (!interactiveData.action?.buttons || !Array.isArray(interactiveData.action.buttons))) {
        errors.push('Interactive buttons template must have action.buttons array');
      }

      if (interactiveData.type === 'list' && (!interactiveData.action?.sections || !Array.isArray(interactiveData.action.sections))) {
        errors.push('Interactive list template must have action.sections array');
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  private extractVariables(body: string, interactiveData?: any): string[] {
    const variableRegex = /\{\{(\w+)\}\}/g;
    const variables: string[] = [];
    let match;
    
    // Extract from body
    while ((match = variableRegex.exec(body)) !== null) {
      if (!variables.includes(match[1])) {
        variables.push(match[1]);
      }
    }
    
    // Extract from interactive data
    if (interactiveData) {
      const interactiveText = JSON.stringify(interactiveData);
      variableRegex.lastIndex = 0; // Reset regex
      
      while ((match = variableRegex.exec(interactiveText)) !== null) {
        if (!variables.includes(match[1])) {
          variables.push(match[1]);
        }
      }
    }
    
    return variables.sort();
  }

  async getTemplatesByCategory(userId: string): Promise<Record<string, Template[]>> {
    const templates = await this.templateRepository.find({
      where: { userId, isActive: true },
      order: { category: 'ASC', name: 'ASC' }
    });

    const categorized: Record<string, Template[]> = {};
    
    for (const template of templates) {
      const category = template.category || 'Uncategorized';
      if (!categorized[category]) {
        categorized[category] = [];
      }
      categorized[category].push(template);
    }

    return categorized;
  }

  async getTemplateUsageStats(userId: string): Promise<any> {
    const stats = await this.templateRepository
      .createQueryBuilder('template')
      .select([
        'COUNT(*) as total',
        'SUM(template.usageCount) as totalUsage',
        'AVG(template.usageCount) as averageUsage',
        'template.type',
        'COUNT(CASE WHEN template.usageCount > 0 THEN 1 END) as usedTemplates'
      ])
      .where('template.userId = :userId', { userId })
      .andWhere('template.isActive = :isActive', { isActive: true })
      .groupBy('template.type')
      .getRawMany();

    return stats;
  }

  async duplicateTemplate(userId: string, templateId: string, newName: string): Promise<Template> {
    const originalTemplate = await this.getTemplate(userId, templateId);
    
    const duplicateDto: CreateTemplateDto = {
      name: newName,
      type: originalTemplate.type,
      body: originalTemplate.body,
      description: originalTemplate.description,
      category: originalTemplate.category,
      mediaUrl: originalTemplate.mediaUrl,
      mediaType: originalTemplate.mediaType,
      interactiveData: originalTemplate.interactiveData
    };

    return await this.createTemplate(userId, duplicateDto);
  }
}