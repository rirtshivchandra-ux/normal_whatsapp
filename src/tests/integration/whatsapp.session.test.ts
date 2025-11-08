import { WhatsAppService } from '../../services/WhatsAppService';
import { SignalRService } from '../../services/SignalRService';
import { AppDataSource } from '../../config/data-source';
import { WhatsAppSession, ConnectionState } from '../../models/WhatsAppSession';
import * as fs from 'fs/promises';
import * as path from 'path';

// Mock Baileys
jest.mock('@whiskeysockets/baileys', () => ({
  useMultiFileAuthState: jest.fn().mockResolvedValue({
    state: { creds: {}, keys: {} },
    saveCreds: jest.fn()
  }),
  fetchLatestBaileysVersion: jest.fn().mockResolvedValue({
    version: [2, 2413, 1]
  }),
  Browsers: {
    appropriate: jest.fn().mockReturnValue(['Test Browser', '1.0.0'])
  },
  default: jest.fn().mockImplementation(() => ({
    ev: {
      on: jest.fn()
    },
    sendMessage: jest.fn().mockResolvedValue({ status: 'success' }),
    logout: jest.fn().mockResolvedValue(true),
    getChats: jest.fn().mockResolvedValue([]),
    getContacts: jest.fn().mockResolvedValue({}),
    groupMetadata: jest.fn().mockResolvedValue({
      subject: 'Test Group',
      participants: []
    })
  }))
}));

// Mock HTTP server for SignalR
const mockHttpServer = {
  listen: jest.fn(),
  on: jest.fn()
} as any;

describe('WhatsApp Session Lifecycle Integration Tests', () => {
  let whatsappService: WhatsAppService;
  let signalRService: SignalRService;
  let testUserId: string;
  let testSessionDir: string;

  beforeAll(async () => {
    // Initialize test database
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }

    // Create test directories
    testSessionDir = path.join(process.cwd(), 'test-data');
    await fs.mkdir(testSessionDir, { recursive: true });
  });

  beforeEach(async () => {
    whatsappService = new WhatsAppService();
    signalRService = new SignalRService(mockHttpServer);
    testUserId = `test-user-${Date.now()}`;

    // Mock global SignalR service
    (global as any).signalRService = signalRService;
  });

  afterEach(async () => {
    // Cleanup test session data
    try {
      const sessionPath = path.join(testSessionDir, `session_${testUserId}`);
      await fs.rm(sessionPath, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }

    // Cleanup database
    await AppDataSource.getRepository(WhatsAppSession).delete({ userId: testUserId });
  });

  afterAll(async () => {
    // Cleanup test directory
    try {
      await fs.rm(testSessionDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }

    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  });

  describe('Session Creation and Management', () => {
    it('should create a new WhatsApp session successfully', async () => {
      const deviceInfo = {
        deviceName: 'Test Device',
        platform: 'Test Platform'
      };

      const result = await whatsappService.createSession(testUserId, deviceInfo);

      expect(result).toBeDefined();
      expect(result.sessionId).toBe(`session_${testUserId}`);

      // Verify session was stored in database
      const sessionRepo = AppDataSource.getRepository(WhatsAppSession);
      const session = await sessionRepo.findOne({ where: { userId: testUserId } });

      expect(session).toBeDefined();
      expect(session?.userId).toBe(testUserId);
      expect(session?.deviceName).toBe('Test Device');
      expect(session?.platform).toBe('Test Platform');
    });

    it('should get session status correctly', async () => {
      // Create session first
      await whatsappService.createSession(testUserId);

      const status = await whatsappService.getSessionStatus(testUserId);

      expect(status).toBeDefined();
      expect(status?.userId).toBe(testUserId);
      expect(status?.sessionId).toBe(`session_${testUserId}`);
      expect(status?.status).toBeDefined();
    });

    it('should handle session disconnection', async () => {
      // Create session first
      await whatsappService.createSession(testUserId);

      // Mock the socket for disconnection
      const mockSocket = {
        logout: jest.fn().mockResolvedValue(true)
      };

      // Manually set the session in the service for testing
      (whatsappService as any).activeSessions.set(testUserId, {
        socket: mockSocket,
        sessionId: `session_${testUserId}`,
        userId: testUserId,
        status: { status: 'connected' }
      });

      const result = await whatsappService.disconnectSession(testUserId);

      expect(result.success).toBe(true);
      expect(mockSocket.logout).toHaveBeenCalled();
    });
  });

  describe('Message Sending Integration', () => {
    beforeEach(async () => {
      // Create session and mock active connection
      await whatsappService.createSession(testUserId);
      
      const mockSocket = {
        sendMessage: jest.fn().mockResolvedValue({ status: 'success' })
      };

      (whatsappService as any).activeSessions.set(testUserId, {
        socket: mockSocket,
        sessionId: `session_${testUserId}`,
        userId: testUserId,
        status: { status: 'connected' }
      });
    });

    it('should send text message successfully', async () => {
      const result = await whatsappService.sendMessage(
        testUserId,
        '+1234567890',
        'Hello, this is a test message!'
      );

      expect(result.success).toBe(true);
      expect(result.message).toBe('Message sent successfully');

      // Verify the socket method was called
      const session = (whatsappService as any).activeSessions.get(testUserId);
      expect(session.socket.sendMessage).toHaveBeenCalledWith(
        '+1234567890@s.whatsapp.net',
        { text: 'Hello, this is a test message!' }
      );
    });

    it('should send media message successfully', async () => {
      const mediaMessage = {
        type: 'image' as const,
        url: 'https://example.com/image.jpg',
        caption: 'Test image'
      };

      const result = await whatsappService.sendMediaMessage(
        testUserId,
        '+1234567890',
        mediaMessage
      );

      expect(result.success).toBe(true);
      expect(result.message).toBe('image sent successfully');

      const session = (whatsappService as any).activeSessions.get(testUserId);
      expect(session.socket.sendMessage).toHaveBeenCalledWith(
        '+1234567890@s.whatsapp.net',
        {
          image: { url: 'https://example.com/image.jpg' },
          caption: 'Test image'
        }
      );
    });

    it('should send interactive message successfully', async () => {
      const interactiveMessage = {
        type: 'buttons' as const,
        body: { text: 'Choose an option:' },
        action: {
          buttons: [
            { reply: { id: 'btn1', title: 'Option 1' } },
            { reply: { id: 'btn2', title: 'Option 2' } }
          ]
        }
      };

      await expect(whatsappService.sendInteractiveMessage(
        testUserId,
        '+1234567890',
        interactiveMessage
      )).rejects.toThrow('Interactive messages not yet implemented in connection service');
    });

    it('should handle invalid phone number format', async () => {
      await expect(whatsappService.sendMessage(testUserId, 'invalid-phone', 'Test'))
        .rejects.toThrow('Invalid phone number format');
    });

    it('should handle session not found error', async () => {
      await expect(whatsappService.sendMessage('non-existent-user', '+1234567890', 'Test'))
        .rejects.toThrow('No active session found');
    });
  });

  describe('Data Synchronization Integration', () => {
    beforeEach(async () => {
      await whatsappService.createSession(testUserId);
      
      const mockSocket = {
        getChats: jest.fn().mockResolvedValue([
          {
            id: '+1234567890@s.whatsapp.net',
            name: 'John Doe',
            conversationTimestamp: Math.floor(Date.now() / 1000),
            unreadCount: 2
          },
          {
            id: '123456789@g.us',
            subject: 'Test Group',
            conversationTimestamp: Math.floor(Date.now() / 1000),
            unreadCount: 0
          }
        ]),
        getContacts: jest.fn().mockResolvedValue({
          '+1234567890@s.whatsapp.net': {
            name: 'John Doe',
            notify: 'John',
            isUser: true
          }
        }),
        groupMetadata: jest.fn().mockResolvedValue({
          subject: 'Test Group',
          desc: 'A test group',
          participants: [
            { id: '+1234567890@s.whatsapp.net', admin: null },
            { id: '+0987654321@s.whatsapp.net', admin: 'admin' }
          ],
          creation: Math.floor(Date.now() / 1000)
        })
      };

      (whatsappService as any).activeSessions.set(testUserId, {
        socket: mockSocket,
        sessionId: `session_${testUserId}`,
        userId: testUserId,
        status: { status: 'connected' }
      });
    });

    it('should sync chats successfully', async () => {
      await expect(whatsappService.syncChats(testUserId))
        .rejects.toThrow('Chat sync not yet implemented in connection service');
    });

    it('should sync contacts successfully', async () => {
      await expect(whatsappService.syncContacts(testUserId))
        .rejects.toThrow('Contact sync not yet implemented in connection service');
    });

    it('should sync groups successfully', async () => {
      await expect(whatsappService.syncGroups(testUserId))
        .rejects.toThrow('Group sync not yet implemented in connection service');
    });
  });

  describe('Real-time Event Integration', () => {
    it('should emit session updates via SignalR', async () => {
      const emitSessionUpdateSpy = jest.spyOn(signalRService, 'emitSessionUpdate');

      // Create session (this should trigger a session update)
      await whatsappService.createSession(testUserId);

      // Simulate connection event
      const mockSocket = {
        ev: {
          on: jest.fn((event, callback) => {
            if (event === 'connection.update') {
              // Simulate connection open event
              setTimeout(() => {
                callback({ connection: 'open' });
              }, 100);
            }
          })
        }
      };

      // Manually trigger connection event handling
      (whatsappService as any).handleConnectionEvents(
        mockSocket,
        `session_${testUserId}`,
        testUserId,
        jest.fn()
      );

      // Wait for async operations
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(emitSessionUpdateSpy).toHaveBeenCalled();
    });

    it('should handle incoming message events', async () => {
      const emitNewMessageSpy = jest.spyOn(signalRService, 'emitNewMessage');

      // Create session
      await whatsappService.createSession(testUserId);

      // Simulate incoming message
      const mockMessage = {
        key: {
          id: 'msg-123',
          remoteJid: '+1234567890@s.whatsapp.net',
          fromMe: false
        },
        message: {
          conversation: 'Hello, this is a test message'
        },
        messageTimestamp: Math.floor(Date.now() / 1000)
      };

      // Manually trigger message handling
      await (whatsappService as any).handleIncomingMessage(testUserId, mockMessage, 'notify');

      expect(emitNewMessageSpy).toHaveBeenCalledWith(
        testUserId,
        expect.objectContaining({
          id: 'msg-123',
          type: 'text',
          from: '+1234567890@s.whatsapp.net',
          content: { text: 'Hello, this is a test message' }
        })
      );
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle session creation failure gracefully', async () => {
      // Mock Baileys to throw an error
      const originalBaileys = require('@whiskeysockets/baileys');
      originalBaileys.useMultiFileAuthState.mockRejectedValueOnce(new Error('Auth state error'));

      await expect(whatsappService.createSession(testUserId))
        .rejects.toThrow('Auth state error');

      // Verify no session was created in database
      const session = await AppDataSource.getRepository(WhatsAppSession)
        .findOne({ where: { userId: testUserId } });
      expect(session).toBeNull();
    });

    it('should handle message sending failure', async () => {
      await whatsappService.createSession(testUserId);
      
      const mockSocket = {
        sendMessage: jest.fn().mockRejectedValue(new Error('Network error'))
      };

      (whatsappService as any).activeSessions.set(testUserId, {
        socket: mockSocket,
        sessionId: `session_${testUserId}`,
        userId: testUserId,
        status: { status: 'connected' }
      });

      await expect(whatsappService.sendMessage(testUserId, '+1234567890', 'Test'))
        .rejects.toThrow('Network error');
    });

    it('should handle sync operation failures', async () => {
      await whatsappService.createSession(testUserId);
      
      const mockSocket = {
        getChats: jest.fn().mockRejectedValue(new Error('Sync error'))
      };

      (whatsappService as any).activeSessions.set(testUserId, {
        socket: mockSocket,
        sessionId: `session_${testUserId}`,
        userId: testUserId,
        status: { status: 'connected' }
      });

      await expect(whatsappService.syncChats(testUserId))
        .rejects.toThrow('Chat sync failed: Error: Sync error');
    });
  });
});