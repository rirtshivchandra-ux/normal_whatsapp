export class CreateUserDto {
  name!: string;
  email!: string;
  phoneNumber!: string;
  password!: string;
  tenantId!: string;
  roleIds?: string[];
}

export class UpdateUserDto {
  name?: string;
  email?: string;
  phoneNumber?: string;
  password?: string;
  isActive?: boolean;
}

export class AssignRolesDto {
  roleIds!: string[];
}