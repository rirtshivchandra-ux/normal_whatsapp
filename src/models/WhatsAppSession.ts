import { Entity, Column, Index, ManyToOne, JoinColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

@Entity({ name: "whatsapp_sessions" })
export class WhatsAppSession extends BaseModel {
  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Index()
  @Column({ unique: true })
  sessionId!: string;

  @Column({ type: "text", nullable: true })
  creds?: string;

  @Column({ type: "text", nullable: true })
  keys?: string;

  @Column({ type: "timestamp", default: () => "CURRENT_TIMESTAMP" })
  lastActive!: Date;

  @Column({ type: "varchar", nullable: true })
  deviceName?: string;

  @Column({ type: "varchar", nullable: true })
  platform?: string;
}
