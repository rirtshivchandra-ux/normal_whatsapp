import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";
import { Template } from "./Template";

export enum CampaignStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

export interface Recipient {
  phoneNumber: string;
  variables: Record<string, any>;
  status: 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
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
  progress: number; // percentage
  startedAt?: Date;
  completedAt?: Date;
  estimatedCompletionTime?: Date;
  averageDeliveryTime?: number; // in seconds
  successRate: number; // percentage
}

export interface CampaignSettings {
  batchSize: number;
  delayBetweenMessages: number; // in milliseconds
  maxRetries: number;
  retryDelay: number; // in milliseconds
  skipInvalidNumbers: boolean;
  skipDuplicates: boolean;
  timeZone?: string;
  sendingHours?: {
    start: string; // HH:mm format
    end: string; // HH:mm format
  };
}

@Entity({ name: "campaigns" })
export class Campaign extends BaseModel {


  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Index()
  @Column({ type: "uuid" })
  templateId!: string;

  @ManyToOne(() => Template, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "templateId" })
  template!: Template;

  @Column({ type: "varchar" })
  name!: string;

  @Column({ type: "text", nullable: true })
  description?: string;

  @Column({ 
    type: "enum", 
    enum: CampaignStatus,
    default: CampaignStatus.DRAFT
  })
  status!: CampaignStatus;

  @Column({ type: "json" })
  recipients!: Recipient[];

  @Column({ type: "json" })
  stats!: CampaignStats;

  @Column({ type: "json" })
  settings!: CampaignSettings;

  @Column({ type: "timestamp", nullable: true })
  scheduledAt?: Date;

  @Column({ type: "timestamp", nullable: true })
  startedAt?: Date;

  @Column({ type: "timestamp", nullable: true })
  completedAt?: Date;

  @Column({ type: "timestamp", nullable: true })
  pausedAt?: Date;

  @Column({ type: "varchar", nullable: true })
  sourceType?: string; // 'excel', 'csv', 'manual', 'api'

  @Column({ type: "varchar", nullable: true })
  sourceFileName?: string;

  @Column({ type: "json", nullable: true })
  sourceMetadata?: Record<string, any>;

  @Column({ type: "text", nullable: true })
  error?: string;

  @Column({ type: "varchar", nullable: true })
  jobId?: string; // BullMQ job ID

  @Column({ type: "int", default: 0 })
  currentBatch!: number;

  @Column({ type: "int", default: 0 })
  totalBatches!: number;

  // Helper methods
  updateStats(): void {
    const total = this.recipients.length;
    const pending = this.recipients.filter(r => r.status === 'pending').length;
    const sent = this.recipients.filter(r => r.status === 'sent').length;
    const delivered = this.recipients.filter(r => r.status === 'delivered').length;
    const read = this.recipients.filter(r => r.status === 'read').length;
    const failed = this.recipients.filter(r => r.status === 'failed').length;

    const progress = total > 0 ? Math.round(((sent + delivered + read + failed) / total) * 100) : 0;
    const successRate = total > 0 ? Math.round(((sent + delivered + read) / total) * 100) : 0;

    this.stats = {
      total,
      pending,
      sent,
      delivered,
      read,
      failed,
      progress,
      successRate,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      estimatedCompletionTime: this.calculateEstimatedCompletion(),
      averageDeliveryTime: this.calculateAverageDeliveryTime()
    };
  }

  private calculateEstimatedCompletion(): Date | undefined {
    if (!this.startedAt || this.status === CampaignStatus.COMPLETED) {
      return undefined;
    }

    const totalMessages = this.recipients.length;
    const sentMessages = this.recipients.filter(r => r.status !== 'pending').length;
    
    if (sentMessages === 0) {
      return undefined;
    }

    const elapsedTime = Date.now() - this.startedAt.getTime();
    const averageTimePerMessage = elapsedTime / sentMessages;
    const remainingMessages = totalMessages - sentMessages;
    const estimatedRemainingTime = remainingMessages * averageTimePerMessage;

    return new Date(Date.now() + estimatedRemainingTime);
  }

  private calculateAverageDeliveryTime(): number | undefined {
    const deliveredMessages = this.recipients.filter(r => r.deliveredAt && r.sentAt);
    
    if (deliveredMessages.length === 0) {
      return undefined;
    }

    const totalDeliveryTime = deliveredMessages.reduce((sum, recipient) => {
      const deliveryTime = recipient.deliveredAt!.getTime() - recipient.sentAt!.getTime();
      return sum + deliveryTime;
    }, 0);

    return Math.round(totalDeliveryTime / deliveredMessages.length / 1000); // Convert to seconds
  }

  canStart(): boolean {
    return this.status === CampaignStatus.DRAFT || this.status === CampaignStatus.SCHEDULED;
  }

  canPause(): boolean {
    return this.status === CampaignStatus.RUNNING;
  }

  canResume(): boolean {
    return this.status === CampaignStatus.PAUSED;
  }

  canCancel(): boolean {
    return [CampaignStatus.DRAFT, CampaignStatus.SCHEDULED, CampaignStatus.RUNNING, CampaignStatus.PAUSED].includes(this.status);
  }

  isRunning(): boolean {
    return [CampaignStatus.RUNNING, CampaignStatus.PAUSED].includes(this.status);
  }

  isCompleted(): boolean {
    return [CampaignStatus.COMPLETED, CampaignStatus.FAILED, CampaignStatus.CANCELLED].includes(this.status);
  }
}