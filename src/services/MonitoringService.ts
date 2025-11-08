import { Request, Response } from 'express';
import { AppDataSource } from '../config/data-source';
import { redisWrapper } from '../utils/redis-wrapper';
import { logger } from './LoggingService';
import { HealthCheckResult, HealthCheck, SystemMetrics } from '../interfaces';

export class MonitoringService {
  private static instance: MonitoringService;
  private startTime: number;
  private metrics: Map<string, any> = new Map();

  private constructor() {
    this.startTime = Date.now();
    this.initializeMetrics();
  }

  static getInstance(): MonitoringService {
    if (!MonitoringService.instance) {
      MonitoringService.instance = new MonitoringService();
    }
    return MonitoringService.instance;
  }

  private initializeMetrics(): void {
    // Initialize counters
    this.metrics.set('requests_total', 0);
    this.metrics.set('requests_success', 0);
    this.metrics.set('requests_error', 0);
    this.metrics.set('whatsapp_messages_sent', 0);
    this.metrics.set('whatsapp_messages_failed', 0);
    this.metrics.set('campaigns_started', 0);
    this.metrics.set('campaigns_completed', 0);
    this.metrics.set('templates_created', 0);
    this.metrics.set('active_sessions', 0);
  }

  async getHealthCheck(): Promise<HealthCheckResult> {
    const checks = {
      database: await this.checkDatabase(),
      redis: await this.checkRedis(),
      whatsapp: await this.checkWhatsApp(),
      signalr: await this.checkSignalR(),
      memory: await this.checkMemory(),
      disk: await this.checkDisk()
    };

    // Determine overall status
    const unhealthyChecks = Object.values(checks).filter(check => check.status === 'unhealthy');
    const degradedChecks = Object.values(checks).filter(check => check.status === 'degraded');

    let overallStatus: 'healthy' | 'unhealthy' | 'degraded' = 'healthy';
    if (unhealthyChecks.length > 0) {
      overallStatus = 'unhealthy';
    } else if (degradedChecks.length > 0) {
      overallStatus = 'degraded';
    }

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: Date.now() - this.startTime,
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      checks
    };
  }

  private async checkDatabase(): Promise<HealthCheck> {
    const startTime = Date.now();
    
    try {
      if (!AppDataSource.isInitialized) {
        return {
          status: 'unhealthy',
          message: 'Database not initialized'
        };
      }

      await AppDataSource.query('SELECT 1');
      const responseTime = Date.now() - startTime;

      return {
        status: responseTime > 1000 ? 'degraded' : 'healthy',
        responseTime,
        message: responseTime > 1000 ? 'Slow database response' : 'Database connection healthy'
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        message: `Database connection failed: ${error}`,
        details: error
      };
    }
  }

  private async checkRedis(): Promise<HealthCheck> {
    const startTime = Date.now();
    
    try {
      // Test Redis connection using wrapper
      const testKey = 'health_check_test';
      await redisWrapper.set(testKey, 'test', 5); // 5 second TTL
      const result = await redisWrapper.get(testKey);
      await redisWrapper.del(testKey);
      
      const responseTime = Date.now() - startTime;
      const isConnected = redisWrapper.isConnected();

      return {
        status: !isConnected ? 'unhealthy' : responseTime > 500 ? 'degraded' : 'healthy',
        responseTime,
        message: !isConnected ? 'Redis not connected' : responseTime > 500 ? 'Slow Redis response' : 'Redis connection healthy'
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        message: `Redis connection failed: ${error}`,
        details: error
      };
    }
  }

  private async checkWhatsApp(): Promise<HealthCheck> {
    try {
      const activeSessions = this.metrics.get('active_sessions') || 0;
      
      return {
        status: 'healthy',
        message: `${activeSessions} active WhatsApp sessions`,
        details: {
          activeSessions,
          messagesSent: this.metrics.get('whatsapp_messages_sent') || 0,
          messagesFailed: this.metrics.get('whatsapp_messages_failed') || 0
        }
      };
    } catch (error) {
      return {
        status: 'degraded',
        message: `WhatsApp service check failed: ${error}`,
        details: error
      };
    }
  }

  private async checkSignalR(): Promise<HealthCheck> {
    try {
      const signalRService = (global as any).signalRService;
      if (!signalRService) {
        return {
          status: 'unhealthy',
          message: 'SignalR service not initialized'
        };
      }

      const connectedUsers = signalRService.getConnectedUsersCount();
      
      return {
        status: 'healthy',
        message: `${connectedUsers} connected SignalR clients`,
        details: {
          connectedUsers
        }
      };
    } catch (error) {
      return {
        status: 'degraded',
        message: `SignalR check failed: ${error}`,
        details: error
      };
    }
  }

  private async checkMemory(): Promise<HealthCheck> {
    const memoryUsage = process.memoryUsage();
    const totalMemory = memoryUsage.heapTotal;
    const usedMemory = memoryUsage.heapUsed;
    const memoryPercentage = (usedMemory / totalMemory) * 100;

    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    let message = 'Memory usage normal';

    if (memoryPercentage > 90) {
      status = 'unhealthy';
      message = 'Critical memory usage';
    } else if (memoryPercentage > 80) {
      status = 'degraded';
      message = 'High memory usage';
    }

    return {
      status,
      message,
      details: {
        used: usedMemory,
        total: totalMemory,
        percentage: Math.round(memoryPercentage * 100) / 100,
        rss: memoryUsage.rss,
        external: memoryUsage.external
      }
    };
  }

  private async checkDisk(): Promise<HealthCheck> {
    try {
      const fs = require('fs');
      const stats = fs.statSync('./');
      
      return {
        status: 'healthy',
        message: 'Disk access normal',
        details: {
          accessible: true
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        message: `Disk access failed: ${error}`,
        details: error
      };
    }
  }

  async getMetrics(): Promise<SystemMetrics> {
    const memoryUsage = process.memoryUsage();
    
    return {
      timestamp: new Date().toISOString(),
      uptime: Date.now() - this.startTime,
      memory: {
        used: memoryUsage.heapUsed,
        total: memoryUsage.heapTotal,
        percentage: (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100,
        heap: {
          used: memoryUsage.heapUsed,
          total: memoryUsage.heapTotal
        }
      },
      cpu: {
        usage: process.cpuUsage().user / 1000000 // Convert to seconds
      },
      connections: {
        active: this.metrics.get('active_connections') || 0,
        total: this.metrics.get('total_connections') || 0
      },
      whatsapp: {
        activeSessions: this.metrics.get('active_sessions') || 0,
        totalMessages: this.metrics.get('whatsapp_messages_sent') || 0,
        failedMessages: this.metrics.get('whatsapp_messages_failed') || 0
      },
      campaigns: {
        active: this.metrics.get('campaigns_active') || 0,
        completed: this.metrics.get('campaigns_completed') || 0,
        failed: this.metrics.get('campaigns_failed') || 0
      }
    };
  }

  // Metric tracking methods
  incrementMetric(name: string, value: number = 1): void {
    const current = this.metrics.get(name) || 0;
    this.metrics.set(name, current + value);
  }

  setMetric(name: string, value: number): void {
    this.metrics.set(name, value);
  }

  getMetric(name: string): number {
    return this.metrics.get(name) || 0;
  }

  // Express middleware for monitoring
  requestMonitoring() {
    return (req: Request, res: Response, next: any) => {
      const startTime = Date.now();
      
      this.incrementMetric('requests_total');
      this.incrementMetric('active_connections');

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        
        if (res.statusCode >= 200 && res.statusCode < 400) {
          this.incrementMetric('requests_success');
        } else {
          this.incrementMetric('requests_error');
        }

        this.incrementMetric('active_connections', -1);

        // Log slow requests
        if (duration > 5000) {
          logger.warn('Slow request detected', {
            method: req.method,
            path: req.path,
            duration,
            statusCode: res.statusCode
          });
        }
      });

      next();
    };
  }

  // Health check endpoint handler
  healthCheckHandler() {
    return async (req: Request, res: Response) => {
      try {
        const healthCheck = await this.getHealthCheck();
        const statusCode = healthCheck.status === 'healthy' ? 200 : 
                          healthCheck.status === 'degraded' ? 200 : 503;
        
        res.status(statusCode).json(healthCheck);
      } catch (error) {
        logger.error('Health check failed', error as Error);
        res.status(503).json({
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          message: 'Health check failed',
          error: (error as Error).message
        });
      }
    };
  }

  // Metrics endpoint handler
  metricsHandler() {
    return async (req: Request, res: Response) => {
      try {
        const metrics = await this.getMetrics();
        res.json(metrics);
      } catch (error) {
        logger.error('Metrics collection failed', error as Error);
        res.status(500).json({
          error: 'Metrics collection failed',
          message: (error as Error).message
        });
      }
    };
  }

  // Start periodic health checks
  startPeriodicHealthChecks(intervalMs: number = 60000): void {
    setInterval(async () => {
      try {
        const healthCheck = await this.getHealthCheck();
        
        if (healthCheck.status === 'unhealthy') {
          logger.error('System health check failed', undefined, {
            status: healthCheck.status,
            checks: healthCheck.checks
          });
        } else if (healthCheck.status === 'degraded') {
          logger.warn('System health degraded', {
            status: healthCheck.status,
            checks: healthCheck.checks
          });
        }
      } catch (error) {
        logger.error('Periodic health check failed', error as Error);
      }
    }, intervalMs);
  }
}

// Export singleton instance
export const monitoring = MonitoringService.getInstance();