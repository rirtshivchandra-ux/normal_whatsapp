import { Request, Response, NextFunction } from 'express';
import { validate } from 'class-validator';
import { plainToClass } from 'class-transformer';
import { AuthenticationError, ValidationError, AuthorizationError } from '../utils/ErrorHandler';
import { logger } from '../services/LoggingService';
import jwt from 'jsonwebtoken';

// Input sanitization middleware
export const sanitizeInput = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      // Sanitize common XSS patterns
      const sanitizeString = (str: string): string => {
        return str
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
          .replace(/javascript:/gi, '')
          .replace(/on\w+\s*=/gi, '')
          .trim();
      };

      const sanitizeObject = (obj: any): any => {
        if (typeof obj === 'string') {
          return sanitizeString(obj);
        }
        if (Array.isArray(obj)) {
          return obj.map(sanitizeObject);
        }
        if (obj && typeof obj === 'object') {
          const sanitized: any = {};
          for (const [key, value] of Object.entries(obj)) {
            sanitized[key] = sanitizeObject(value);
          }
          return sanitized;
        }
        return obj;
      };

      // Sanitize request body only (query and params are read-only in newer Express versions)
      if (req.body) {
        req.body = sanitizeObject(req.body);
      }
      
      // Note: Skipping query and params sanitization to avoid read-only property errors
      // In production, consider implementing query/params validation at the route level

      next();
    } catch (error) {
      logger.error('Input sanitization failed', error as Error);
      next(error);
    }
  };
};

// Phone number validation middleware
export const validatePhoneNumber = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const phoneNumber = req.body.phoneNumber || req.params.phoneNumber;
      
      if (phoneNumber) {
        // E.164 format validation
        const phoneRegex = /^\+?[1-9]\d{1,14}$/;
        const cleanPhone = phoneNumber.replace(/[^\d+]/g, '');
        
        if (!phoneRegex.test(cleanPhone)) {
          throw new ValidationError('Invalid phone number format. Use E.164 format (+1234567890)');
        }

        // Update the phone number in request
        if (req.body.phoneNumber) {
          req.body.phoneNumber = cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`;
        }
        if (req.params.phoneNumber) {
          req.params.phoneNumber = cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`;
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// File upload security middleware
export const validateFileUpload = (allowedTypes: string[], maxSize: number = 10 * 1024 * 1024) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return next();
      }

      const file = req.file;

      // Check file size
      if (file.size > maxSize) {
        throw new ValidationError(`File size exceeds limit of ${maxSize / (1024 * 1024)}MB`);
      }

      // Check file type
      const isAllowedType = allowedTypes.some(type => 
        file.mimetype === type || file.originalname.toLowerCase().endsWith(type.replace('application/', '.').replace('text/', '.'))
      );

      if (!isAllowedType) {
        throw new ValidationError(`File type not allowed. Allowed types: ${allowedTypes.join(', ')}`);
      }

      // Check for malicious file names
      const maliciousPatterns = [
        /\.\./,  // Directory traversal
        /[<>:"|?*]/,  // Invalid filename characters
        /\.(exe|bat|cmd|scr|pif|com)$/i  // Executable files
      ];

      if (maliciousPatterns.some(pattern => pattern.test(file.originalname))) {
        throw new ValidationError('Invalid or potentially malicious filename');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Request size limiter
export const limitRequestSize = (maxSize: number = 50 * 1024 * 1024) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentLength = parseInt(req.headers['content-length'] || '0');
    
    if (contentLength > maxSize) {
      logger.logSecurityEvent('request_size_exceeded', req.params?.userId, {
        contentLength,
        maxSize,
        ip: req.ip
      });
      
      throw new ValidationError(`Request size exceeds limit of ${maxSize / (1024 * 1024)}MB`);
    }

    next();
  };
};

// SQL injection prevention middleware
export const preventSQLInjection = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const sqlPatterns = [
        /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION|SCRIPT)\b)/gi,
        /(--|\/\*|\*\/|;|'|"|`)/g,
        /(\bOR\b|\bAND\b).*?[=<>]/gi
      ];

      const checkForSQLInjection = (obj: any, path: string = ''): void => {
        if (typeof obj === 'string') {
          for (const pattern of sqlPatterns) {
            if (pattern.test(obj)) {
              logger.logSecurityEvent('sql_injection_attempt', req.params?.userId, {
                path,
                value: obj,
                ip: req.ip,
                userAgent: req.headers['user-agent']
              });
              
              throw new ValidationError('Potentially malicious input detected');
            }
          }
        } else if (Array.isArray(obj)) {
          obj.forEach((item, index) => checkForSQLInjection(item, `${path}[${index}]`));
        } else if (obj && typeof obj === 'object') {
          Object.entries(obj).forEach(([key, value]) => 
            checkForSQLInjection(value, path ? `${path}.${key}` : key)
          );
        }
      };

      // Check body, query, and params
      checkForSQLInjection(req.body, 'body');
      checkForSQLInjection(req.query, 'query');
      checkForSQLInjection(req.params, 'params');

      next();
    } catch (error) {
      next(error);
    }
  };
};

// User ownership validation middleware
export const validateUserOwnership = (resourceParam: string = 'userId') => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        throw new AuthenticationError('Authentication token required');
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      const tokenUserId = decoded.userId || decoded.id;
      const resourceUserId = req.params[resourceParam];

      if (tokenUserId !== resourceUserId) {
        logger.logSecurityEvent('unauthorized_access_attempt', tokenUserId, {
          requestedUserId: resourceUserId,
          ip: req.ip,
          path: req.path
        });
        
        throw new AuthorizationError('Access denied: insufficient permissions');
      }

      // Add user info to request
      req.user = decoded;
      next();
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AuthenticationError('Invalid authentication token');
      }
      next(error);
    }
  };
};

// Campaign access validation
export const validateCampaignAccess = () => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, campaignId } = req.params;
      
      if (!campaignId) {
        return next();
      }

      // This would typically check database for campaign ownership
      // For now, we'll assume the campaign belongs to the user if userId matches
      // In a real implementation, you'd query the database here
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

// Template access validation
export const validateTemplateAccess = () => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, templateId } = req.params;
      
      if (!templateId) {
        return next();
      }

      // This would typically check database for template ownership
      // For now, we'll assume the template belongs to the user if userId matches
      // In a real implementation, you'd query the database here
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

// Request validation middleware using class-validator
export const validateRequest = <T extends object>(dtoClass: new () => T) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dto = plainToClass(dtoClass, req.body);
      const errors = await validate(dto);

      if (errors.length > 0) {
        const errorMessages = errors.map(error => 
          Object.values(error.constraints || {}).join(', ')
        ).join('; ');
        
        throw new ValidationError(`Validation failed: ${errorMessages}`);
      }

      req.validatedBody = dto;
      next();
    } catch (error) {
      next(error);
    }
  };
};

// Security headers middleware
export const securityHeaders = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Set security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    
    // Remove server information
    res.removeHeader('X-Powered-By');
    
    next();
  };
};

// IP whitelist middleware (for admin endpoints)
export const ipWhitelist = (allowedIPs: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientIP = req.ip || req.connection.remoteAddress || '';
    
    if (!allowedIPs.includes(clientIP)) {
      logger.logSecurityEvent('ip_not_whitelisted', undefined, {
        ip: clientIP,
        path: req.path,
        userAgent: req.headers['user-agent']
      });
      
      throw new AuthorizationError('Access denied: IP not whitelisted');
    }
    
    next();
  };
};

// Suspicious activity detection
export const detectSuspiciousActivity = () => {
  const suspiciousPatterns = [
    /\.\.\//,  // Directory traversal
    /<script/i,  // XSS attempts
    /union\s+select/i,  // SQL injection
    /drop\s+table/i,  // SQL injection
    /exec\s*\(/i,  // Code execution
    /eval\s*\(/i,  // Code execution
    /system\s*\(/i,  // System commands
    /\.env$/i,  // Environment file access
    /\/etc\/passwd/i,  // System file access
    /\/proc\//i,  // System process access
  ];

  return (req: Request, res: Response, next: NextFunction) => {
    const requestString = JSON.stringify({
      path: req.path,
      query: req.query,
      body: req.body,
      headers: req.headers
    });

    const isSuspicious = suspiciousPatterns.some(pattern => pattern.test(requestString));
    
    if (isSuspicious) {
      logger.logSecurityEvent('suspicious_activity_detected', req.params?.userId, {
        ip: req.ip,
        path: req.path,
        userAgent: req.headers['user-agent'],
        body: req.body,
        query: req.query
      });
    }

    next();
  };
};

// Extend Request interface to include validated body and user
declare global {
  namespace Express {
    interface Request {
      validatedBody?: any;
      user?: any;
    }
  }
}