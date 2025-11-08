import { CreateTemplateDto, UpdateTemplateDto, CreateCampaignDto } from '../dtos';
import { SessionStatus } from './session.interface';
import { NormalizedMessage, SignalRSessionStatus, CampaignProgress, SyncProgress } from './signalr.interface';

export interface IWhatsAppService {
  createSession(userId: string, deviceInfo?: any): Promise<{ sessionId: string; qrCode?: string | null }>;
  sendMessage(userId: string, phone: string, message: string): Promise<MessageResult>;
  sendMediaMessage(userId: string, phone: string, media: MediaMessage): Promise<MessageResult>;
  sendInteractiveMessage(userId: string, phone: string, interactive: InteractiveMessage): Promise<MessageResult>;
  sendLocationMessage(userId: string, phone: string, location: LocationMessage): Promise<MessageResult>;
  sendContactMessage(userId: string, phone: string, contact: ContactMessage): Promise<MessageResult>;
  sendReaction(userId: string, phone: string, messageId: string, emoji: string): Promise<MessageResult>;
  disconnectSession(userId: string): Promise<MessageResult>;
  getSessionStatus(userId: string): Promise<SessionStatus | null>;
  syncChats(userId: string, options?: SyncOptions): Promise<SyncResult>;
  syncContacts(userId: string): Promise<SyncResult>;
  syncGroups(userId: string): Promise<SyncResult>;
  syncHistory(userId: string, chatId: string, options?: HistorySyncOptions): Promise<SyncResult>;
}

export interface ITemplateManager {
  createTemplate(userId: string, template: CreateTemplateDto): Promise<Template>;
  updateTemplate(userId: string, templateId: string, updates: UpdateTemplateDto): Promise<Template>;
  deleteTemplate(userId: string, templateId: string): Promise<void>;
  getTemplate(userId: string, templateId: string): Promise<Template>;
  listTemplates(userId: string, filters?: TemplateFilters): Promise<Template[]>;
  renderTemplate(templateId: string, variables: Record<string, any>): Promise<RenderedTemplate>;
  previewTemplate(templateId: string, sampleData: Record<string, any>[]): Promise<TemplatePreview>;
}

export interface ICampaignEngine {
  createCampaign(userId: string, campaign: CreateCampaignDto): Promise<Campaign>;
  uploadExcelData(campaignId: string, file: Buffer): Promise<ExcelParseResult>;
  addPhoneNumbers(campaignId: string, numbers: PhoneNumberData[]): Promise<void>;
  runCampaign(campaignId: string): Promise<void>;
  pauseCampaign(campaignId: string): Promise<void>;
  resumeCampaign(campaignId: string): Promise<void>;
  getCampaignStats(campaignId: string): Promise<CampaignStats>;
}

export interface ISignalRService {
  emitSessionUpdate(userId: string, status: SignalRSessionStatus): Promise<void>;
  emitNewMessage(userId: string, message: NormalizedMessage): Promise<void>;
  emitMessageStatus(userId: string, messageId: string, status: string, metadata?: any): Promise<void>;
  emitContactUpdate(userId: string, contact: Contact): Promise<void>;
  emitGroupUpdate(userId: string, group: Group): Promise<void>;
  emitCampaignProgress(userId: string, campaignId: string, progress: CampaignProgress): Promise<void>;
  emitSyncProgress(userId: string, syncType: string, progress: SyncProgress): Promise<void>;
}

// Common interfaces
export interface MessageResult {
  success: boolean;
  message: string;
  data?: any;
}

export interface MediaMessage {
  type: 'image' | 'video' | 'audio' | 'document' | 'sticker';
  url?: string;
  buffer?: Buffer;
  caption?: string;
  mimetype?: string;
  filename?: string;
  ptt?: boolean; // Push to talk for audio
}

export interface InteractiveMessage {
  type: 'buttons' | 'list';
  body: {
    text: string;
  };
  footer?: {
    text: string;
  };
  header?: {
    text: string;
  };
  action: {
    buttons?: Array<{
      reply: {
        id: string;
        title: string;
      };
    }>;
    sections?: Array<{
      title: string;
      rows: Array<{
        id: string;
        title: string;
        description?: string;
      }>;
    }>;
    button?: string;
  };
}

export interface LocationMessage {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface ContactMessage {
  name: string;
  phone: string;
}

export interface SyncOptions {
  limit?: number;
  before?: Date;
}

export interface HistorySyncOptions {
  limit?: number;
  before?: string;
}

export interface SyncResult {
  success: boolean;
  count: number;
  data?: any;
}

// Template interfaces
export interface Template {
  id: string;
  userId: string;
  name: string;
  type: string;
  body: string;
  variables: string[];
  mediaUrl?: string;
  mediaType?: string;
  interactiveData?: any;
  description?: string;
  category?: string;
  usageCount: number;
  lastUsedAt?: Date;
}

export interface RenderedTemplate {
  body: string;
  mediaUrl?: string;
  interactiveData?: any;
  variables: Record<string, any>;
}

export interface TemplatePreview {
  samples: Array<{
    variables: Record<string, any>;
    rendered: RenderedTemplate;
  }>;
}

export interface TemplateFilters {
  type?: string;
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

// Campaign interfaces
export interface Campaign {
  id: string;
  userId: string;
  templateId: string;
  name: string;
  description?: string;
  status: string;
  recipients: Recipient[];
  stats: CampaignStats;
  settings: CampaignSettings;
  scheduledAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export interface Recipient {
  phoneNumber: string;
  variables: Record<string, any>;
  status: string;
  messageId?: string;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  error?: string;
  retryCount: number;
}

export interface CampaignStats {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  progress: number;
  successRate: number;
  startedAt?: Date;
  completedAt?: Date;
  estimatedCompletionTime?: Date;
  averageDeliveryTime?: number;
}

export interface CampaignSettings {
  batchSize: number;
  delayBetweenMessages: number;
  maxRetries: number;
  retryDelay: number;
  skipInvalidNumbers: boolean;
  skipDuplicates: boolean;
  timeZone?: string;
  sendingHours?: {
    start: string;
    end: string;
  };
}

export interface PhoneNumberData {
  phoneNumber: string;
  variables: Record<string, any>;
}

export interface ExcelParseResult {
  totalRows: number;
  validRows: number;
  invalidRows: Array<{
    row: number;
    data: any;
    errors: string[];
  }>;
  phoneNumbers: string[];
  variables: Record<string, any>[];
  columns: string[];
}

// Contact and Group interfaces
export interface Contact {
  id: string;
  userId: string;
  phoneNumber: string;
  name?: string;
  pushName?: string;
  businessName?: string;
  profilePicture?: string;
  status?: string;
  lastSeen?: Date;
  isBlocked: boolean;
  isBusiness: boolean;
  isEnterprise: boolean;
  isMyContact: boolean;
  labels?: string[];
  metadata?: Record<string, any>;
  lastMessageAt?: Date;
  messageCount: number;
  lastSyncAt?: Date;
}

export interface Group {
  id: string;
  userId: string;
  groupId: string;
  subject: string;
  description?: string;
  profilePicture?: string;
  owner?: string;
  participants: GroupParticipant[];
  settings: GroupSettings;
  groupCreatedAt?: Date;
  lastMessageAt?: Date;
  messageCount: number;
  isGroupActive: boolean;
  isMuted: boolean;
  mutedUntil?: Date;
  isPinned: boolean;
  isArchived: boolean;
  inviteCode?: string;
  metadata?: Record<string, any>;
  lastSyncAt?: Date;
}

export interface GroupParticipant {
  phoneNumber: string;
  name?: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  joinedAt?: Date;
  addedBy?: string;
}

export interface GroupSettings {
  onlyAdminsCanSend: boolean;
  onlyAdminsCanEditInfo: boolean;
  disappearingMessages?: {
    enabled: boolean;
    duration: number;
  };
  announcement: boolean;
  locked: boolean;
}