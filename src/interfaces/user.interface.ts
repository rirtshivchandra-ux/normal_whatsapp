export interface UserFilter {
  name?: string;
  email?: string;
  tenantId?: string;
  isActive?: boolean;
}

export interface UserWithRoles {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  tenantId: string;
  isActive: boolean;
  roles: string[];
}