# File-Based Authentication System Design

## Overview

This design document outlines the architecture for converting the existing database-based authentication system to a file-based system. The new system will maintain the same API interface while storing user, tenant, and role data in JSON files instead of a database.

## Architecture

### High-Level Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Controllers   │───▶│    Services      │───▶│ File Managers   │
│                 │    │                  │    │                 │
│ - AuthController│    │ - FileAuthService│    │ - UserFileManager│
│ - UserController│    │ - FileUserService│    │ - TenantFileManager│
└─────────────────┘    └──────────────────┘    │ - RoleFileManager│
                                               └─────────────────┘
                                                        │
                                                        ▼
                                               ┌─────────────────┐
                                               │   JSON Files    │
                                               │                 │
                                               │ - users.json    │
                                               │ - tenants.json  │
                                               │ - roles.json    │
                                               └─────────────────┘
```

### File Structure

The system will use three main JSON files stored in a `data/` directory:

1. **users.json** - Contains user data organized by tenant
2. **tenants.json** - Contains tenant information
3. **roles.json** - Contains role definitions and user-role assignments

## Components and Interfaces

### 1. File Managers

#### UserFileManager
```typescript
interface UserFileManager {
  loadUsers(): Promise<UserFileData>;
  saveUsers(data: UserFileData): Promise<void>;
  getUserByEmail(email: string, tenantId?: string): Promise<FileUser | null>;
  createUser(user: FileUser): Promise<FileUser>;
  updateUser(userId: string, updates: Partial<FileUser>): Promise<FileUser>;
  deleteUser(userId: string): Promise<void>;
}
```

#### TenantFileManager
```typescript
interface TenantFileManager {
  loadTenants(): Promise<TenantFileData>;
  saveTenants(data: TenantFileData): Promise<void>;
  getTenantById(tenantId: string): Promise<FileTenant | null>;
  createTenant(tenant: FileTenant): Promise<FileTenant>;
}
```

#### RoleFileManager
```typescript
interface RoleFileManager {
  loadRoles(): Promise<RoleFileData>;
  saveRoles(data: RoleFileData): Promise<void>;
  getUserRoles(userId: string, tenantId: string): Promise<string[]>;
  assignRoles(userId: string, tenantId: string, roleIds: string[]): Promise<void>;
}
```

### 2. File-Based Services

#### FileAuthService
Replaces the existing `AuthService` with file-based operations:
```typescript
class FileAuthService {
  private userFileManager: UserFileManager;
  private tenantFileManager: TenantFileManager;
  private roleFileManager: RoleFileManager;

  async register(data: RegisterDto): Promise<AuthResponse>;
  async login(data: LoginDto): Promise<AuthResponse>;
  private generateToken(userId: string, tenantId: string): string;
}
```

#### FileUserService
Replaces the existing `UserService` with file-based operations:
```typescript
class FileUserService {
  private userFileManager: UserFileManager;
  private roleFileManager: RoleFileManager;

  async getAll(tenantId: string): Promise<FileUser[]>;
  async getById(userId: string): Promise<FileUser | null>;
  async create(data: CreateUserDto, createdBy?: string): Promise<FileUser>;
  async update(userId: string, data: UpdateUserDto, updatedBy?: string): Promise<FileUser>;
  async delete(userId: string, deletedBy?: string): Promise<void>;
  async assignRoles(userId: string, roleIds: string[], tenantId: string): Promise<void>;
  async getUserRoles(userId: string, tenantId: string): Promise<string[]>;
}
```

### 3. File Locking Mechanism

To handle concurrent access safely:
```typescript
class FileLockManager {
  private locks: Map<string, Promise<void>>;
  
  async withLock<T>(filePath: string, operation: () => Promise<T>): Promise<T>;
  private acquireLock(filePath: string): Promise<void>;
  private releaseLock(filePath: string): void;
}
```

## Data Models

### File Data Structures

#### users.json
```json
{
  "users": {
    "user-id-1": {
      "id": "user-id-1",
      "tenantId": "tenant-id-1",
      "name": "John Doe",
      "email": "john@example.com",
      "phoneNumber": "+1234567890",
      "password": "$2b$10$hashedpassword",
      "isActive": true,
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z",
      "createdBy": "system",
      "updatedBy": "system"
    }
  },
  "usersByTenant": {
    "tenant-id-1": ["user-id-1", "user-id-2"],
    "tenant-id-2": ["user-id-3"]
  },
  "usersByEmail": {
    "john@example.com": "user-id-1"
  }
}
```

#### tenants.json
```json
{
  "tenants": {
    "tenant-id-1": {
      "id": "tenant-id-1",
      "name": "Company A",
      "domain": "company-a.com",
      "isActive": true,
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  }
}
```

#### roles.json
```json
{
  "roles": {
    "role-id-1": {
      "id": "role-id-1",
      "name": "admin",
      "description": "Administrator role",
      "tenantId": "tenant-id-1"
    }
  },
  "userRoles": {
    "tenant-id-1": {
      "user-id-1": ["role-id-1", "role-id-2"]
    }
  }
}
```

### TypeScript Interfaces

```typescript
interface FileUser {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phoneNumber: string;
  password: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

interface FileTenant {
  id: string;
  name: string;
  domain?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface FileRole {
  id: string;
  name: string;
  description?: string;
  tenantId: string;
}

interface UserFileData {
  users: Record<string, FileUser>;
  usersByTenant: Record<string, string[]>;
  usersByEmail: Record<string, string>;
}

interface TenantFileData {
  tenants: Record<string, FileTenant>;
}

interface RoleFileData {
  roles: Record<string, FileRole>;
  userRoles: Record<string, Record<string, string[]>>;
}
```

## Error Handling

### File Operation Errors
- **File Not Found**: Create default empty structure
- **Permission Denied**: Log error and return appropriate HTTP status
- **Concurrent Access**: Use file locking mechanism
- **Corrupted Data**: Validate JSON structure and provide fallback

### Authentication Errors
- **Invalid Credentials**: Same error handling as database version
- **User Not Found**: Same error handling as database version
- **Tenant Validation**: Same error handling as database version

### Error Response Format
Maintain the same error response format as the current system:
```typescript
interface ErrorResponse {
  message: string;
  errors?: any[];
}
```

## Testing Strategy

### Unit Tests
- File manager operations (read, write, update, delete)
- Service layer methods with mocked file managers
- Authentication and authorization logic
- File locking mechanism
- Error handling scenarios

### Integration Tests
- End-to-end authentication flow
- Multi-tenant data isolation
- Concurrent access scenarios
- File corruption recovery

### Performance Tests
- File read/write performance with large datasets
- Concurrent user authentication
- Memory usage with large user files

## Migration Strategy

### Data Migration
1. Create migration script to export existing database data
2. Transform database records to file format
3. Validate migrated data integrity
4. Backup original database before migration

### Deployment Strategy
1. Deploy new file-based system alongside database system
2. Run both systems in parallel for validation
3. Switch traffic to file-based system
4. Monitor for issues and rollback capability

## Security Considerations

### File Security
- Store data files in secure directory with restricted permissions
- Implement file encryption for sensitive data (optional)
- Regular backup of authentication files
- Audit logging for file access

### Password Security
- Maintain bcrypt hashing (same as current system)
- Same password validation rules
- No changes to JWT token generation/validation

## Performance Considerations

### File Size Management
- Monitor file sizes and implement archiving for inactive users
- Consider splitting large tenant data into separate files
- Implement caching for frequently accessed data

### Optimization Strategies
- In-memory caching of user data with TTL
- Lazy loading of tenant and role data
- Batch operations for multiple user updates
- Asynchronous file operations where possible