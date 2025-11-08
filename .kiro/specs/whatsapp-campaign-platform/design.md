# WhatsApp Campaign Platform Design

## Overview

The WhatsApp Messaging & Campaign Management Platform is a multi-tenant system built on Node.js with TypeScript that provides comprehensive WhatsApp automation capabilities. The platform integrates Baileys for WhatsApp Web API access, SignalR for real-time communication, Redis for queuing and caching, and TypeORM for data persistence. The system supports multiple concurrent WhatsApp sessions, bulk messaging campaigns, template management, and complete message synchronization.

## Architecture

### High-Level Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   SignalR Hub   │    │   REST API      │
│   Clients       │◄──►│   Real-time     │◄──►│   Express.js    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │                       │
                                ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   WhatsApp      │    │   Campaign      │    │   Template      │
│   Service       │◄──►│   Engine        │◄──►│   Manager       │
│   (Baileys)     │    │   (BullMQ)      │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Session       │    │   Message       │    │   Database      │
│   Manager       │    │   Queue         │    │   (PostgreSQL)  │
│   (File Auth)   │    │   (Redis)       │    │   + TypeORM     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Component Architecture

The system follows a layered architecture with clear separation of concerns:

- **Presentation Layer**: REST API controllers and SignalR hubs
- **Business Logic Layer**: Services for WhatsApp, campaigns, templates, and synchronization
- **Data Access Layer**: TypeORM repositories and entities
- **Infrastructure Layer**: Redis queues, file storage, and external integrations

## Components and Interfaces

### 1. Session Manager

**Purpose**: Manages WhatsApp authentication sessions using Baileys file-based auth state.

**Key Interfaces**:
```typescript
interface ISessionManager {
  createSession(userId: string): Promise<WhatsAppSession>
  getSession(userId: string): Promise<WhatsAppSession | null>
  deleteSession(userId: string): Promise<void>
  reconnectSession(userId: string): Promise<void>
  getQRCode(userId: string): Promise<string | null>
  getSessionStatus(userId: string): Promise<SessionStatus>
}

interface WhatsAppSession {
  userId: string
  connectionState: ConnectionState
  socket: WASocket
  authState: AuthenticationState
  qrCode?: string
  lastConnected: Date
}
```

**Implementation Details**:
- Uses Baileys `useMultiFileAuthState` for persistent authentication
- Stores auth files in `data/auth/{userId}/` directory structure
- Implements automatic reconnection with exponential backoff
- Maintains session registry in memory with Redis backup

### 2. WhatsApp Service

**Purpose**: Core service for WhatsApp operations using Baileys library.

**Key Interfaces**:
```typescript
interface IWhatsAppService {
  sendTextMessage(userId: string, phoneNumber: string, text: string): Promise<MessageResult>
  sendMediaMessage(userId: string, phoneNumber: string, media: MediaMessage): Promise<MessageResult>
  sendInteractiveMessage(userId: string, phoneNumber: string, interactive: InteractiveMessage): Promise<MessageResult>
  handleIncomingMessage(userId: string, message: WAMessage): Promise<void>
  syncChats(userId: string, options?: SyncOptions): Promise<SyncResult>
  syncContacts(userId: string): Promise<Contact[]>
  syncGroups(userId: string): Promise<Group[]>
}

interface MediaMessage {
  type: 'image' | 'video' | 'audio' | 'document'
  url?: string
  buffer?: Buffer
  caption?: string
  mimetype?: string
}
```

**Event Handling**:
- Processes all Baileys events: messages.upsert, messages.update, presence.update, etc.
- Normalizes message data and forwards to SignalR hub
- Implements message status tracking and delivery receipts

### 3. Campaign Engine

**Purpose**: Manages bulk messaging campaigns with Excel integration and queue processing.

**Key Interfaces**:
```typescript
interface ICampaignEngine {
  createCampaign(userId: string, campaign: CreateCampaignDto): Promise<Campaign>
  uploadExcelData(campaignId: string, file: Buffer): Promise<ExcelParseResult>
  addPhoneNumbers(campaignId: string, numbers: PhoneNumberData[]): Promise<void>
  runCampaign(campaignId: string): Promise<void>
  pauseCampaign(campaignId: string): Promise<void>
  resumeCampaign(campaignId: string): Promise<void>
  getCampaignStats(campaignId: string): Promise<CampaignStats>
}

interface Campaign {
  id: string
  userId: string
  templateId: string
  name: string
  status: CampaignStatus
  recipients: Recipient[]
  stats: CampaignStats
  scheduledAt?: Date
  createdAt: Date
}
```

**Queue Processing**:
- Uses BullMQ for reliable message queue processing
- Implements batch processing with configurable delays
- Supports campaign pause/resume functionality
- Tracks message delivery status and updates statistics

### 4. Template Manager

**Purpose**: Manages message templates with variable substitution capabilities.

**Key Interfaces**:
```typescript
interface ITemplateManager {
  createTemplate(userId: string, template: CreateTemplateDto): Promise<Template>
  updateTemplate(userId: string, templateId: string, updates: UpdateTemplateDto): Promise<Template>
  deleteTemplate(userId: string, templateId: string): Promise<void>
  getTemplate(userId: string, templateId: string): Promise<Template>
  listTemplates(userId: string): Promise<Template[]>
  renderTemplate(templateId: string, variables: Record<string, any>): Promise<RenderedTemplate>
  previewTemplate(templateId: string, sampleData: Record<string, any>[]): Promise<TemplatePreview>
}

interface Template {
  id: string
  userId: string
  name: string
  type: 'text' | 'media' | 'interactive'
  body: string
  variables: string[]
  mediaUrl?: string
  interactiveData?: InteractiveTemplateData
}
```

**Variable Processing**:
- Supports {{variable}} placeholder syntax
- Validates variable names and required fields
- Implements safe variable substitution with escaping
- Provides preview functionality for template testing

### 5. SignalR Hub

**Purpose**: Provides real-time communication between server and connected clients.

**Key Interfaces**:
```typescript
interface ISignalRService {
  emitSessionUpdate(userId: string, status: SessionStatus): Promise<void>
  emitNewMessage(userId: string, message: NormalizedMessage): Promise<void>
  emitMessageStatus(userId: string, messageId: string, status: MessageStatus): Promise<void>
  emitContactUpdate(userId: string, contact: Contact): Promise<void>
  emitGroupUpdate(userId: string, group: Group): Promise<void>
  emitCampaignProgress(userId: string, campaignId: string, progress: CampaignProgress): Promise<void>
  emitSyncProgress(userId: string, syncType: string, progress: SyncProgress): Promise<void>
}

interface NormalizedMessage {
  id: string
  userId: string
  type: MessageType
  from: string
  to?: string
  content: MessageContent
  timestamp: Date
  status: MessageStatus
}
```

**Connection Management**:
- Implements user-based connection grouping
- Handles connection authentication and authorization
- Manages connection lifecycle and cleanup

### 6. Excel Parser

**Purpose**: Processes Excel/CSV files for campaign recipient data.

**Key Interfaces**:
```typescript
interface IExcelParser {
  parseFile(file: Buffer, options: ParseOptions): Promise<ExcelParseResult>
  validatePhoneNumbers(numbers: string[]): Promise<ValidationResult>
  mapVariables(data: any[], mapping: VariableMapping): Promise<MappedData[]>
  generatePreview(data: MappedData[], template: Template, count: number): Promise<PreviewResult>
}

interface ExcelParseResult {
  totalRows: number
  validRows: number
  invalidRows: InvalidRow[]
  phoneNumbers: string[]
  variables: Record<string, any>[]
  columns: string[]
}
```

**Data Processing**:
- Supports .xlsx and .csv file formats
- Validates phone numbers in E.164 format
- Removes duplicates and invalid entries
- Maps Excel columns to template variables

## Data Models

### Core Entities

```typescript
// WhatsApp Session Entity
@Entity('whatsapp_sessions')
export class WhatsAppSession {
  @PrimaryColumn()
  userId: string

  @Column()
  connectionState: ConnectionState

  @Column({ type: 'timestamp', nullable: true })
  lastConnected: Date

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>
}

// Message Entity
@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column()
  userId: string

  @Column()
  messageId: string

  @Column()
  type: MessageType

  @Column()
  from: string

  @Column({ nullable: true })
  to: string

  @Column({ type: 'json' })
  content: MessageContent

  @Column()
  status: MessageStatus

  @Column({ type: 'timestamp' })
  timestamp: Date

  @Column({ nullable: true })
  campaignId: string
}

// Template Entity
@Entity('templates')
export class Template {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column()
  userId: string

  @Column()
  name: string

  @Column()
  type: TemplateType

  @Column({ type: 'text' })
  body: string

  @Column({ type: 'json' })
  variables: string[]

  @Column({ nullable: true })
  mediaUrl: string

  @Column({ type: 'json', nullable: true })
  interactiveData: InteractiveTemplateData
}

// Campaign Entity
@Entity('campaigns')
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column()
  userId: string

  @Column()
  templateId: string

  @Column()
  name: string

  @Column()
  status: CampaignStatus

  @Column({ type: 'json' })
  recipients: Recipient[]

  @Column({ type: 'json' })
  stats: CampaignStats

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date

  @Column({ type: 'timestamp' })
  createdAt: Date
}
```

### Database Relationships

- Users have multiple WhatsApp sessions (1:N)
- Users have multiple templates (1:N)
- Users have multiple campaigns (1:N)
- Campaigns reference templates (N:1)
- Messages can belong to campaigns (N:1)
- Contacts and groups are linked to users (N:1)

## Error Handling

### Error Categories

1. **Authentication Errors**: QR code expiry, session disconnection
2. **Validation Errors**: Invalid phone numbers, malformed templates
3. **Rate Limiting**: WhatsApp API limits, queue overflow
4. **Network Errors**: Connection timeouts, service unavailability
5. **Data Errors**: Database constraints, file parsing failures

### Error Handling Strategy

```typescript
interface ErrorHandler {
  handleWhatsAppError(error: WAError, context: ErrorContext): Promise<ErrorResponse>
  handleValidationError(error: ValidationError): ErrorResponse
  handleRateLimitError(error: RateLimitError): Promise<RetryResponse>
  handleNetworkError(error: NetworkError): Promise<RetryResponse>
}

interface RetryPolicy {
  maxRetries: number
  backoffStrategy: 'exponential' | 'linear' | 'fixed'
  baseDelay: number
  maxDelay: number
}
```

**Implementation**:
- Exponential backoff for network and rate limit errors
- Circuit breaker pattern for external service calls
- Graceful degradation for non-critical features
- Comprehensive logging with correlation IDs

## Testing Strategy

### Unit Testing
- Service layer methods with mocked dependencies
- Template rendering and variable substitution
- Phone number validation and formatting
- Message normalization and transformation

### Integration Testing
- Database operations with test database
- Redis queue operations
- File upload and parsing functionality
- SignalR hub event emission

### End-to-End Testing
- Complete campaign workflow from creation to completion
- WhatsApp session lifecycle management
- Real-time event propagation through SignalR
- API endpoint functionality with authentication

### Performance Testing
- Bulk message sending under load
- Concurrent session management
- Database query optimization
- Memory usage during large file processing

**Testing Tools**:
- Jest for unit and integration tests
- Supertest for API endpoint testing
- Redis Memory Server for queue testing
- Test containers for database testing

## Security Considerations

### Authentication & Authorization
- JWT-based API authentication
- Role-based access control for multi-tenant support
- Session isolation between users
- Secure file storage for auth credentials

### Data Protection
- Encryption of sensitive data at rest
- Secure transmission of media files
- Phone number anonymization in logs
- GDPR compliance for contact data

### Rate Limiting & Abuse Prevention
- API rate limiting per user/IP
- WhatsApp message rate limiting
- File upload size restrictions
- Campaign recipient limits

### Infrastructure Security
- Redis authentication and encryption
- Database connection security
- File system access controls
- Environment variable protection