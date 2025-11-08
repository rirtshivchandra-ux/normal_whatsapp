import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { ErrorHandler } from './utils/ErrorHandler';
import { logger } from './services/LoggingService';
import { monitoring } from './services/MonitoringService';
import { rateLimiters } from './middleware/rateLimiter.middleware';
import { 
  sanitizeInput, 
  securityHeaders, 
  limitRequestSize,
  preventSQLInjection,
  detectSuspiciousActivity 
} from './middleware/security.middleware';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import tenantRoutes from './routes/tenant.routes';
import roleRoutes from './routes/role.routes';
import whatsappRoutes from './routes/whatsapp.routes';
import templateRoutes from './routes/template.routes';
import campaignRoutes from './routes/campaign.routes';
import contactRoutes from './routes/contact.routes';
import messageRoutes from './routes/message.routes';

const app = express();

// Security middleware
app.use(securityHeaders());
app.use(limitRequestSize());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  optionsSuccessStatus: 200
}));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Logging and monitoring middleware
app.use(logger.requestLogger());
app.use(monitoring.requestMonitoring());

// Security middleware
app.use(sanitizeInput());
app.use(preventSQLInjection());
app.use(detectSuspiciousActivity());

// General rate limiting
app.use(rateLimiters.general.middleware());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/wa', whatsappRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/messages', messageRoutes);


// Health check and monitoring endpoints
app.get('/health', monitoring.healthCheckHandler());
app.get('/metrics', monitoring.metricsHandler());

// Simple health check endpoint
app.get('/ping', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Error handling middleware (must be last)
app.use(ErrorHandler.middleware());

export default app;
