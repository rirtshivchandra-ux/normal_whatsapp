import { Request } from 'express';
import { User } from '../models/User';

export interface AuthRequest extends Request {
  user?: User;
  tenantId?: string;
}

export interface ApiResponse<T = any> {
  message: string;
  data?: T;
  errors?: any[];
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
}