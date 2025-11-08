export interface BootstrapConfig {
  environment: string;
  port: number;
  enableHealthChecks: boolean;
  enableMetrics: boolean;
  restoreWhatsAppSessions: boolean;
  initializeQueues: boolean;
}