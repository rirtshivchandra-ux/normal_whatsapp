import * as bcrypt from 'bcrypt';
import { AppDataSource } from '../config/data-source';
import { User } from '../models/User';
import { Tenant } from '../models/Tenant';
import { LoginDto, RegisterDto } from '../dtos/auth.dto';
import { AuthResponse } from '../interfaces/auth.interface';
import jwt, { Secret } from "jsonwebtoken";

export class AuthService {
  private userRepository = AppDataSource.getRepository(User);
  private tenantRepository = AppDataSource.getRepository(Tenant);

  async register(data: RegisterDto): Promise<AuthResponse> {
    // Check if tenant exists
    const tenant = await this.tenantRepository.findOne({ where: { id: data.tenantId } });
    if (!tenant) {
      throw new Error('Tenant not found');
    }

    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: [
        { email: data.email },
        { phoneNumber: data.phoneNumber }
      ]
    });

    if (existingUser) {
      throw new Error('User with this email or phone number already exists');
    }

    // Create user
    const user = this.userRepository.create({
      ...data,
      tenantId: data.tenantId
    });

    const savedUser = await this.userRepository.save(user);

    // Generate token
    const token = this.generateToken(savedUser.id, data.tenantId);

    return {
      user: {
        id: savedUser.id,
        name: savedUser.name,
        email: savedUser.email,
        phoneNumber: savedUser.phoneNumber,
        tenantId: savedUser.tenantId
      },
      token
    };
  }

  async login(data: LoginDto): Promise<AuthResponse> {
    const user = await this.userRepository.findOne({
      where: { email: data.email },
      relations: ['userRoles', 'userRoles.role']
    });

    if (!user || !user.isActive) {
      throw new Error('Invalid credentials or inactive user');
    }

    // If tenantId is provided, verify user belongs to that tenant
    if (data.tenantId && user.tenantId !== data.tenantId) {
      throw new Error('User does not belong to this tenant');
    }

    const isPasswordValid = await bcrypt.compare(data.password, user.password);
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    const token = this.generateToken(user.id, user.tenantId);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        tenantId: user.tenantId,
        roles: user.userRoles?.map(ur => ur.role.name) || []
      },
      token
    };
  }

//   private generateToken(userId: string, tenantId: string): string {
//     // Temporary implementation - will fix JWT later
//     return `temp_token_${userId}_${tenantId}_${Date.now()}`;
//   }
    private generateToken(userId: string, tenantId: string): string {
        const secret = process.env.JWT_SECRET as Secret;
        if (!secret) {
            throw new Error("JWT_SECRET is not defined");
        }

        return jwt.sign(
            { userId, tenantId },
            secret,
            {
            expiresIn: "1h" // optional
            }
        );
    }
}