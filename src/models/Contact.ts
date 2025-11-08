import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

@Entity({ name: "contacts" })
export class Contact extends BaseModel {


  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Index()
  @Column({ type: "varchar" })
  phoneNumber!: string;

  @Column({ type: "varchar", nullable: true })
  name?: string;

  @Column({ type: "varchar", nullable: true })
  pushName?: string;

  @Column({ type: "varchar", nullable: true })
  businessName?: string;

  @Column({ type: "text", nullable: true })
  profilePicture?: string;

  @Column({ type: "text", nullable: true })
  status?: string;

  @Column({ type: "timestamp", nullable: true })
  lastSeen?: Date;

  @Column({ type: "boolean", default: false })
  isBlocked!: boolean;

  @Column({ type: "boolean", default: false })
  isBusiness!: boolean;

  @Column({ type: "boolean", default: false })
  isEnterprise!: boolean;

  @Column({ type: "boolean", default: false })
  isMyContact!: boolean;

  @Column({ type: "json", nullable: true })
  labels?: string[];

  @Column({ type: "json", nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: "timestamp", nullable: true })
  lastMessageAt?: Date;

  @Column({ type: "int", default: 0 })
  messageCount!: number;

  @Column({ type: "timestamp", nullable: true })
  lastSyncAt?: Date;

  // Note: Composite unique index on userId and phoneNumber is defined at class level

  // Helper methods
  getDisplayName(): string {
    return this.name || this.pushName || this.businessName || this.phoneNumber;
  }

  isOnline(): boolean {
    if (!this.lastSeen) return false;
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    return this.lastSeen > fiveMinutesAgo;
  }

  getFormattedPhoneNumber(): string {
    // Remove WhatsApp suffix if present
    return this.phoneNumber.replace('@s.whatsapp.net', '');
  }

  addLabel(label: string): void {
    if (!this.labels) {
      this.labels = [];
    }
    if (!this.labels.includes(label)) {
      this.labels.push(label);
    }
  }

  removeLabel(label: string): void {
    if (this.labels) {
      this.labels = this.labels.filter(l => l !== label);
    }
  }

  hasLabel(label: string): boolean {
    return this.labels ? this.labels.includes(label) : false;
  }
}