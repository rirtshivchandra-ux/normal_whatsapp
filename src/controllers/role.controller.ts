import { Response } from 'express';
import { RoleService } from '../services/role.service';
import { CreateRoleDto, UpdateRoleDto } from '../dtos/role.dto';
import { AuthRequest } from '../interfaces/common.interface';
import { validationResult } from 'express-validator';

export class RoleController {
  private roleService = new RoleService();

  getAll = async (req: AuthRequest, res: Response) => {
    try {
      const roles = await this.roleService.getAll();
      res.json(roles);
    } catch (error) {
      console.error('Get roles error:', error);
      res.status(500).json({ message: 'Failed to fetch roles' });
    }
  };

  getById = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const role = await this.roleService.getById(id);
      
      if (!role) {
        return res.status(404).json({ message: 'Role not found' });
      }
      
      res.json(role);
    } catch (error) {
      console.error('Get role error:', error);
      res.status(500).json({ message: 'Failed to fetch role' });
    }
  };

  create = async (req: AuthRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const data: CreateRoleDto = req.body;
      const role = await this.roleService.create(data, req.user?.id);
      
      res.status(201).json({
        message: 'Role created successfully',
        data: role
      });
    } catch (error) {
      console.error('Create role error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to create role' 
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
      const data: UpdateRoleDto = req.body;
      const role = await this.roleService.update(id, data, req.user?.id);
      
      res.json({
        message: 'Role updated successfully',
        data: role
      });
    } catch (error) {
      console.error('Update role error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to update role' 
      });
    }
  };

  delete = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      await this.roleService.delete(id, req.user?.id);
      
      res.json({ message: 'Role deleted successfully' });
    } catch (error) {
      console.error('Delete role error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to delete role' 
      });
    }
  };
}