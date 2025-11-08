export interface HealthCheckResult {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  uptime: number;
  version: string;
  environment: string;
  checks: {
    database: HealthCheck;
    redis: HealthCheck;
    whatsapp: HealthCheck;
    signalr: HealthCheck;
    memory: HealthCheck;
    disk: HealthCheck;
  };
}

export interface HealthCheck {
  status: 'healthy' | 'unhealthy' | 'degraded';
  responseTime?: number;
  message?: string;
  details?: any;
}

export interface SystemMetrics {
  timestamp: string;
  uptime: number;
  memory: {
    used: number;
    total: number;
    percentage: number;
    heap: {
      used: number;
      total: number;
    };
  };
  cpu: {
    usage: number;
  };
  connections: {
    active: number;
    total: number;
  };
  whatsapp: {
    activeSessions: number;
    totalMessages: number;
    failedMessages: number;
  };
  campaigns: {
    active: number;
    completed: number;
    failed: number;
  };
}