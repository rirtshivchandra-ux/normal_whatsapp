import { SignalRService } from '../../services/SignalRService';
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import io from 'socket.io-client';

const ClientIO = io;
type ClientSocket = ReturnType<typeof io>;
import jwt from 'jsonwebtoken';

describe('SignalR Real-time Event Integration Tests', () => {
  let httpServer: HttpServer;
  let signalRService: SignalRService;
  let clientSocket: ClientSocket;
  let serverPort: number;
  let testUserId: string;
  let testToken: string;

  beforeAll(async () => {
    // Create HTTP server
    httpServer = new HttpServer();
    serverPort = 3001;
    
    // Create test user and token
    testUserId = 'test-user-123';
    testToken = jwt.sign(
      { userId: testUserId, id: testUserId },
      process.env.JWT_SECRET || 'test-secret'
    );

    // Initialize SignalR service
    signalRService = new SignalRService(httpServer);

    // Start server
    await new Promise<void>((resolve) => {
      httpServer.listen(serverPort, resolve);
    });
  });

  afterAll(async () => {
    if (clientSocket) {
      clientSocket.disconnect();
    }
    
    if (httpServer) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    }
  });

  beforeEach(async () => {
    // Create client connection
    clientSocket = ClientIO(`http://localhost:${serverPort}`, {
      auth: {
        token: testToken
      },
      transports: ['websocket']
    });

    // Wait for connection
    await new Promise<void>((resolve, reject) => {
      clientSocket.on('connect', resolve);
      clientSocket.on('connect_error', reject);
      
      setTimeout(() => reject(new Error('Connection timeout')), 5000);
    });
  });

  afterEach(() => {
    if (clientSocket && clientSocket.connected) {
      clientSocket.disconnect();
    }
  });

  describe('Connection Management', () => {
    it('should establish SignalR connection with valid token', async () => {
      expect(clientSocket.connected).toBe(true);
      expect(signalRService.isUserConnected(testUserId)).toBe(true);
      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(1);
    });

    it('should reject connection with invalid token', async () => {
      const invalidClient = ClientIO(`http://localhost:${serverPort}`, {
        auth: {
          token: 'invalid-token'
        },
        transports: ['websocket']
      });

      await expect(new Promise<void>((resolve, reject) => {
        invalidClient.on('connect', () => reject(new Error('Should not connect')));
        invalidClient.on('connect_error', (error: any) => {
          expect(error.message).toContain('Invalid authentication token');
          resolve();
        });
        
        setTimeout(() => reject(new Error('Test timeout')), 2000);
      })).resolves.toBeUndefined();

      invalidClient.disconnect();
    });

    it('should handle multiple connections from same user', async () => {
      // Create second connection
      const secondClient = ClientIO(`http://localhost:${serverPort}`, {
        auth: { token: testToken },
        transports: ['websocket']
      });

      await new Promise<void>((resolve) => {
        secondClient.on('connect', resolve);
      });

      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(2);

      secondClient.disconnect();
      
      // Wait for disconnection
      await new Promise(resolve => setTimeout(resolve, 100));
      
      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(1);
    });
  });

  describe('Real-time Event Broadcasting', () => {
    it('should emit session updates to connected user', async () => {
      const sessionUpdatePromise = new Promise<any>((resolve) => {
        clientSocket.on('session:update', resolve);
      });

      const sessionStatus = {
        userId: testUserId,
        connectionState: 'connected',
        retryCount: 0
      };

      await signalRService.emitSessionUpdate(testUserId, sessionStatus);

      const receivedUpdate = await sessionUpdatePromise;
      expect(receivedUpdate.userId).toBe(testUserId);
      expect(receivedUpdate.status.connectionState).toBe('connected');
      expect(receivedUpdate.timestamp).toBeDefined();
    });

    it('should emit new message events to connected user', async () => {
      const messagePromise = new Promise<any>((resolve) => {
        clientSocket.on('message:new', resolve);
      });

      const testMessage = {
        id: 'msg-123',
        userId: testUserId,
        messageId: 'msg-123',
        type: 'text',
        from: '+1234567890',
        content: { text: 'Hello, this is a test message' },
        timestamp: new Date(),
        status: 'received',
        isFromMe: false,
        isGroup: false
      };

      await signalRService.emitNewMessage(testUserId, testMessage);

      const receivedMessage = await messagePromise;
      expect(receivedMessage.message.id).toBe('msg-123');
      expect(receivedMessage.message.content.text).toBe('Hello, this is a test message');
      expect(receivedMessage.timestamp).toBeDefined();
    });

    it('should emit message status updates to connected user', async () => {
      const statusUpdatePromise = new Promise<any>((resolve) => {
        clientSocket.on('message:status', resolve);
      });

      await signalRService.emitMessageStatus(testUserId, 'msg-123', 'delivered', {
        deliveredAt: new Date()
      });

      const receivedUpdate = await statusUpdatePromise;
      expect(receivedUpdate.messageId).toBe('msg-123');
      expect(receivedUpdate.status).toBe('delivered');
      expect(receivedUpdate.metadata.deliveredAt).toBeDefined();
    });

    it('should emit campaign progress updates to connected user', async () => {
      const campaignProgressPromise = new Promise<any>((resolve) => {
        clientSocket.on('campaign:progress', resolve);
      });

      const campaignProgress = {
        campaignId: 'campaign-123',
        total: 100,
        sent: 50,
        delivered: 30,
        read: 20,
        failed: 5,
        progress: 50,
        currentBatch: 2,
        totalBatches: 4
      };

      await signalRService.emitCampaignProgress(testUserId, 'campaign-123', campaignProgress);

      const receivedProgress = await campaignProgressPromise;
      expect(receivedProgress.campaignId).toBe('campaign-123');
      expect(receivedProgress.progress.total).toBe(100);
      expect(receivedProgress.progress.progress).toBe(50);
    });

    it('should emit sync progress updates to connected user', async () => {
      const syncProgressPromise = new Promise<any>((resolve) => {
        clientSocket.on('sync:progress', resolve);
      });

      const syncProgress = {
        syncType: 'contacts',
        total: 200,
        processed: 100,
        progress: 50,
        currentItem: 'John Doe'
      };

      await signalRService.emitSyncProgress(testUserId, 'contacts', syncProgress);

      const receivedProgress = await syncProgressPromise;
      expect(receivedProgress.syncType).toBe('contacts');
      expect(receivedProgress.progress.total).toBe(200);
      expect(receivedProgress.progress.progress).toBe(50);
    });

    it('should emit contact updates to connected user', async () => {
      const contactUpdatePromise = new Promise<any>((resolve) => {
        clientSocket.on('contact:update', resolve);
      });

      const testContact = {
        id: 'contact-123',
        userId: testUserId,
        phoneNumber: '+1234567890',
        name: 'John Doe',
        isBlocked: false
      };

      await signalRService.emitContactUpdate(testUserId, testContact);

      const receivedUpdate = await contactUpdatePromise;
      expect(receivedUpdate.contact.phoneNumber).toBe('+1234567890');
      expect(receivedUpdate.contact.name).toBe('John Doe');
    });

    it('should emit group updates to connected user', async () => {
      const groupUpdatePromise = new Promise<any>((resolve) => {
        clientSocket.on('group:update', resolve);
      });

      const testGroup = {
        id: 'group-123',
        userId: testUserId,
        groupId: '123456789@g.us',
        subject: 'Test Group',
        participants: []
      };

      await signalRService.emitGroupUpdate(testUserId, testGroup);

      const receivedUpdate = await groupUpdatePromise;
      expect(receivedUpdate.group.groupId).toBe('123456789@g.us');
      expect(receivedUpdate.group.subject).toBe('Test Group');
    });
  });

  describe('Room Management', () => {
    it('should handle campaign room joining and leaving', async () => {
      const campaignId = 'campaign-123';

      // Join campaign room
      clientSocket.emit('join-campaign', campaignId);
      
      // Wait for join to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      // Emit campaign progress (should be received)
      const campaignProgressPromise = new Promise<any>((resolve) => {
        clientSocket.on('campaign:progress', resolve);
      });

      await signalRService.emitCampaignProgress(testUserId, campaignId, {
        campaignId,
        total: 10,
        sent: 5,
        delivered: 3,
        read: 2,
        failed: 0,
        progress: 50,
        currentBatch: 1,
        totalBatches: 2
      });

      const receivedProgress = await campaignProgressPromise;
      expect(receivedProgress.campaignId).toBe(campaignId);

      // Leave campaign room
      clientSocket.emit('leave-campaign', campaignId);
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    it('should handle sync room joining and leaving', async () => {
      const syncType = 'contacts';

      // Join sync room
      clientSocket.emit('join-sync', syncType);
      
      // Wait for join to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      // Emit sync progress (should be received)
      const syncProgressPromise = new Promise<any>((resolve) => {
        clientSocket.on('sync:progress', resolve);
      });

      await signalRService.emitSyncProgress(testUserId, syncType, {
        syncType,
        total: 50,
        processed: 25,
        progress: 50
      });

      const receivedProgress = await syncProgressPromise;
      expect(receivedProgress.syncType).toBe(syncType);

      // Leave sync room
      clientSocket.emit('leave-sync', syncType);
      await new Promise(resolve => setTimeout(resolve, 100));
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle ping/pong for connection health', async () => {
      const pongPromise = new Promise<any>((resolve) => {
        clientSocket.on('pong', resolve);
      });

      clientSocket.emit('ping');

      const pongResponse = await pongPromise;
      expect(pongResponse.timestamp).toBeDefined();
    });

    it('should emit error notifications to user', async () => {
      const errorPromise = new Promise<any>((resolve) => {
        clientSocket.on('error', resolve);
      });

      const testError = {
        type: 'WHATSAPP_ERROR',
        message: 'Session connection failed',
        details: { code: 'CONNECTION_LOST' }
      };

      await signalRService.emitError(testUserId, testError);

      const receivedError = await errorPromise;
      expect(receivedError.error.type).toBe('WHATSAPP_ERROR');
      expect(receivedError.error.message).toBe('Session connection failed');
    });

    it('should emit notifications to user', async () => {
      const notificationPromise = new Promise<any>((resolve) => {
        clientSocket.on('notification', resolve);
      });

      const testNotification = {
        type: 'CAMPAIGN_COMPLETED',
        title: 'Campaign Finished',
        message: 'Your campaign has been completed successfully',
        data: { campaignId: 'campaign-123' }
      };

      await signalRService.emitNotification(testUserId, testNotification);

      const receivedNotification = await notificationPromise;
      expect(receivedNotification.notification.type).toBe('CAMPAIGN_COMPLETED');
      expect(receivedNotification.notification.title).toBe('Campaign Finished');
    });

    it('should handle disconnection gracefully', async () => {
      expect(signalRService.isUserConnected(testUserId)).toBe(true);

      clientSocket.disconnect();
      
      // Wait for disconnection to be processed
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(signalRService.isUserConnected(testUserId)).toBe(false);
      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(0);
    });

    it('should broadcast system messages to all connected users', async () => {
      const systemMessagePromise = new Promise<any>((resolve) => {
        clientSocket.on('system:message', resolve);
      });

      await signalRService.broadcastSystemMessage('System maintenance in 5 minutes', 'warning');

      const receivedMessage = await systemMessagePromise;
      expect(receivedMessage.type).toBe('warning');
      expect(receivedMessage.message).toBe('System maintenance in 5 minutes');
    });

    it('should handle manual user disconnection', async () => {
      expect(signalRService.isUserConnected(testUserId)).toBe(true);

      await signalRService.disconnectUser(testUserId, 'Manual disconnect for testing');

      // Wait for disconnection to be processed
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(signalRService.isUserConnected(testUserId)).toBe(false);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle multiple rapid events efficiently', async () => {
      const receivedEvents: any[] = [];
      
      clientSocket.on('message:new', (data: any) => receivedEvents.push(data));

      // Send multiple messages rapidly
      const promises = [];
      for (let i = 0; i < 10; i++) {
        const message = {
          id: `msg-${i}`,
          userId: testUserId,
          messageId: `msg-${i}`,
          type: 'text',
          from: `+123456789${i}`,
          content: { text: `Test message ${i}` },
          timestamp: new Date(),
          status: 'received',
          isFromMe: false,
          isGroup: false
        };

        promises.push(signalRService.emitNewMessage(testUserId, message));
      }

      await Promise.all(promises);

      // Wait for all events to be received
      await new Promise(resolve => setTimeout(resolve, 500));

      expect(receivedEvents).toHaveLength(10);
      expect(receivedEvents[0].message.content.text).toBe('Test message 0');
      expect(receivedEvents[9].message.content.text).toBe('Test message 9');
    });

    it('should maintain connection statistics accurately', async () => {
      const initialCount = signalRService.getConnectedUsersCount();
      expect(initialCount).toBeGreaterThanOrEqual(1);

      // Create additional connections
      const additionalClients: ClientSocket[] = [];
      
      for (let i = 0; i < 3; i++) {
        const client = ClientIO(`http://localhost:${serverPort}`, {
          auth: { token: testToken },
          transports: ['websocket']
        });

        await new Promise<void>((resolve) => {
          client.on('connect', resolve);
        });

        additionalClients.push(client);
      }

      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(4); // Original + 3 new

      // Disconnect additional clients
      for (const client of additionalClients) {
        client.disconnect();
      }

      // Wait for disconnections to be processed
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(signalRService.getUserConnectionsCount(testUserId)).toBe(1); // Back to original
    });
  });
});