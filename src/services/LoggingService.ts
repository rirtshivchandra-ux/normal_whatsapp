import pino from 'pino';
import { ErrorContext } from '../utils/ErrorHandler';
import { LogContext } from '../interfaces';

export enum LogLevel {
  TRACE = 'trace',
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  FATAL = 'fatal'
}

export class LoggingService {
  private logger: pino.Logger;
  private static instance: LoggingService;

  private constructor() {
    this.logger = pino({
      level: process.env.LOG_LEVEL || 'info',
      transport: process.env.NODE_ENV === 'development' ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname'
        }
      } : undefined,
      formatters: {
        level: (label) => {
          return { level: label };
        }
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      base: {
        service: 'whatsapp-campaign-platform',
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development'
      }
    });
  }

  static getInstance(): LoggingService {
    if (!LoggingService.instance) {
      LoggingService.instance = new LoggingService();
    }
    return LoggingService.instance;
  }

  private formatMessage(message: string, context?: LogContext): any {
    return {
      message,
      ...context,
      timestamp: new Date().toISOString()
    };
  }

  trace(message: string, context?: LogContext): void {
    this.logger.trace(this.formatMessage(message, context));
  }

  debug(message: string, context?: LogContext): void {
    this.logger.debug(this.formatMessage(message, context));
  }

  info(message: string, context?: LogContext): void {
    this.logger.info(this.formatMessage(message, context));
  }

  warn(message: string, context?: LogContext): void {
    this.logger.warn(this.formatMessage(message, context));
  }

  error(message: string, error?: Error, context?: LogContext): void {
    this.logger.error({
      ...this.formatMessage(message, context),
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : undefined
    });
  }

  fatal(message: string, error?: Error, context?: LogContext): void {
    this.logger.fatal({
      ...this.formatMessage(message, context),
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : undefined
    });
  }

  // Specialized logging methods for different operations
  logWhatsAppOperation(operation: string, userId: string, success: boolean, context?: LogContext): void {
    const logContext = {
      operation: `whatsapp.${operation}`,
      userId,
      success,
      ...context
    };

    if (success) {
      this.info(`WhatsApp ${operation} successful`, logContext);
    } else {
      this.warn(`WhatsApp ${operation} failed`, logContext);
    }
  }

  logCampaignOperation(operation: string, campaignId: string, userId: string, context?: LogContext): void {
    this.info(`Campaign ${operation}`, {
      operation: `campaign.${operation}`,
      campaignId,
      userId,
      ...context
    });
  }

  logTemplateOperation(operation: string, templateId: string, userId: string, context?: LogContext): void {
    this.info(`Template ${operation}`, {
      operation: `template.${operation}`,
      templateId,
      userId,
      ...context
    });
  }

  logMessageSent(userId: string, phoneNumber: string, messageType: string, success: boolean, context?: LogContext): void {
    const logContext = {
      operation: 'message.send',
      userId,
      phoneNumber: this.maskPhoneNumber(phoneNumber),
      messageType,
      success,
      ...context
    };

    if (success) {
      this.info('Message sent successfully', logContext);
    } else {
      this.warn('Message send failed', logContext);
    }
  }

  logSessionEvent(userId: string, event: string, context?: LogContext): void {
    this.info(`Session ${event}`, {
      operation: `session.${event}`,
      userId,
      ...context
    });
  }

  logSyncOperation(userId: string, syncType: string, count: number, duration: number): void {
    this.info(`Sync ${syncType} completed`, {
      operation: `sync.${syncType}`,
      userId,
      count,
      duration
    });
  }

  logPerformanceMetric(operation: string, duration: number, context?: LogContext): void {
    this.info('Performance metric', {
      operation,
      duration,
      type: 'performance',
      ...context
    });
  }

  logSecurityEvent(event: string, userId?: string, context?: LogContext): void {
    this.warn(`Security event: ${event}`, {
      operation: `security.${event}`,
      userId,
      type: 'security',
      ...context
    });
  }

  logApiRequest(method: string, path: string, statusCode: number, duration: number, context?: LogContext): void {
    const logContext = {
      operation: 'api.request',
      method,
      path,
      statusCode,
      duration,
      type: 'api',
      ...context
    };
    
    if (statusCode >= 500) {
      this.error('API Request', undefined, logContext);
    } else if (statusCode >= 400) {
      this.warn('API Request', logContext);
    } else {
      this.info('API Request', logContext);
    }
  }

  // Utility methods
  private maskPhoneNumber(phoneNumber: string): string {
    if (phoneNumber.length <= 4) return phoneNumber;
    const visiblePart = phoneNumber.slice(-4);
    const maskedPart = '*'.repeat(phoneNumber.length - 4);
    return maskedPart + visiblePart;
  }

  createCorrelationId(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }

  // Method to create child logger with persistent context
  createChildLogger(context: LogContext): pino.Logger {
    return this.logger.child(context);
  }

  // Method to measure operation duration
  async measureOperation<T>(
    operation: string,
    fn: () => Promise<T>,
    context?: LogContext
  ): Promise<T> {
    const startTime = Date.now();
    const correlationId = this.createCorrelationId();
    
    this.debug(`Starting ${operation}`, { 
      operation, 
      correlationId,
      ...context 
    });

    try {
      const result = await fn();
      const duration = Date.now() - startTime;
      
      this.info(`Completed ${operation}`, {
        operation,
        correlationId,
        duration,
        success: true,
        ...context
      });
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      
      this.error(`Failed ${operation}`, error as Error, {
        operation,
        correlationId,
        duration,
        success: false,
        ...context
      });
      
      throw error;
    }
  }

  // Express middleware for request logging
  requestLogger() {
    return (req: any, res: any, next: any) => {
      const startTime = Date.now();
      const requestId = req.headers['x-request-id'] || this.createCorrelationId();
      
      req.requestId = requestId;
      req.logger = this.createChildLogger({ requestId });

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        this.logApiRequest(
          req.method,
          req.path,
          res.statusCode,
          duration,
          {
            requestId,
            userId: req.params?.userId,
            userAgent: req.headers['user-agent'],
            ip: req.ip
          }
        );
      });

      next();
    };
  }
}

// Export singleton instance
export const logger = LoggingService.getInstance();