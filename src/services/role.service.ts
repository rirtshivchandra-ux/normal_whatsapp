import { AppDataSource } from '../config/data-source';
import { Role } from '../models/Role';
import { CreateRoleDto, UpdateRoleDto } from '../dtos/role.dto';

export class RoleService {
  private roleRepository = AppDataSource.getRepository(Role);

  async getAll(): Promise<Role[]> {
    return await this.roleRepository.find({
      where: { isActive: true }
    });
  }

  async getById(id: string): Promise<Role | null> {
    return await this.roleRepository.findOne({
      where: { id, isActive: true }
    });
  }

  async create(data: CreateRoleDto, createdBy?: string): Promise<Role> {
    // Check if role with same name exists
    const existing = await this.roleRepository.findOne({
      where: { name: data.name }
    });

    if (existing) {
      throw new Error('Role with this name already exists');
    }

    const role = this.roleRepository.create({
      ...data,
      createdBy
    });

    return await this.roleRepository.save(role);
  }

  async update(id: string, data: UpdateRoleDto, updatedBy?: string): Promise<Role> {
    const role = await this.getById(id);
    if (!role) {
      throw new Error('Role not found');
    }

    // Check for name conflicts if updating name
    if (data.name) {
      const existing = await this.roleRepository.findOne({
        where: { name: data.name }
      });

      if (existing && existing.id !== id) {
        throw new Error('Role with this name already exists');
      }
    }

    Object.assign(role, { ...data, updatedBy });
    return await this.roleRepository.save(role);
  }

  async delete(id: string, deletedBy?: string): Promise<void> {
    const role = await this.getById(id);
    if (!role) {
      throw new Error('Role not found');
    }

    role.isActive = false;
    role.deletedBy = deletedBy;
    role.deletedAt = new Date();
    
    await this.roleRepository.save(role);
  }
}