import { Boom } from "@hapi/boom";
import qrcode from "qrcode-terminal";
import pino from "pino";
import { usePostgresAuthState } from "../utils/usePostgresAuthState";
import { AppDataSource } from "../config/data-source";
import { WhatsAppSession, ConnectionState as SessionState } from "../models/WhatsAppSession";

// ✅ Static type import for Baileys (TypeScript compile-time only)
import type { WASocket } from "@whiskeysockets/baileys";
import type * as baileysTypes from "@whiskeysockets/baileys";

/**
 * WhatsApp Connection Service Class (Singleton)
 */
export class WhatsAppConnectionService {
  private static instance: WhatsAppConnectionService;
  private static hasRestoredSessions: boolean = false;
  private static isRestoring: boolean = false;
  
  private activeSockets: Map<string, WASocket> = new Map();
  private sessionRepository = AppDataSource.getRepository(WhatsAppSession);

  constructor() {
    // Return existing instance if already created
    if (WhatsAppConnectionService.instance) {
      return WhatsAppConnectionService.instance;
    }
    WhatsAppConnectionService.instance = this;
  }

  /**
   * Get singleton instance
   */
  static getInstance(): WhatsAppConnectionService {
    if (!WhatsAppConnectionService.instance) {
      WhatsAppConnectionService.instance = new WhatsAppConnectionService();
    }
    return WhatsAppConnectionService.instance;
  }

  /**
   * Create a new WhatsApp connection
   */
  async createConnection(userId: string, deviceInfo?: { deviceName?: string; platform?: string }) {
    // Initialize or update session in database
    await this.initializeSessionInDatabase(userId, deviceInfo);
    
    const socket = await connectionLogic(userId);
    this.activeSockets.set(userId, socket);
    
    return {
      sessionId: `session_${userId}`,
      qrCode: null // QR code will be emitted via events
    };
  }

  /**
   * Initialize session in database
   */
  private async initializeSessionInDatabase(userId: string, deviceInfo?: { deviceName?: string; platform?: string }) {
    try {
      const existingSession = await this.sessionRepository.findOne({ where: { userId } });
      
      if (existingSession) {
        // Update existing session
        await this.sessionRepository.update({ userId }, {
          connectionState: SessionState.INITIALIZING,
          deviceName: deviceInfo?.deviceName || existingSession.deviceName,
          platform: deviceInfo?.platform || existingSession.platform,
          sessionId: `session_${userId}`,
          lastActive: new Date(),
          error: undefined,
          qrCode: undefined
        });
      } else {
        // Create new session
        const newSession = this.sessionRepository.create({
          userId,
          connectionState: SessionState.INITIALIZING,
          deviceName: deviceInfo?.deviceName || 'WhatsApp API',
          platform: deviceInfo?.platform || 'Server',
          sessionId: `session_${userId}`,
          retryCount: 0,
          lastActive: new Date()
        });
        await this.sessionRepository.save(newSession);
      }
    } catch (error) {
      console.error(`Failed to initialize session in database for ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get or restore active socket for user
   */
  private async getOrRestoreSocket(userId: string): Promise<WASocket> {
    let socket = this.activeSockets.get(userId);
    
    // If no active socket but session exists in database, try to restore connection
    if (!socket) {
      const dbSession = await this.sessionRepository.findOne({ where: { userId } });
      
      if (dbSession && dbSession.connectionState === SessionState.CONNECTED) {
        console.log(`🔄 No active socket found for ${userId}, attempting to restore connection...`);
        try {
          // Try to restore the connection
          socket = await connectionLogic(userId);
           this.activeSockets.set(userId, socket);
          await waitForConnectionOpen(socket);
          console.log(`✅ Connection restored for ${userId}`);
        } catch (error) {
          console.error(`❌ Failed to restore connection for ${userId}:`, error);
          
          // Update database to reflect connection failure
          await this.sessionRepository.update({ userId }, {
            connectionState: SessionState.FAILED,
            error: `Connection restore failed: ${error}`,
            lastActive: new Date()
          });
          
          throw new Error(`Failed to restore WhatsApp connection for user ${userId}. Please reconnect.`);
        }
      } else {
        throw new Error(`No active WhatsApp connection found for user ${userId}. Please connect first.`);
      }
    }
    console.log(socket?.ws?.isClosed);
    console.log(socket?.ws?.connect);
    return socket;
  }

  /**
   * Send a text message
   */
  async sendMessage(userId: string, phone: string, message: string) {
    const socket = await this.getOrRestoreSocket(userId);
    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    await socket.sendMessage(jid, { text: message });
  }

  /**
   * Send media message
   */
  async sendMediaMessage(userId: string, phone: string, media: any) {
    const socket = await this.getOrRestoreSocket(userId);
    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    const msg: any = {};

    switch (media.type) {
      case "image":
        msg.image = media.buffer ? { buffer: media.buffer } : { url: media.url };
        if (media.caption) msg.caption = media.caption;
        break;
      case "video":
        msg.video = media.buffer ? { buffer: media.buffer } : { url: media.url };
        if (media.caption) msg.caption = media.caption;
        break;
      case "audio":
        msg.audio = media.buffer ? { buffer: media.buffer } : { url: media.url };
        msg.ptt = media.ptt || false;
        break;
      case "document":
        msg.document = media.buffer ? { buffer: media.buffer } : { url: media.url };
        if (media.filename) msg.fileName = media.filename;
        if (media.caption) msg.caption = media.caption;
        break;
      default:
        throw new Error(`Unsupported media type: ${media.type}`);
    }

    await socket.sendMessage(jid, msg);
  }

  /**
   * Send location message
   */
  async sendLocationMessage(userId: string, phone: string, location: { latitude: number; longitude: number; name?: string; address?: string }) {
    const socket = await this.getOrRestoreSocket(userId);
    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    console.log(socket?.ws?.isClosed);
    
    const msg = {
      location: {
        degreesLatitude: location.latitude,
        degreesLongitude: location.longitude,
        name: location.name,
        address: location.address
      }
    };

    await socket.sendMessage(jid, msg);
  }

  /**
   * Send contact message
   */
  async sendContactMessage(userId: string, phone: string, contact: { name: string; phone: string }) {
    const socket = await this.getOrRestoreSocket(userId);
    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    
    const vcard = `BEGIN:VCARD
        VERSION:3.0
        FN:${contact.name}
        TEL;type=CELL;type=VOICE;waid=${contact.phone}:${contact.phone}
        END:VCARD`;

    const msg = {
      contacts: {
        displayName: contact.name,
        contacts: [{ vcard }]
      }
    };

    await socket.sendMessage(jid, msg);
  }

  /**
   * Send reaction to a message
   */
  async sendReaction(userId: string, phone: string, messageId: string, emoji: string) {
    const socket = await this.getOrRestoreSocket(userId);
    const jid = phone.includes("@s.whatsapp.net") ? phone : `${phone}@s.whatsapp.net`;
    
    const msg = {
      react: {
        text: emoji,
        key: { id: messageId, remoteJid: jid }
      }
    };

    await socket.sendMessage(jid, msg);
  }

  /**
   * Get connection status from database
   */
  async getConnectionStatus(userId: string) {
    const dbSession = await this.sessionRepository.findOne({ where: { userId } });
    return dbSession;
  }

  /**
   * Get all active sessions from database
   */
  async getAllActiveSessions() {
    return await this.sessionRepository.find({
      where: [
        { connectionState: SessionState.CONNECTED },
        { connectionState: SessionState.CONNECTING },
        { connectionState: SessionState.QR_READY }
      ],
      order: { lastActive: 'DESC' }
    });
  }

  /**
   * Check if user has active socket connection
   */
  hasActiveSocket(userId: string): boolean {
    return this.activeSockets.has(userId);
  }

  /**
   * Get active socket for user
   */
  getActiveSocket(userId: string): WASocket | undefined {
    return this.activeSockets.get(userId);
  }

  /**
   * Clean up inactive sessions from memory
   */
  async cleanupInactiveSessions() {
    const activeSessions = await this.getAllActiveSessions();
    const activeUserIds = new Set(activeSessions.map(s => s.userId));
    
    // Remove sockets for users that are no longer active in database
    for (const [userId, socket] of this.activeSockets.entries()) {
      if (!activeUserIds.has(userId)) {
        console.log(`🧹 Cleaning up inactive socket for user ${userId}`);
        try {
          socket.ws?.close();
        } catch (error) {
          console.warn(`Warning during socket cleanup for ${userId}:`, error);
        }
        this.activeSockets.delete(userId);
      }
    }
  }

  /**
   * Restore all connected sessions from database on startup
   */
  async restoreAllConnectedSessions() {
    // Prevent multiple restoration attempts
    if (WhatsAppConnectionService.hasRestoredSessions) {
      console.log('ℹ️ Sessions already restored, skipping...');
      return;
    }

    if (WhatsAppConnectionService.isRestoring) {
      console.log('ℹ️ Session restoration already in progress, skipping...');
      return;
    }

    WhatsAppConnectionService.isRestoring = true;

    try {
      const connectedSessions = await this.sessionRepository.find({
        where: { connectionState: SessionState.CONNECTED }
      });

      console.log(`🔄 Found ${connectedSessions.length} connected sessions in database, attempting to restore...`);

      for (const session of connectedSessions) {
        try {
          // Check if socket already exists in memory
          if (!this.activeSockets.has(session.userId)) {
            console.log(`🔄 Restoring connection for user ${session.userId}...`);
            const socket = await connectionLogic(session.userId);
            this.activeSockets.set(session.userId, socket);
            console.log(`✅ Connection restored for user ${session.userId}`);
          }
        } catch (error) {
          console.error(`❌ Failed to restore connection for user ${session.userId}:`, error);
          
          // Update database to reflect connection failure
          await this.sessionRepository.update({ userId: session.userId }, {
            connectionState: SessionState.FAILED,
            error: `Startup restore failed: ${error}`,
            lastActive: new Date()
          });
        }
      }

      console.log(`✅ Session restoration complete. Active sockets: ${this.activeSockets.size}`);
      WhatsAppConnectionService.hasRestoredSessions = true;
      WhatsAppConnectionService.isRestoring = false;
    } catch (error) {
      console.error('❌ Failed to restore connected sessions:', error);
      WhatsAppConnectionService.isRestoring = false;
    }
  }

  /**
   * Check if user needs to reconnect (has database session but no active socket)
   */
  async checkConnectionStatus(userId: string): Promise<{
    hasDbSession: boolean;
    hasActiveSocket: boolean;
    dbConnectionState?: SessionState;
    needsReconnect: boolean;
  }> {
    const dbSession = await this.sessionRepository.findOne({ where: { userId } });
    const hasActiveSocket = this.activeSockets.has(userId);
    
    return {
      hasDbSession: !!dbSession,
      hasActiveSocket,
      dbConnectionState: dbSession?.connectionState,
      needsReconnect: !!dbSession && 
                     dbSession.connectionState === SessionState.CONNECTED && 
                     !hasActiveSocket
    };
  }

  /**
   * Disconnect connection
   */
  async disconnectConnection(userId: string) {
    const socket = this.activeSockets.get(userId);
    if (socket) {
      try {
        await socket.logout();
        this.activeSockets.delete(userId);
        
        // Update database to reflect disconnection
        await this.sessionRepository.update({ userId }, {
          connectionState: SessionState.DISCONNECTED,
          lastActive: new Date(),
          error: 'Manually disconnected'
        });
        
        console.log(`✅ Successfully disconnected and updated database for user ${userId}`);
      } catch (error) {
        console.error(`Error during disconnection for user ${userId}:`, error);
        
        // Still update database even if logout failed
        await this.sessionRepository.update({ userId }, {
          connectionState: SessionState.FAILED,
          lastActive: new Date(),
          error: `Disconnection error: ${error}`
        });
        
        throw error;
      }
    } else {
      // No active socket, just update database
      await this.sessionRepository.update({ userId }, {
        connectionState: SessionState.DISCONNECTED,
        lastActive: new Date(),
        error: 'No active connection found'
      });
    }
  }
}

/**
 * ✅ Establish a WhatsApp Web connection using PostgreSQL Auth State
 */
export async function connectionLogic(userId: string): Promise<baileysTypes.WASocket> {
    const baileys: any = await import("@whiskeysockets/baileys");
    const {
        default: makeWASocket,
        DisconnectReason,
        ConnectionState,
        fetchLatestBaileysVersion,
        Browsers,
    } = baileys;

    try {
        const sessionRepo = AppDataSource.getRepository(WhatsAppSession);

        // Ensure DB initialized
        if (!AppDataSource.isInitialized) {
            await AppDataSource.initialize();
            console.log("✅ PostgreSQL connected successfully.");
        }

        // 🔹 Get Baileys version and Postgres-based auth state
        const { version } = await fetchLatestBaileysVersion();
        const { state, saveCreds } = await usePostgresAuthState(userId);

        console.log(`🟢 Starting WhatsApp session for user: ${userId}`);
        console.log(`📦 Using WhatsApp Web v${version.join(".")}`);

        // 🔹 Initialize Baileys socket
        const sock: WASocket = makeWASocket({
            version,
            auth: state,
            logger: pino({ level: "silent" }),
            printQRInTerminal: false,
            browser: Browsers.appropriate("Desktop"),
            syncFullHistory: true,
        });

        // 🔹 Save credentials whenever they change
        sock.ev.on("creds.update", saveCreds);

        /**
         * 🔄 Handle connection state updates
         */
        sock.ev.on("connection.update", async (update: Partial<typeof ConnectionState>) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log("\n📲 Scan this QR code in WhatsApp → Linked Devices:");
                qrcode.generate(qr, { small: true });

                // Update database with QR code and state
                await sessionRepo.update({ userId }, {
                    connectionState: SessionState.QR_READY,
                    qrCode: qr,
                    lastActive: new Date(),
                    error: undefined
                });

                console.log(`📱 QR code generated and saved to database for user ${userId}`);
            }

            if (connection === "open") {
                console.log(`✅ Connected to WhatsApp for user ${userId}`);

                // Update database with connected state
                await sessionRepo.update({ userId }, {
                    connectionState: SessionState.CONNECTED,
                    qrCode: undefined, // Clear QR code once connected
                    lastConnected: new Date(),
                    lastActive: new Date(),
                    retryCount: 0, // Reset retry count on successful connection
                    error: undefined
                });

                console.log(`💾 Connection status saved to database for user ${userId}`);
            }

            if (connection === "close") {
                const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
                const errorMessage = (lastDisconnect?.error as Boom)?.message || "Connection closed";
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

                console.log(`❌ Disconnected for user ${userId}: ${errorMessage} (Code: ${statusCode})`);

                // Get current session to check retry count
                const currentSession = await sessionRepo.findOne({ where: { userId } });
                const currentRetryCount = currentSession?.retryCount || 0;
                const maxRetries = 5;

                if (shouldReconnect && currentRetryCount < maxRetries) {
                    const newRetryCount = currentRetryCount + 1;
                    const delay = Math.min(1000 * Math.pow(2, newRetryCount), 30000); // Exponential backoff, max 30s
                    
                    // Update database with retry information
                    await sessionRepo.update({ userId }, {
                        connectionState: SessionState.CONNECTING,
                        error: errorMessage,
                        retryCount: newRetryCount,
                        nextRetryAt: new Date(Date.now() + delay),
                        lastActive: new Date()
                    });

                    console.log(`🔄 Scheduling reconnection attempt ${newRetryCount}/${maxRetries} for user ${userId} in ${delay}ms`);
                    setTimeout(() => connectionLogic(userId), delay);
                } else {
                    // Update database with failed state
                    await sessionRepo.update({ userId }, {
                        connectionState: SessionState.FAILED,
                        error: shouldReconnect 
                            ? `Max reconnection attempts reached: ${errorMessage}`
                            : `Session logged out: ${errorMessage}`,
                        retryCount: currentRetryCount,
                        lastActive: new Date()
                    });

                    if (shouldReconnect) {
                        console.log(`❌ Max reconnection attempts reached for user ${userId}`);
                    } else {
                        console.log(`🛑 Session logged out for user ${userId} — manual re-login required`);
                    }
                }
            }
        });

        /**
         * 📨 Handle new incoming messages
         */
        sock.ev.on("messages.upsert", async (messageInfo: any) => {
            const msg = messageInfo.messages?.[0];
            if (!msg?.key?.remoteJid || msg.key.fromMe) return;

            const sender = msg.key.remoteJid;
            const content =
                msg.message?.conversation ||
                msg.message?.extendedTextMessage?.text ||
                "[Non-text message]";

            console.log(`💬 Message from ${sender}:`, content);

            // TODO: Save incoming messages to PostgreSQL
            // You can later implement a Messages table and persist all messages here.
        });

        return sock;
    } catch (error: any) {
        console.error("❌ Connection setup failed:", error.message);
        throw error;
    }
}

async function waitForConnectionOpen(socket: baileysTypes.WASocket, timeoutMs = 10000): Promise<void> {
    const ws = (socket as any)?.ws;
    if (ws?.readyState === 1) return; // already open

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timeout waiting for socket to connect")), timeoutMs);

        socket.ev.on("connection.update", (update: any) => {
            if (update.connection === "open") {
                clearTimeout(timeout);
                resolve();
            } else if (update.connection === "close") {
                clearTimeout(timeout);
                reject(new Error("Socket closed before it opened"));
            }
        });
    });
}
