export class CreateTenantDto {
  name!: string;
  domain?: string;
  ConnectionString?: string;
}

export class UpdateTenantDto {
  name?: string;
  domain?: string;
  ConnectionString?: string;
  isActive?: boolean;
}