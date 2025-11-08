import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
  LOCATION = 'location',
  CONTACT = 'contact',
  LIST = 'list',
  BUTTONS = 'buttons',
  INTERACTIVE = 'interactive',
  STICKER = 'sticker',
  REACTION = 'reaction'
}

export enum MessageStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed',
  RECEIVED = 'received'
}

export interface MessageContent {
  text?: string;
  caption?: string;
  url?: string;
  mimetype?: string;
  filename?: string;
  size?: number;
  duration?: number;
  latitude?: number;
  longitude?: number;
  address?: string;
  contactName?: string;
  contactPhone?: string;
  listTitle?: string;
  listDescription?: string;
  listItems?: Array<{
    id: string;
    title: string;
    description?: string;
  }>;
  buttons?: Array<{
    id: string;
    text: string;
    type?: string;
  }>;
  quotedMessage?: {
    id: string;
    text?: string;
    from: string;
  };
  mentions?: string[];
  metadata?: Record<string, any>;
}

@Entity({ name: "messages" })
export class Message extends BaseModel {


  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Index()
  @Column({ type: "varchar" })
  messageId!: string;

  @Column({ 
    type: "enum", 
    enum: MessageType 
  })
  type!: MessageType;

  @Index()
  @Column({ type: "varchar" })
  from!: string;

  @Index()
  @Column({ type: "varchar", nullable: true })
  to?: string;

  @Column({ type: "json" })
  content!: MessageContent;

  @Column({ 
    type: "enum", 
    enum: MessageStatus,
    default: MessageStatus.PENDING
  })
  status!: MessageStatus;

  @Index()
  @Column({ type: "timestamp" })
  timestamp!: Date;

  @Index()
  @Column({ type: "uuid", nullable: true })
  campaignId?: string;

  @Index()
  @Column({ type: "varchar", nullable: true })
  conversationId?: string;

  @Column({ type: "boolean", default: false })
  isFromMe!: boolean;

  @Column({ type: "boolean", default: false })
  isGroup!: boolean;

  @Column({ type: "varchar", nullable: true })
  groupId?: string;

  @Column({ type: "varchar", nullable: true })
  participant?: string;

  @Column({ type: "timestamp", nullable: true })
  deliveredAt?: Date;

  @Column({ type: "timestamp", nullable: true })
  readAt?: Date;

  @Column({ type: "text", nullable: true })
  error?: string;
}