import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

export enum ConnectionState {
  INITIALIZING = "initializing",
  CONNECTING = "connecting",
  QR_READY = "qr_ready",
  CONNECTED = "connected",
  DISCONNECTED = "disconnected",
  FAILED = "failed",
}

@Entity({ name: "whatsapp_sessions" })
@Index(["userId"], { unique: true }) // ✅ Add this line
export class WhatsAppSession extends BaseModel {
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "enum", enum: ConnectionState, default: ConnectionState.INITIALIZING })
  connectionState!: ConnectionState;

  @Column({ type: "timestamp", nullable: true })
  lastConnected?: Date;

  @Column({ type: "json", nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: "text", nullable: true })
  qrCode?: string;

  @Column({ type: "varchar", nullable: true })
  deviceName?: string;

  @Column({ type: "varchar", nullable: true })
  platform?: string;

  @Column({ type: "int", default: 0 })
  retryCount!: number;

  @Column({ type: "timestamp", nullable: true })
  nextRetryAt?: Date;

  @Column({ type: "text", nullable: true })
  error?: string;

  @Column({ type: "varchar", nullable: true })
  sessionId?: string;

  @Column({ type: "text", nullable: true })
  creds?: string;

  @Column({ type: "text", nullable: true })
  keys?: string;

  @Column({ type: "timestamp", nullable: true })
  lastActive?: Date;
}
