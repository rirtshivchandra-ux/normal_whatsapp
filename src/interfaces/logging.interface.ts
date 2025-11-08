export interface LogContext {
  userId?: string;
  sessionId?: string;
  campaignId?: string;
  templateId?: string;
  phoneNumber?: string;
  operation?: string;
  requestId?: string;
  correlationId?: string;
  duration?: number;
  [key: string]: any;
}