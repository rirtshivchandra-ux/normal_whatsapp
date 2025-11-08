import { Entity, Column, Index, ManyToOne, JoinColumn, PrimaryGeneratedColumn } from "typeorm";
import { BaseModel } from "./BaseModel";
import { User } from "./User";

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
    duration: number; // in seconds
  };
  announcement: boolean;
  locked: boolean;
}

@Entity({ name: "groups" })
export class Group extends BaseModel {


  @Index()
  @Column({ type: "uuid" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Index()
  @Column({ type: "varchar" })
  groupId!: string;

  @Column({ type: "varchar" })
  subject!: string;

  @Column({ type: "text", nullable: true })
  description?: string;

  @Column({ type: "text", nullable: true })
  profilePicture?: string;

  @Column({ type: "varchar", nullable: true })
  owner?: string;

  @Column({ type: "json" })
  participants!: GroupParticipant[];

  @Column({ type: "json" })
  settings!: GroupSettings;

  @Column({ type: "timestamp", nullable: true })
  groupCreatedAt?: Date;

  @Column({ type: "timestamp", nullable: true })
  lastMessageAt?: Date;

  @Column({ type: "int", default: 0 })
  messageCount!: number;

  @Column({ type: "boolean", default: true })
  isGroupActive!: boolean;

  @Column({ type: "boolean", default: false })
  isMuted!: boolean;

  @Column({ type: "timestamp", nullable: true })
  mutedUntil?: Date;

  @Column({ type: "boolean", default: false })
  isPinned!: boolean;

  @Column({ type: "boolean", default: false })
  isArchived!: boolean;

  @Column({ type: "json", nullable: true })
  inviteCode?: string;

  @Column({ type: "json", nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: "timestamp", nullable: true })
  lastSyncAt?: Date;

  // Note: Composite unique index on userId and groupId is defined at class level

  // Helper methods
  getParticipantCount(): number {
    return this.participants.length;
  }

  getAdminCount(): number {
    return this.participants.filter(p => p.isAdmin || p.isSuperAdmin).length;
  }

  isParticipant(phoneNumber: string): boolean {
    return this.participants.some(p => p.phoneNumber === phoneNumber);
  }

  isAdmin(phoneNumber: string): boolean {
    const participant = this.participants.find(p => p.phoneNumber === phoneNumber);
    return participant ? (participant.isAdmin || participant.isSuperAdmin) : false;
  }

  isSuperAdmin(phoneNumber: string): boolean {
    const participant = this.participants.find(p => p.phoneNumber === phoneNumber);
    return participant ? participant.isSuperAdmin : false;
  }

  addParticipant(participant: GroupParticipant): void {
    if (!this.isParticipant(participant.phoneNumber)) {
      this.participants.push({
        ...participant,
        joinedAt: participant.joinedAt || new Date()
      });
    }
  }

  removeParticipant(phoneNumber: string): void {
    this.participants = this.participants.filter(p => p.phoneNumber !== phoneNumber);
  }

  updateParticipant(phoneNumber: string, updates: Partial<GroupParticipant>): void {
    const index = this.participants.findIndex(p => p.phoneNumber === phoneNumber);
    if (index !== -1) {
      this.participants[index] = { ...this.participants[index], ...updates };
    }
  }

  getParticipant(phoneNumber: string): GroupParticipant | undefined {
    return this.participants.find(p => p.phoneNumber === phoneNumber);
  }

  getAdmins(): GroupParticipant[] {
    return this.participants.filter(p => p.isAdmin || p.isSuperAdmin);
  }

  getRegularParticipants(): GroupParticipant[] {
    return this.participants.filter(p => !p.isAdmin && !p.isSuperAdmin);
  }

  canSendMessage(phoneNumber: string): boolean {
    if (!this.isParticipant(phoneNumber)) {
      return false;
    }

    if (this.settings.onlyAdminsCanSend) {
      return this.isAdmin(phoneNumber);
    }

    return true;
  }

  canEditInfo(phoneNumber: string): boolean {
    if (!this.isParticipant(phoneNumber)) {
      return false;
    }

    if (this.settings.onlyAdminsCanEditInfo) {
      return this.isAdmin(phoneNumber);
    }

    return true;
  }

  isMutedFor(phoneNumber: string): boolean {
    if (!this.isMuted) {
      return false;
    }

    if (!this.mutedUntil) {
      return true; // Muted indefinitely
    }

    return new Date() < this.mutedUntil;
  }

  getFormattedGroupId(): string {
    // Remove WhatsApp suffix if present
    return this.groupId.replace('@g.us', '');
  }
}