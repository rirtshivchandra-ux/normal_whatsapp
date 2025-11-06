import { Response } from 'express';
import { TenantService } from '../services/tenant.service';
import { CreateTenantDto, UpdateTenantDto } from '../dtos/tenant.dto';
import { AuthRequest } from '../interfaces/common.interface';
import { validationResult } from 'express-validator';

export class TenantController {
  private tenantService = new TenantService();

  getAll = async (req: AuthRequest, res: Response) => {
    try {
      const tenants = await this.tenantService.getAll();
      res.json(tenants);
    } catch (error) {
      console.error('Get tenants error:', error);
      res.status(500).json({ message: 'Failed to fetch tenants' });
    }
  };

  getById = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const tenant = await this.tenantService.getById(id);
      
      if (!tenant) {
        return res.status(404).json({ message: 'Tenant not found' });
      }
      
      res.json(tenant);
    } catch (error) {
      console.error('Get tenant error:', error);
      res.status(500).json({ message: 'Failed to fetch tenant' });
    }
  };

  create = async (req: AuthRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const data: CreateTenantDto = req.body;
      const tenant = await this.tenantService.create(data, req.user?.id);
      
      res.status(201).json({
        message: 'Tenant created successfully',
        data: tenant
      });
    } catch (error) {
      console.error('Create tenant error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to create tenant' 
      });
    }
  };

  update = async (req: AuthRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { id } = req.params;
      const data: UpdateTenantDto = req.body;
      const tenant = await this.tenantService.update(id, data, req.user?.id);
      
      res.json({
        message: 'Tenant updated successfully',
        data: tenant
      });
    } catch (error) {
      console.error('Update tenant error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to update tenant' 
      });
    }
  };

  delete = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      await this.tenantService.delete(id, req.user?.id);
      
      res.json({ message: 'Tenant deleted successfully' });
    } catch (error) {
      console.error('Delete tenant error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to delete tenant' 
      });
    }
  };
}