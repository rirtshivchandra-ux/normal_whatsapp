export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  tenantId: string;
  roles?: string[];
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export interface JwtPayload {
  userId: string;
  tenantId: string;
}