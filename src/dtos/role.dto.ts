export class CreateRoleDto {
  name!: string;
  description?: string;
}

export class UpdateRoleDto {
  name?: string;
  description?: string;
  isActive?: boolean;
}