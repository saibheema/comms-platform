export type DeliveryStatus =
  | 'queued'
  | 'in_progress'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'dead_lettered';

export interface CommDelivery {
  commDeliveryId: string;
  commRequestId: string;
  channelType: string;
  recipientAddress: string;
  idempotencyKey: string;
  templateId?: string;
  providerName?: string;
  providerMsgId?: string;
  deliveryStatus: DeliveryStatus;
  attemptCount: number;
  lastErrorCode?: string;
  lastErrorMsg?: string;
  sentAt?: Date;
  deliveredAt?: Date;
  failedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
