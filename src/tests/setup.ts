import 'reflect-metadata';

// Mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '5432';
process.env.DB_USER = 'test';
process.env.DB_PASS = 'test';
process.env.DB_NAME = 'test-database';
process.env.REDIS_HOST = 'localhost';
process.env.REDIS_PORT = '6379';

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Mock global SignalR service
(global as any).signalRService = {
  emitSessionUpdate: jest.fn(),
  emitNewMessage: jest.fn(),
  emitMessageStatus: jest.fn(),
  emitContactUpdate: jest.fn(),
  emitGroupUpdate: jest.fn(),
  emitCampaignProgress: jest.fn(),
  emitSyncProgress: jest.fn(),
};