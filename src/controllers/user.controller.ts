import { Response } from "express";
import { UserService } from "../services/user.service";
import { CreateUserDto, UpdateUserDto, AssignRolesDto } from '../dtos/user.dto';
import { AuthRequest } from '../interfaces/common.interface';
import { validationResult } from 'express-validator';

export class UserController {
  private userService = new UserService();

  getAll = async (req: AuthRequest, res: Response) => {
    try {
      const users = await this.userService.getAll(req.tenantId);
      res.json({ data: users });
    } catch (error) {
      console.error('Get users error:', error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  };

  getById = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const user = await this.userService.getById(id);
      
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      res.json({ data: user });
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({ message: 'Failed to fetch user' });
    }
  };

  create = async (req: AuthRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const data: CreateUserDto = req.body;
      const user = await this.userService.create(data, req.user?.id);
      
      res.status(201).json({
        message: 'User created successfully',
        data: user
      });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to create user' 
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
      const data: UpdateUserDto = req.body;
      const user = await this.userService.update(id, data, req.user?.id);
      
      res.json({
        message: 'User updated successfully',
        data: user
      });
    } catch (error) {
      console.error('Update user error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to update user' 
      });
    }
  };

  delete = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      await this.userService.delete(id, req.user?.id);
      
      res.json({ message: 'User deleted successfully' });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to delete user' 
      });
    }
  };

  assignRoles = async (req: AuthRequest, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { id } = req.params;
      const { roleIds }: AssignRolesDto = req.body;
      
      await this.userService.assignRoles(id, roleIds, req.tenantId!);
      
      res.json({ message: 'Roles assigned successfully' });
    } catch (error) {
      console.error('Assign roles error:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to assign roles' 
      });
    }
  };

  getUserRoles = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const roles = await this.userService.getUserRoles(id, req.tenantId!);
      
      res.json({ data: roles });
    } catch (error) {
      console.error('Get user roles error:', error);
      res.status(500).json({ message: 'Failed to fetch user roles' });
    }
  };
}
