import { AppDataSource } from '../config/data-source';
import { Tenant } from '../models/Tenant';
import { CreateTenantDto, UpdateTenantDto } from '../dtos/tenant.dto';

export class TenantService {
  private tenantRepository = AppDataSource.getRepository(Tenant);

  async getAll(): Promise<Tenant[]> {
    return await this.tenantRepository.find({
      where: { isActive: true }
    });
  }

  async getById(id: string): Promise<Tenant | null> {
    return await this.tenantRepository.findOne({
      where: { id, isActive: true }
    });
  }

  async create(data: CreateTenantDto, createdBy?: string): Promise<Tenant> {
    // Check if tenant with same name or domain exists
    const existing = await this.tenantRepository.findOne({
      where: [
        { name: data.name },
        ...(data.domain ? [{ domain: data.domain }] : [])
      ]
    });

    if (existing) {
      throw new Error('Tenant with this name or domain already exists');
    }

    const tenant = this.tenantRepository.create({
      ...data,
      createdBy
    });

    return await this.tenantRepository.save(tenant);
  }

  async update(id: string, data: UpdateTenantDto, updatedBy?: string): Promise<Tenant> {
    const tenant = await this.getById(id);
    if (!tenant) {
      throw new Error('Tenant not found');
    }

    // Check for name/domain conflicts if updating
    if (data.name || data.domain) {
      const existing = await this.tenantRepository.findOne({
        where: [
          ...(data.name ? [{ name: data.name }] : []),
          ...(data.domain ? [{ domain: data.domain }] : [])
        ]
      });

      if (existing && existing.id !== id) {
        throw new Error('Tenant with this name or domain already exists');
      }
    }

    Object.assign(tenant, { ...data, updatedBy });
    return await this.tenantRepository.save(tenant);
  }

  async delete(id: string, deletedBy?: string): Promise<void> {
    const tenant = await this.getById(id);
    if (!tenant) {
      throw new Error('Tenant not found');
    }

    tenant.isActive = false;
    tenant.deletedBy = deletedBy;
    tenant.deletedAt = new Date();
    
    await this.tenantRepository.save(tenant);
  }
}