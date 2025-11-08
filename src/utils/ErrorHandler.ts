import { Request, Response, NextFunction } from 'express';

export enum ErrorType {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR = 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR = 'AUTHORIZATION_ERROR',
  NOT_FOUND_ERROR = 'NOT_FOUND_ERROR',
  WHATSAPP_ERROR = 'WHATSAPP_ERROR',
  RATE_LIMIT_ERROR = 'RATE_LIMIT_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  FILE_PROCESSING_ERROR = 'FILE_PROCESSING_ERROR',
  CAMPAIGN_ERROR = 'CAMPAIGN_ERROR',
  TEMPLATE_ERROR = 'TEMPLATE_ERROR',
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR'
}

export interface ErrorContext {
  userId?: string;
  sessionId?: string;
  campaignId?: string;
  templateId?: string;
  phoneNumber?: string;
  operation?: string;
  timestamp: Date;
  requestId?: string;
}

export interface RetryPolicy {
  maxRetries: number;
  backoffStrategy: 'exponential' | 'linear' | 'fixed';
  baseDelay: number;
  maxDelay: number;
  retryableErrors: ErrorType[];
}

export class AppError extends Error {
  public readonly type: ErrorType;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly context?: ErrorContext;
  public readonly retryable: boolean;

  constructor(
    message: string,
    type: ErrorType,
    statusCode: number = 500,
    isOperational: boolean = true,
    context?: ErrorContext,
    retryable: boolean = false
  ) {
    super(message);
    
    this.type = type;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.context = context;
    this.retryable = retryable;

    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.VALIDATION_ERROR, 400, true, context);
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.AUTHENTICATION_ERROR, 401, true, context);
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.AUTHORIZATION_ERROR, 403, true, context);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.NOT_FOUND_ERROR, 404, true, context);
  }
}

export class WhatsAppError extends AppError {
  constructor(message: string, context?: ErrorContext, retryable: boolean = true) {
    super(message, ErrorType.WHATSAPP_ERROR, 500, true, context, retryable);
  }
}

export class RateLimitError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.RATE_LIMIT_ERROR, 429, true, context, true);
  }
}

export class NetworkError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.NETWORK_ERROR, 500, true, context, true);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.DATABASE_ERROR, 500, true, context, false);
  }
}

export class FileProcessingError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.FILE_PROCESSING_ERROR, 400, true, context);
  }
}

export class CampaignError extends AppError {
  constructor(message: string, context?: ErrorContext, retryable: boolean = false) {
    super(message, ErrorType.CAMPAIGN_ERROR, 400, true, context, retryable);
  }
}

export class TemplateError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorType.TEMPLATE_ERROR, 400, true, context);
  }
}

export class ErrorHandler {
  private static retryPolicies: Map<ErrorType, RetryPolicy> = new Map([
    [ErrorType.WHATSAPP_ERROR, {
      maxRetries: 3,
      backoffStrategy: 'exponential',
      baseDelay: 1000,
      maxDelay: 30000,
      retryableErrors: [ErrorType.WHATSAPP_ERROR, ErrorType.NETWORK_ERROR]
    }],
    [ErrorType.RATE_LIMIT_ERROR, {
      maxRetries: 5,
      backoffStrategy: 'exponential',
      baseDelay: 2000,
      maxDelay: 60000,
      retryableErrors: [ErrorType.RATE_LIMIT_ERROR]
    }],
    [ErrorType.NETWORK_ERROR, {
      maxRetries: 3,
      backoffStrategy: 'exponential',
      baseDelay: 1000,
      maxDelay: 15000,
      retryableErrors: [ErrorType.NETWORK_ERROR]
    }]
  ]);

  static handleWhatsAppError(error: any, context: ErrorContext): AppError {
    const message = error.message || 'WhatsApp operation failed';
    
    // Check for specific WhatsApp error types
    if (error.output?.statusCode === 401) {
      return new AuthenticationError('WhatsApp session expired', context);
    }
    
    if (error.output?.statusCode === 429) {
      return new RateLimitError('WhatsApp rate limit exceeded', context);
    }
    
    if (error.message?.includes('connection')) {
      return new NetworkError(`WhatsApp connection error: ${message}`, context);
    }
    
    return new WhatsAppError(message, context, true);
  }

  static handleValidationError(errors: any[]): ValidationError {
    const message = errors.map(err => Object.values(err.constraints || {})).flat().join(', ');
    return new ValidationError(`Validation failed: ${message}`);
  }

  static handleDatabaseError(error: any, context?: ErrorContext): DatabaseError {
    let message = 'Database operation failed';
    
    if (error.code === '23505') {
      message = 'Duplicate entry found';
    } else if (error.code === '23503') {
      message = 'Referenced record not found';
    } else if (error.code === '23502') {
      message = 'Required field is missing';
    }
    
    return new DatabaseError(message, context);
  }

  static async retryOperation<T>(
    operation: () => Promise<T>,
    errorType: ErrorType,
    context?: ErrorContext
  ): Promise<T> {
    const policy = this.retryPolicies.get(errorType);
    if (!policy) {
      return await operation();
    }

    let lastError: Error;
    
    for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        // Check if error is retryable
        if (error instanceof AppError && !error.retryable) {
          throw error;
        }
        
        if (attempt === policy.maxRetries) {
          break;
        }
        
        // Calculate delay
        const delay = this.calculateDelay(attempt, policy);
        console.log(`Retrying operation after ${delay}ms (attempt ${attempt + 1}/${policy.maxRetries + 1})`);
        
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    throw lastError!;
  }

  private static calculateDelay(attempt: number, policy: RetryPolicy): number {
    let delay: number;
    
    switch (policy.backoffStrategy) {
      case 'exponential':
        delay = policy.baseDelay * Math.pow(2, attempt);
        break;
      case 'linear':
        delay = policy.baseDelay * (attempt + 1);
        break;
      case 'fixed':
      default:
        delay = policy.baseDelay;
        break;
    }
    
    return Math.min(delay, policy.maxDelay);
  }

  static logError(error: Error, context?: ErrorContext): void {
    const logData = {
      message: error.message,
      stack: error.stack,
      type: error instanceof AppError ? error.type : 'UNKNOWN_ERROR',
      context,
      timestamp: new Date().toISOString()
    };
    
    if (error instanceof AppError && error.statusCode >= 500) {
      console.error('🚨 Server Error:', JSON.stringify(logData, null, 2));
    } else if (error instanceof AppError && error.statusCode >= 400) {
      console.warn('⚠️ Client Error:', JSON.stringify(logData, null, 2));
    } else {
      console.error('❌ Unknown Error:', JSON.stringify(logData, null, 2));
    }
  }

  static createErrorResponse(error: AppError) {
    return {
      success: false,
      error: {
        type: error.type,
        message: error.message,
        statusCode: error.statusCode,
        timestamp: new Date().toISOString(),
        ...(error.context && { context: error.context })
      }
    };
  }

  // Express error handling middleware
  static middleware() {
    return (error: Error, req: Request, res: Response, next: NextFunction) => {
      // Generate request ID for tracking
      const requestId = req.headers['x-request-id'] as string || 
                       Math.random().toString(36).substring(2, 15);

      const context: ErrorContext = {
        userId: req.params.userId,
        operation: `${req.method} ${req.path}`,
        timestamp: new Date(),
        requestId
      };

      let appError: AppError;

      if (error instanceof AppError) {
        appError = error;
        // Merge context if needed
        if (!appError.context) {
          (appError as any).context = context;
        }
      } else {
        // Convert unknown errors to AppError
        appError = new AppError(
          error.message || 'Internal server error',
          ErrorType.INTERNAL_SERVER_ERROR,
          500,
          false,
          context
        );
      }

      // Log the error
      ErrorHandler.logError(appError, context);

      // Send error response
      res.status(appError.statusCode).json(ErrorHandler.createErrorResponse(appError));
    };
  }

  // Circuit breaker implementation
  static createCircuitBreaker(
    name: string,
    failureThreshold: number = 5,
    resetTimeout: number = 60000
  ) {
    let failures = 0;
    let lastFailureTime = 0;
    let state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';

    return async <T>(operation: () => Promise<T>): Promise<T> => {
      const now = Date.now();

      // Check if circuit should be reset
      if (state === 'OPEN' && now - lastFailureTime > resetTimeout) {
        state = 'HALF_OPEN';
        failures = 0;
      }

      // Reject if circuit is open
      if (state === 'OPEN') {
        throw new AppError(
          `Circuit breaker ${name} is OPEN`,
          ErrorType.INTERNAL_SERVER_ERROR,
          503,
          true,
          { timestamp: new Date() },
          true
        );
      }

      try {
        const result = await operation();
        
        // Reset on success
        if (state === 'HALF_OPEN') {
          state = 'CLOSED';
          failures = 0;
        }
        
        return result;
      } catch (error) {
        failures++;
        lastFailureTime = now;

        // Open circuit if threshold reached
        if (failures >= failureThreshold) {
          state = 'OPEN';
          console.warn(`🔴 Circuit breaker ${name} opened after ${failures} failures`);
        }

        throw error;
      }
    };
  }
}

// Utility function to wrap async route handlers
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};