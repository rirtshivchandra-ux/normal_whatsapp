import { AppDataSource } from "../config/data-source";
import { User } from "../models/User";
import { UserRole } from "../models/UserRole";
import { Role } from "../models/Role";
import { CreateUserDto, UpdateUserDto, AssignRolesDto } from '../dtos/user.dto';

export class UserService {
  private userRepository = AppDataSource.getRepository(User);
  private userRoleRepository = AppDataSource.getRepository(UserRole);
  private roleRepository = AppDataSource.getRepository(Role);

  async getAll(tenantId?: string): Promise<User[]> {
    const where = tenantId ? { tenantId, isActive: true } : { isActive: true };
    return await this.userRepository.find({
      where,
      relations: ['userRoles', 'userRoles.role']
    });
  }

  async getById(id: string): Promise<User | null> {
    return await this.userRepository.findOne({
      where: { id, isActive: true },
      relations: ['userRoles', 'userRoles.role']
    });
  }

  async create(data: CreateUserDto, createdBy?: string): Promise<User> {
    // Check if user already exists
    const existing = await this.userRepository.findOne({
      where: [
        { email: data.email },
        { phoneNumber: data.phoneNumber }
      ]
    });

    if (existing) {
      throw new Error('User with this email or phone number already exists');
    }

    const user = this.userRepository.create({
      name: data.name,
      email: data.email,
      phoneNumber: data.phoneNumber,
      password: data.password,
      tenantId: data.tenantId,
      createdBy
    });

    const savedUser = await this.userRepository.save(user);

    // Assign roles if provided
    if (data.roleIds && data.roleIds.length > 0) {
      await this.assignRoles(savedUser.id, data.roleIds, data.tenantId);
    }

    return await this.getById(savedUser.id) as User;
  }

  async update(id: string, data: UpdateUserDto, updatedBy?: string): Promise<User> {
    const user = await this.getById(id);
    if (!user) {
      throw new Error('User not found');
    }

    // Check for email/phone conflicts if updating
    if (data.email || data.phoneNumber) {
      const existing = await this.userRepository.findOne({
        where: [
          ...(data.email ? [{ email: data.email }] : []),
          ...(data.phoneNumber ? [{ phoneNumber: data.phoneNumber }] : [])
        ]
      });

      if (existing && existing.id !== id) {
        throw new Error('User with this email or phone number already exists');
      }
    }

    Object.assign(user, { ...data, updatedBy });
    return await this.userRepository.save(user);
  }

  async delete(id: string, deletedBy?: string): Promise<void> {
    const user = await this.getById(id);
    if (!user) {
      throw new Error('User not found');
    }

    user.isActive = false;
    user.deletedBy = deletedBy;
    user.deletedAt = new Date();
    
    await this.userRepository.save(user);
  }

  async assignRoles(userId: string, roleIds: string[], tenantId: string): Promise<void> {
    // Remove existing roles for this user in this tenant
    await this.userRoleRepository.delete({ userId, tenantId });

    // Verify roles exist
    const roles = await this.roleRepository.findByIds(roleIds);
    if (roles.length !== roleIds.length) {
      throw new Error('One or more roles not found');
    }

    // Create new role assignments
    const userRoles = roleIds.map(roleId => 
      this.userRoleRepository.create({ userId, roleId, tenantId })
    );

    await this.userRoleRepository.save(userRoles);
  }

  async getUserRoles(userId: string, tenantId: string): Promise<Role[]> {
    const userRoles = await this.userRoleRepository.find({
      where: { userId, tenantId },
      relations: ['role']
    });

    return userRoles.map(ur => ur.role);
  }
}
