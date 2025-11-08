export interface NormalizedMessage {
  id: string;
  userId: string;
  type: string;
  from: string;
  to?: string;
  content: any;
  timestamp: Date;
  status: string;
  isFromMe: boolean;
  isGroup: boolean;
  participant?: string;
}

export interface SignalRSessionStatus {
  userId: string;
  connectionState: string;
  qrCode?: string;
  lastConnected?: Date;
  error?: string;
  retryCount: number;
  nextRetryAt?: Date;
  deviceInfo?: {
    deviceName?: string;
    platform?: string;
  };
}

export interface CampaignProgress {
  campaignId: string;
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  progress: number;
  currentBatch: number;
  totalBatches: number;
  estimatedCompletion?: Date;
}

export interface SyncProgress {
  syncType: string;
  total: number;
  processed: number;
  progress: number;
  currentItem?: string;
  estimatedCompletion?: Date;
}