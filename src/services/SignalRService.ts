import { Server } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { 
  NormalizedMessage, 
  SignalRSessionStatus, 
  CampaignProgress, 
  SyncProgress 
} from '../interfaces/signalr.interface';

export class SignalRService {
  private io: Server;
  private connectedUsers: Map<string, Set<string>> = new Map(); // userId -> Set of socketIds

  constructor(httpServer: HttpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || "*",
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ['websocket', 'polling']
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  private setupMiddleware(): void {
    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
        socket.data.userId = decoded.userId || decoded.id;
        socket.data.user = decoded;
        
        console.log(`🔌 User ${socket.data.userId} authenticated for SignalR`);
        next();
      } catch (error) {
        console.error('SignalR authentication error:', error);
        next(new Error('Invalid authentication token'));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket) => {
      const userId = socket.data.userId;
      
      console.log(`✅ SignalR connection established for user ${userId}`);

      // Add user to connected users map
      if (!this.connectedUsers.has(userId)) {
        this.connectedUsers.set(userId, new Set());
      }
      this.connectedUsers.get(userId)!.add(socket.id);

      // Join user-specific room
      socket.join(`user:${userId}`);

      // Handle user-specific events
      socket.on('join-campaign', (campaignId: string) => {
        socket.join(`campaign:${campaignId}`);
        console.log(`📢 User ${userId} joined campaign room: ${campaignId}`);
      });

      socket.on('leave-campaign', (campaignId: string) => {
        socket.leave(`campaign:${campaignId}`);
        console.log(`📢 User ${userId} left campaign room: ${campaignId}`);
      });

      socket.on('join-sync', (syncType: string) => {
        socket.join(`sync:${userId}:${syncType}`);
        console.log(`🔄 User ${userId} joined sync room: ${syncType}`);
      });

      socket.on('leave-sync', (syncType: string) => {
        socket.leave(`sync:${userId}:${syncType}`);
        console.log(`🔄 User ${userId} left sync room: ${syncType}`);
      });

      // Handle ping/pong for connection health
      socket.on('ping', () => {
        socket.emit('pong', { timestamp: new Date().toISOString() });
      });

      // Handle disconnection
      socket.on('disconnect', (reason) => {
        console.log(`❌ SignalR disconnection for user ${userId}: ${reason}`);
        
        // Remove from connected users
        const userSockets = this.connectedUsers.get(userId);
        if (userSockets) {
          userSockets.delete(socket.id);
          if (userSockets.size === 0) {
            this.connectedUsers.delete(userId);
          }
        }
      });

      // Send welcome message
      socket.emit('connected', {
        message: 'Connected to WhatsApp Campaign Platform',
        userId,
        timestamp: new Date().toISOString()
      });
    });

    // Handle connection errors
    this.io.on('connect_error', (error) => {
      console.error('SignalR connection error:', error);
    });
  }

  /** Emit session status update to user */
  async emitSessionUpdate(userId: string, status: SignalRSessionStatus): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('session:update', {
        userId,
        status,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Session update emitted to user ${userId}: ${status.connectionState}`);
    } catch (error) {
      console.error(`Failed to emit session update for user ${userId}:`, error);
    }
  }

  /** Emit new message to user */
  async emitNewMessage(userId: string, message: NormalizedMessage): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('message:new', {
        message,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 New message emitted to user ${userId}: ${message.type} from ${message.from}`);
    } catch (error) {
      console.error(`Failed to emit new message for user ${userId}:`, error);
    }
  }

  /** Emit message status update to user */
  async emitMessageStatus(userId: string, messageId: string, status: string, metadata?: any): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('message:status', {
        messageId,
        status,
        metadata,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Message status emitted to user ${userId}: ${messageId} -> ${status}`);
    } catch (error) {
      console.error(`Failed to emit message status for user ${userId}:`, error);
    }
  }

  /** Emit contact update to user */
  async emitContactUpdate(userId: string, contact: any): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('contact:update', {
        contact,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Contact update emitted to user ${userId}: ${contact.phoneNumber}`);
    } catch (error) {
      console.error(`Failed to emit contact update for user ${userId}:`, error);
    }
  }

  /** Emit group update to user */
  async emitGroupUpdate(userId: string, group: any): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('group:update', {
        group,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Group update emitted to user ${userId}: ${group.groupId}`);
    } catch (error) {
      console.error(`Failed to emit group update for user ${userId}:`, error);
    }
  }

  /** Emit campaign progress update */
  async emitCampaignProgress(userId: string, campaignId: string, progress: CampaignProgress): Promise<void> {
    try {
      // Emit to user room
      this.io.to(`user:${userId}`).emit('campaign:progress', {
        campaignId,
        progress,
        timestamp: new Date().toISOString()
      });

      // Also emit to campaign-specific room if anyone is listening
      this.io.to(`campaign:${campaignId}`).emit('campaign:progress', {
        campaignId,
        progress,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Campaign progress emitted: ${campaignId} -> ${progress.progress}%`);
    } catch (error) {
      console.error(`Failed to emit campaign progress for campaign ${campaignId}:`, error);
    }
  }

  /** Emit sync progress update */
  async emitSyncProgress(userId: string, syncType: string, progress: SyncProgress): Promise<void> {
    try {
      // Emit to user room
      this.io.to(`user:${userId}`).emit('sync:progress', {
        syncType,
        progress,
        timestamp: new Date().toISOString()
      });

      // Also emit to sync-specific room
      this.io.to(`sync:${userId}:${syncType}`).emit('sync:progress', {
        syncType,
        progress,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Sync progress emitted: ${syncType} -> ${progress.progress}%`);
    } catch (error) {
      console.error(`Failed to emit sync progress for ${syncType}:`, error);
    }
  }

  /** Emit presence update (online/offline status) */
  async emitPresenceUpdate(userId: string, phoneNumber: string, presence: any): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('presence:update', {
        phoneNumber,
        presence,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Presence update emitted to user ${userId}: ${phoneNumber}`);
    } catch (error) {
      console.error(`Failed to emit presence update for user ${userId}:`, error);
    }
  }

  /** Emit typing indicator */
  async emitTyping(userId: string, phoneNumber: string, isTyping: boolean): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('typing', {
        phoneNumber,
        isTyping,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error(`Failed to emit typing indicator for user ${userId}:`, error);
    }
  }

  /** Emit error notification */
  async emitError(userId: string, error: { type: string; message: string; details?: any }): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('error', {
        error,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Error emitted to user ${userId}: ${error.type}`);
    } catch (error: any) {
      console.error(`Failed to emit error for user ${userId}:`, error);
    }
  }

  /** Emit notification */
  async emitNotification(userId: string, notification: { type: string; title: string; message: string; data?: any }): Promise<void> {
    try {
      this.io.to(`user:${userId}`).emit('notification', {
        notification,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 Notification emitted to user ${userId}: ${notification.type}`);
    } catch (error) {
      console.error(`Failed to emit notification for user ${userId}:`, error);
    }
  }

  /** Get connected users count */
  getConnectedUsersCount(): number {
    return this.connectedUsers.size;
  }

  /** Get connected sockets count for a user */
  getUserConnectionsCount(userId: string): number {
    return this.connectedUsers.get(userId)?.size || 0;
  }

  /** Check if user is connected */
  isUserConnected(userId: string): boolean {
    return this.connectedUsers.has(userId) && this.connectedUsers.get(userId)!.size > 0;
  }

  /** Get all connected users */
  getConnectedUsers(): string[] {
    return Array.from(this.connectedUsers.keys());
  }

  /** Broadcast system message to all connected users */
  async broadcastSystemMessage(message: string, type: string = 'info'): Promise<void> {
    try {
      this.io.emit('system:message', {
        type,
        message,
        timestamp: new Date().toISOString()
      });
      
      console.log(`📡 System message broadcasted: ${message}`);
    } catch (error) {
      console.error('Failed to broadcast system message:', error);
    }
  }

  /** Disconnect all sockets for a user */
  async disconnectUser(userId: string, reason?: string): Promise<void> {
    try {
      const userSockets = this.connectedUsers.get(userId);
      if (userSockets) {
        for (const socketId of userSockets) {
          const socket = this.io.sockets.sockets.get(socketId);
          if (socket) {
            socket.disconnect(true);
          }
        }
        this.connectedUsers.delete(userId);
      }
      
      console.log(`📡 User ${userId} disconnected: ${reason || 'Manual disconnect'}`);
    } catch (error) {
      console.error(`Failed to disconnect user ${userId}:`, error);
    }
  }

  /** Get SignalR server instance */
  getServer(): Server {
    return this.io;
  }
}