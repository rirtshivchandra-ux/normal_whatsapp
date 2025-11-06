export class LoginDto {
  email!: string;
  password!: string;
  tenantId?: string;
}

export class RegisterDto {
  name!: string;
  email!: string;
  phoneNumber!: string;
  password!: string;
  tenantId!: string;
}

export class AuthResponseDto {
  user!: {
    id: string;
    name: string;
    email: string;
    phoneNumber: string;
    tenantId: string;
    roles?: string[];
  };
  token!: string;
}