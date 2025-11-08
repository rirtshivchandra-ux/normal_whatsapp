import { AppDataSource } from '../config/data-source';
import { redisClient, campaignQueue, syncQueue } from '../config/redis';
import { redisWrapper } from '../utils/redis-wrapper';
import { logger } from './LoggingService';
import { monitoring } from './MonitoringService';
import { WhatsAppService } from './WhatsAppService';
import { CampaignEngine } from './CampaignEngine';
import { SignalRService } from './SignalRService';
import * as fs from 'fs/promises';
import * as path from 'path';
import { BootstrapConfig } from '../interfaces';

export class ApplicationBootstrap {
  private config: BootstrapConfig;
  private whatsappService?: WhatsAppService;
  private campaignEngine?: CampaignEngine;
  private signalRService?: SignalRService;

  constructor(config: Partial<BootstrapConfig> = {}) {
    this.config = {
      environment: process.env.NODE_ENV || 'development',
      port: parseInt(process.env.PORT || '3000'),
      enableHealthChecks: true,
      enableMetrics: true,
      restoreWhatsAppSessions: true,
      initializeQueues: true,
      ...config
    };
  }

  async initialize(): Promise<void> {
    logger.info('🚀 Starting WhatsApp Campaign Platform initialization');

    try {
      // Step 1: Initialize database
      await this.initializeDatabase();

      // Step 2: Initialize Redis and queues
      if (this.config.initializeQueues) {
        await this.initializeRedis();
      }

      // Step 3: Create required directories
      await this.createDirectories();

      // Step 4: Initialize services
      await this.initializeServices();

      // Step 5: Start monitoring and health checks
      if (this.config.enableHealthChecks) {
        monitoring.startPeriodicHealthChecks();
      }

      // Step 6: Restore WhatsApp sessions
      if (this.config.restoreWhatsAppSessions && this.whatsappService) {
        await this.restoreWhatsAppSessions();
      }

      // Step 7: Setup graceful shutdown
      this.setupGracefulShutdown();

      logger.info('✅ Application initialization completed successfully');

    } catch (error) {
      logger.fatal('❌ Application initialization failed', error as Error);
      throw error;
    }
  }

  private async initializeDatabase(): Promise<void> {
    try {
      logger.info('📊 Initializing database connection...');
      
      if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize();
      }

      // Run pending migrations
      const hasPendingMigrations = await AppDataSource.showMigrations();
      if (hasPendingMigrations) {
        logger.info('🔄 Running pending migrations...');
        await AppDataSource.runMigrations();
      }

      logger.info('✅ Database initialized successfully');
    } catch (error) {
      logger.error('❌ Database initialization failed', error as Error);
      throw error;
    }
  }

  private async initializeRedis(): Promise<void> {
    try {
      logger.info('🔴 Initializing Redis connection...');
      
      // Test Redis connection
      await redisWrapper.set('bootstrap_test', 'test', 5);
      await redisWrapper.del('bootstrap_test');
      
      // Initialize queues
      await campaignQueue.waitUntilReady();
      await syncQueue.waitUntilReady();

      logger.info('✅ Redis and queues initialized successfully');
    } catch (error) {
      logger.error('❌ Redis initialization failed', error as Error);
      throw error;
    }
  }

  private async createDirectories(): Promise<void> {
    try {
      logger.info('📁 Creating required directories...');
      
      const directories = [
        process.env.WHATSAPP_AUTH_DIR || './data/auth',
        process.env.WHATSAPP_SESSION_DIR || './data/session-status',
        './data/uploads',
        './data/exports',
        './logs'
      ];

      for (const dir of directories) {
        await fs.mkdir(dir, { recursive: true });
      }

      logger.info('✅ Directories created successfully');
    } catch (error) {
      logger.error('❌ Directory creation failed', error as Error);
      throw error;
    }
  }

  private async initializeServices(): Promise<void> {
    try {
      logger.info('🔧 Initializing services...');

      // Initialize WhatsApp service
      this.whatsappService = new WhatsAppService();
      
      // Initialize Campaign engine
      this.campaignEngine = new CampaignEngine();

      // Services are initialized in their constructors
      logger.info('✅ Services initialized successfully');
    } catch (error) {
      logger.error('❌ Service initialization failed', error as Error);
      throw error;
    }
  }

  private async restoreWhatsAppSessions(): Promise<void> {
    try {
      logger.info('🔄 Restoring WhatsApp sessions...');
      
      if (!this.whatsappService) {
        throw new Error('WhatsApp service not initialized');
      }

      // The WhatsAppService already handles session restoration in its constructor
      // This is just for logging and monitoring
      const sessions = await AppDataSource.getRepository('WhatsAppSession').find({
        where: { connectionState: 'connected' }
      });

      logger.info(`✅ Found ${sessions.length} sessions to restore`);
      
      // Set metric for monitoring
      monitoring.setMetric('active_sessions', sessions.length);

    } catch (error) {
      logger.warn('⚠️ Session restoration encountered issues', error as Error);
      // Don't throw here as this is not critical for startup
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`🛑 Received ${signal}, starting graceful shutdown...`);

      try {
        // Close campaign engine worker
        if (this.campaignEngine) {
          await this.campaignEngine.shutdown();
        }

        // Close Redis connections
        await redisClient.quit();
        await campaignQueue.close();
        await syncQueue.close();

        // Close database connection
        if (AppDataSource.isInitialized) {
          await AppDataSource.destroy();
        }

        logger.info('✅ Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error('❌ Error during shutdown', error as Error);
        process.exit(1);
      }
    };

    // Handle different shutdown signals
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGUSR2', () => shutdown('SIGUSR2')); // Nodemon restart

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.fatal('💥 Uncaught Exception', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.fatal('💥 Unhandled Rejection', new Error(String(reason)), {
        promise: promise.toString()
      });
      process.exit(1);
    });
  }

  // Method to get service instances (for dependency injection)
  getServices() {
    return {
      whatsappService: this.whatsappService,
      campaignEngine: this.campaignEngine,
      signalRService: this.signalRService
    };
  }

  // Method to check if application is ready
  async isReady(): Promise<boolean> {
    try {
      // Check database
      if (!AppDataSource.isInitialized) {
        return false;
      }

      // Check Redis
      const redisConnected = redisWrapper.isConnected();
      if (!redisConnected) {
        throw new Error('Redis connection not available');
      }

      // Check if services are initialized
      if (!this.whatsappService || !this.campaignEngine) {
        return false;
      }

      return true;
    } catch (error) {
      logger.error('❌ Readiness check failed', error as Error);
      return false;
    }
  }

  // Method to get application info
  getApplicationInfo() {
    return {
      name: 'WhatsApp Campaign Platform',
      version: process.env.npm_package_version || '1.0.0',
      environment: this.config.environment,
      nodeVersion: process.version,
      uptime: process.uptime(),
      pid: process.pid,
      memory: process.memoryUsage(),
      config: {
        port: this.config.port,
        enableHealthChecks: this.config.enableHealthChecks,
        enableMetrics: this.config.enableMetrics,
        restoreWhatsAppSessions: this.config.restoreWhatsAppSessions
      }
    };
  }

  // Method to seed initial data (for development/testing)
  async seedInitialData(): Promise<void> {
    if (this.config.environment === 'production') {
      logger.warn('⚠️ Skipping data seeding in production environment');
      return;
    }

    try {
      logger.info('🌱 Seeding initial data...');

      // Add any initial data seeding logic here
      // For example: default templates, admin users, etc.

      logger.info('✅ Initial data seeded successfully');
    } catch (error) {
      logger.error('❌ Data seeding failed', error as Error);
      // Don't throw here as seeding is optional
    }
  }

  // Method to validate environment configuration
  validateEnvironment(): void {
    const requiredEnvVars = [
      'DB_HOST',
      'DB_PORT',
      'DB_USER',
      'DB_PASS',
      'DB_NAME',
      'JWT_SECRET',
      'REDIS_HOST',
      'REDIS_PORT'
    ];

    const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

    if (missingVars.length > 0) {
      const error = new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
      logger.fatal('❌ Environment validation failed', error);
      throw error;
    }

    logger.info('✅ Environment configuration validated');
  }

  // Method to perform database health check
  async performStartupHealthCheck(): Promise<void> {
    try {
      logger.info('🏥 Performing startup health check...');
      
      const healthCheck = await monitoring.getHealthCheck();
      
      if (healthCheck.status === 'unhealthy') {
        throw new Error(`Health check failed: ${JSON.stringify(healthCheck.checks)}`);
      }

      if (healthCheck.status === 'degraded') {
        logger.warn('⚠️ System is in degraded state', { checks: healthCheck.checks });
      }

      logger.info('✅ Startup health check passed');
    } catch (error) {
      logger.error('❌ Startup health check failed', error as Error);
      throw error;
    }
  }
}