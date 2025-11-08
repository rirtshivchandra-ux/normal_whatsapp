import { SessionStatus } from '../interfaces/session.interface';
import { messageRateLimiter } from '../utils/message-rate-limiter';
import { WhatsAppConnectionService } from './connection';
import { AppDataSource } from '../config/data-source';
import { WhatsAppSession, ConnectionState } from '../models/WhatsAppSession';

// Baileys loading is now handled by the connection service

export class WhatsAppService {
  private static instance: WhatsAppService;
  private static isRestoring: boolean = false;
  private static hasRestored: boolean = false;
  
  private connectionService!: WhatsAppConnectionService;
  private sessionRepository = AppDataSource.getRepository(WhatsAppSession);

  constructor() {
    // Use singleton pattern to avoid multiple instances
    if (WhatsAppService.instance) {
      return WhatsAppService.instance;
    }

    // Use singleton connection service
    this.connectionService = WhatsAppConnectionService.getInstance();
    WhatsAppService.instance = this;
    
    // Only initialize once
    if (!WhatsAppService.hasRestored && !WhatsAppService.isRestoring) {
      this.initializeWhenReady();
    }
  }

  /** Initialize service when database is ready */
  private initializeWhenReady() {
    // Prevent multiple initialization attempts
    if (WhatsAppService.isRestoring || WhatsAppService.hasRestored) {
      return;
    }

    WhatsAppService.isRestoring = true;

    // Wait for database to be initialized before restoring sessions
    const maxWaitTime = 30000; // 30 seconds
    const checkInterval = 500; // 500ms
    let waited = 0;
    // const waitForDb = setInterval(async () => {
    //   if (AppDataSource.isInitialized) {
    //     clearInterval(waitForDb);
    //     console.log('✅ Database initialized, restoring WhatsApp sessions...');
    //     await this.restoreSessions();
    //     WhatsAppService.hasRestored = true;
    //     WhatsAppService.isRestoring = false;
    //   } else if (waited >= maxWaitTime) {
    //     clearInterval(waitForDb);
    //     console.warn('⚠️ Database initialization timeout, skipping session restoration');
    //     WhatsAppService.isRestoring = false;
    //   } else {
    //     waited += checkInterval;
    //   }
    // }, checkInterval);
  }

  /** Load saved sessions from database and reconnect them automatically */
  private async restoreSessions() {
    try {
      await this.restoreSessionsFromDatabase();
    } catch (error) {
      console.error("Failed to restore sessions:", error);
    }
  }

  /** Restore sessions from PostgreSQL database */
  private async restoreSessionsFromDatabase() {
    try {
      if (!AppDataSource.isInitialized) {
        console.log("Database not initialized yet, skipping database session restoration");
        return;
      }

      // Use the connection service to restore all connected sessions
      await this.connectionService.restoreAllConnectedSessions();
    } catch (error) {
      console.error("Failed to restore sessions from database:", error);
    }
  }

  /** Manually trigger session restoration (useful for testing or recovery) */
  async manuallyRestoreSessions(): Promise<{ success: boolean; message: string }> {
    try {
      if (!AppDataSource.isInitialized) {
        return {
          success: false,
          message: "Database not initialized"
        };
      }

      console.log('🔄 Manually triggering session restoration...');
      await this.connectionService.restoreAllConnectedSessions();
      
      return {
        success: true,
        message: "Sessions restored successfully"
      };
    } catch (error) {
      console.error("Failed to manually restore sessions:", error);
      return {
        success: false,
        message: `Failed to restore sessions: ${error}`
      };
    }
  }

  /** Get singleton instance */
  static getInstance(): WhatsAppService {
    if (!WhatsAppService.instance) {
      WhatsAppService.instance = new WhatsAppService();
    }
    return WhatsAppService.instance;
  }

  /** Check if sessions have been restored */
  static hasRestoredSessions(): boolean {
    return WhatsAppService.hasRestored;
  }

  /** Reset singleton (useful for testing) */
  static resetInstance(): void {
    WhatsAppService.instance = null as any;
    WhatsAppService.hasRestored = false;
    WhatsAppService.isRestoring = false;
  }

  /** Update session in database */
  private async updateSessionInDatabase(userId: string, updates: Partial<WhatsAppSession>) {
    try {
      await this.sessionRepository.update({ userId }, { ...updates, updatedAt: new Date() });
    } catch (error) {
      console.warn(`⚠️ Failed to update session in database for ${userId}:`, error);
    }
  }

  /** Get session from database */
  private async getSessionFromDatabase(userId: string): Promise<WhatsAppSession | null> {
    try {
      return await this.sessionRepository.findOne({ where: { userId } });
    } catch (error) {
      console.warn(`⚠️ Failed to get session from database for ${userId}:`, error);
      return null;
    }
  }

  /** Create a new WhatsApp session using the connection service */
  async createSession(userId: string, deviceInfo?: any): Promise<{ sessionId: string; qrCode?: string | null }> {
    console.log(`🟢 Creating new WhatsApp session for ${userId} using database-driven connection service`);
    
    try {
      // Check if user already has an active session
      const existingSession = await this.getSessionFromDatabase(userId);
      if (existingSession && existingSession.connectionState === ConnectionState.CONNECTED) {
        console.log(`⚠️ User ${userId} already has an active session`);
        return {
          sessionId: existingSession.sessionId || `session_${userId}`,
          qrCode: existingSession.qrCode
        };
      }

      // Use the existing connection service
      const result = await this.connectionService.createConnection(userId, {
        deviceName: deviceInfo?.deviceName || 'WhatsApp API',
        platform: deviceInfo?.platform || 'Server'
      });

      console.log(`✅ Session creation initiated for ${userId}, stored in database`);
      return {
        sessionId: result.sessionId,
        qrCode: result.qrCode
      };
    } catch (error) {
      console.error(`Failed to create session for ${userId}:`, error);
      
      // Update database with error state
      await this.updateSessionInDatabase(userId, {
        connectionState: ConnectionState.FAILED,
        error: `Session creation failed: ${error}`
      });
      
      throw error;
    }
  }

  // Health checks are now handled by the connection service



  // Connection events are now handled by the connection service

  // Message and event handling is now done by the connection service

  // Message normalization is now handled by the connection service

  /** Send a text message using the connection service */
  async sendMessage(userId: string, phone: string, message: string) {
    // Check rate limit
    const rateLimitCheck = await messageRateLimiter.checkRateLimit(userId);
    if (!rateLimitCheck.allowed) {
      const resetTime = new Date(rateLimitCheck.resetTime!);
      throw new Error(`Rate limit exceeded. Try again after ${resetTime.toLocaleTimeString()}`);
    }

    try {
      // Use the connection service to send the message
      await this.connectionService.sendMessage(userId, phone, message);
      
      const remaining = await messageRateLimiter.getRemainingMessages(userId);
      console.log(`📨 Message sent to ${phone} (${remaining} messages remaining this minute)`);
      
      return { 
        success: true, 
        message: "Message sent successfully",
        rateLimitInfo: {
          remaining,
          resetTime: Date.now() + 60000
        }
      };
    } catch (error) {
      console.error(`Failed to send message to ${phone}:`, error);
      throw error;
    }
  }

  /** Send media (image, video, audio, document) using connection service */
  async sendMediaMessage(userId: string, phone: string, media: any) {
    try {
      await this.connectionService.sendMediaMessage(userId, phone, media);
      console.log(`📎 ${media.type} sent to ${phone}`);
      return { success: true, message: `${media.type} sent successfully` };
    } catch (error) {
      console.error(`Failed to send ${media.type} to ${phone}:`, error);
      throw error;
    }
  }

  /** Send interactive message (buttons or list) - TODO: Implement in connection service */
  async sendInteractiveMessage(userId: string, phone: string, interactive: any) {
    // TODO: Implement interactive messages in connection service
    throw new Error("Interactive messages not yet implemented in connection service");
  }

  /** Send location message using connection service */
  async sendLocationMessage(userId: string, phone: string, location: { latitude: number; longitude: number; name?: string; address?: string }) {
    try {
      await this.connectionService.sendLocationMessage(userId, phone, location);
      console.log(`📍 Location sent to ${phone}`);
      return { success: true, message: "Location sent successfully" };
    } catch (error) {
      console.error(`Failed to send location to ${phone}:`, error);
      throw error;
    }
  }

  /** Send contact message using connection service */
  async sendContactMessage(userId: string, phone: string, contact: { name: string; phone: string }) {
    try {
      await this.connectionService.sendContactMessage(userId, phone, contact);
      console.log(`👤 Contact sent to ${phone}`);
      return { success: true, message: "Contact sent successfully" };
    } catch (error) {
      console.error(`Failed to send contact to ${phone}:`, error);
      throw error;
    }
  }

  /** Send reaction to a message using connection service */
  async sendReaction(userId: string, phone: string, messageId: string, emoji: string) {
    try {
      await this.connectionService.sendReaction(userId, phone, messageId, emoji);
      console.log(`😀 Reaction sent to ${phone}`);
      return { success: true, message: "Reaction sent successfully" };
    } catch (error) {
      console.error(`Failed to send reaction to ${phone}:`, error);
      throw error;
    }
  }

  /** Validate phone number format */
  private validatePhoneNumber(phone: string): boolean {
    // E.164 format validation
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    return phoneRegex.test(cleanPhone);
  }

  /** Format phone number to WhatsApp JID */
  private formatPhoneToJid(phone: string): string {
    let cleanPhone = phone.replace(/[^\d]/g, '');
    
    // Add country code if missing (assuming +1 for demo, should be configurable)
    if (cleanPhone.length === 10) {
      cleanPhone = '1' + cleanPhone;
    }
    
    return `${cleanPhone}@s.whatsapp.net`;
  }

  /** Disconnect and cleanup a session using the connection service */
  async disconnectSession(userId: string) {
    try {
      await this.connectionService.disconnectConnection(userId);
      console.log(`🧹 Session disconnected for ${userId}`);
      return { success: true, message: "Session disconnected" };
    } catch (error: any) {
      throw new Error(`Failed to disconnect: ${error.message}`);
    }
  }

  /** Get single session status using the connection service */
  async getSessionStatus(userId: string): Promise<SessionStatus | null> {
    try {
      // Use the connection service to get session status
      const connectionStatus = await this.connectionService.getConnectionStatus(userId);
      
      if (!connectionStatus) {
        return null;
      }

      // Map connection service status to SessionStatus format
      const status: SessionStatus = {
        sessionId: connectionStatus.sessionId || `session_${userId}`,
        userId: connectionStatus.userId,
        status: this.mapConnectionStateToStatus(connectionStatus.connectionState),
        createdAt: connectionStatus.createdAt,
        updatedAt: connectionStatus.updatedAt,
        lastActive: connectionStatus.lastActive,
        retryCount: connectionStatus.retryCount || 0,
        nextRetryAt: connectionStatus.nextRetryAt,
        error: connectionStatus.error,
        qrCode: connectionStatus.qrCode,
        deviceInfo: {
          deviceName: connectionStatus.deviceName,
          platform: connectionStatus.platform
        }
      };

      return status;
    } catch (error) {
      console.error(`Error getting session status for ${userId}:`, error);
      return null;
    }
  }

  /** Map database ConnectionState to SessionStatus */
  private mapConnectionStateToStatus(connectionState: ConnectionState): "initializing" | "connecting" | "qr_ready" | "connected" | "failed" | "disconnected" {
    switch (connectionState) {
      case ConnectionState.INITIALIZING:
        return "initializing";
      case ConnectionState.CONNECTING:
        return "connecting";
      case ConnectionState.QR_READY:
        return "qr_ready";
      case ConnectionState.CONNECTED:
        return "connected";
      case ConnectionState.DISCONNECTED:
        return "disconnected";
      case ConnectionState.FAILED:
        return "failed";
      default:
        return "disconnected";
    }
  }

  /** Get all sessions for a user from database */
  async getAllSessions(userId: string): Promise<SessionStatus[]> {
    try {
      const dbSessions = await this.sessionRepository.find({ 
        where: { userId },
        order: { updatedAt: 'DESC' }
      });

      return dbSessions.map(session => ({
        sessionId: session.sessionId || `session_${userId}`,
        userId: session.userId,
        status: this.mapConnectionStateToStatus(session.connectionState),
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        lastActive: session.lastActive,
        retryCount: session.retryCount || 0,
        nextRetryAt: session.nextRetryAt,
        error: session.error,
        qrCode: session.qrCode,
        deviceInfo: {
          deviceName: session.deviceName,
          platform: session.platform
        }
      }));
    } catch (error) {
      console.error(`Error getting all sessions for ${userId}:`, error);
      return [];
    }
  }

  /** Sync all chats for a user - TODO: Implement in connection service */
  async syncChats(userId: string, options?: { limit?: number; before?: Date }) {
    // TODO: Implement chat sync in connection service
    throw new Error("Chat sync not yet implemented in connection service");
  }

  /** Sync all contacts for a user - TODO: Implement in connection service */
  async syncContacts(userId: string) {
    // TODO: Implement contact sync in connection service
    throw new Error("Contact sync not yet implemented in connection service");
  }

  /** Sync all groups for a user - TODO: Implement in connection service */
  async syncGroups(userId: string) {
    // TODO: Implement group sync in connection service
    throw new Error("Group sync not yet implemented in connection service");
  }

  /** Sync message history for a specific chat - TODO: Implement in connection service */
  async syncHistory(userId: string, chatId: string, options?: { limit?: number; before?: string }) {
    // TODO: Implement message history sync in connection service
    throw new Error("Message history sync not yet implemented in connection service");
  }

  /** Get profile picture URL for a contact - TODO: Implement in connection service */
  async getProfilePicture(userId: string, phoneNumber: string): Promise<string | null> {
    // TODO: Implement profile picture fetching in connection service
    throw new Error("Profile picture fetching not yet implemented in connection service");
  }

  /** Check if a phone number is registered on WhatsApp - TODO: Implement in connection service */
  async checkWhatsAppNumber(userId: string, phoneNumber: string): Promise<boolean> {
    // TODO: Implement WhatsApp number checking in connection service
    throw new Error("WhatsApp number checking not yet implemented in connection service");
  }

  /** Get business profile information - TODO: Implement in connection service */
  async getBusinessProfile(userId: string, phoneNumber: string) {
    // TODO: Implement business profile fetching in connection service
    throw new Error("Business profile fetching not yet implemented in connection service");
  }

  /** Get all sessions from database */
  async getAllSessionsFromDatabase(): Promise<WhatsAppSession[]> {
    try {
      return await this.sessionRepository.find({
        order: { lastActive: 'DESC' }
      });
    } catch (error) {
      console.error('Error getting all sessions from database:', error);
      return [];
    }
  }

  /** Get active sessions count */
  async getActiveSessionsCount(): Promise<number> {
    try {
      return await this.sessionRepository.count({
        where: { connectionState: ConnectionState.CONNECTED }
      });
    } catch (error) {
      console.error('Error getting active sessions count:', error);
      return 0;
    }
  }

  /** Clean up failed sessions older than specified hours */
  async cleanupOldFailedSessions(hoursOld: number = 24): Promise<number> {
    try {
      const cutoffDate = new Date(Date.now() - (hoursOld * 60 * 60 * 1000));
      
      const result = await this.sessionRepository.delete({
        connectionState: ConnectionState.FAILED,
        updatedAt: { $lt: cutoffDate } as any
      });

      const deletedCount = typeof result.affected === 'number' ? result.affected : 0;
      console.log(`🧹 Cleaned up ${deletedCount} old failed sessions`);
      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up old failed sessions:', error);
      return 0;
    }
  }

  /** Reset session retry count */
  async resetSessionRetryCount(userId: string): Promise<void> {
    try {
      await this.updateSessionInDatabase(userId, {
        retryCount: 0,
        nextRetryAt: undefined,
        error: undefined
      });
      console.log(`🔄 Reset retry count for user ${userId}`);
    } catch (error) {
      console.error(`Error resetting retry count for ${userId}:`, error);
      throw error;
    }
  }

  /** Force disconnect session and update database */
  async forceDisconnectSession(userId: string): Promise<void> {
    try {
      await this.connectionService.disconnectConnection(userId);
      await this.updateSessionInDatabase(userId, {
        connectionState: ConnectionState.DISCONNECTED,
        error: 'Force disconnected by admin'
      });
      console.log(`🔌 Force disconnected session for user ${userId}`);
    } catch (error) {
      console.error(`Error force disconnecting session for ${userId}:`, error);
      throw error;
    }
  }

  /** Get session statistics */
  async getSessionStatistics() {
    try {
      const [total, connected, connecting, qrReady, failed, disconnected] = await Promise.all([
        this.sessionRepository.count(),
        this.sessionRepository.count({ where: { connectionState: ConnectionState.CONNECTED } }),
        this.sessionRepository.count({ where: { connectionState: ConnectionState.CONNECTING } }),
        this.sessionRepository.count({ where: { connectionState: ConnectionState.QR_READY } }),
        this.sessionRepository.count({ where: { connectionState: ConnectionState.FAILED } }),
        this.sessionRepository.count({ where: { connectionState: ConnectionState.DISCONNECTED } })
      ]);

      return {
        total,
        connected,
        connecting,
        qrReady,
        failed,
        disconnected,
        activeInMemory: this.connectionService.hasActiveSocket ? 
          Array.from({ length: total }, (_, i) => i).filter(i => 
            this.connectionService.hasActiveSocket(`user_${i}`)
          ).length : 0
      };
    } catch (error) {
      console.error('Error getting session statistics:', error);
      return {
        total: 0,
        connected: 0,
        connecting: 0,
        qrReady: 0,
        failed: 0,
        disconnected: 0,
        activeInMemory: 0
      };
    }
  }

  /** Clean up corrupted auth state data */
  async cleanupCorruptedAuthState() {
    const { cleanupCorruptedAuthState } = await import('../utils/cleanup-auth-state.js');
    return await cleanupCorruptedAuthState();
  }

  /** Reset a specific user's auth state */
  async resetUserAuthState(userId: string) {
    const { resetUserAuthState } = await import('../utils/cleanup-auth-state.js');
    return await resetUserAuthState(userId);
  }

  // Database-driven session management - no more file operations
}
