import { z } from 'zod';

export const ChannelSchema = z.enum(['email', 'sms', 'push', 'webhook']);
export type Channel = z.infer<typeof ChannelSchema>;

export const PrioritySchema = z.enum(['high', 'normal', 'low']);
export type Priority = z.infer<typeof PrioritySchema>;

export const CommRequestStatusSchema = z.enum([
  'accepted',
  'processing',
  'partial_success',
  'success',
  'failed',
  'cancelled',
]);
export type CommRequestStatus = z.infer<typeof CommRequestStatusSchema>;

export const SendRequestSchema = z.object({
  tenantId: z.string().min(1),
  sourceApp: z.string().min(1),
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().min(1),
  eventType: z.string().min(1),
  idempotencyKey: z.string().min(1),
  priority: PrioritySchema.default('normal'),
  channels: z.array(
    z.object({
      type: ChannelSchema,
      recipientAddress: z.string().min(1),
    }),
  ),
  recipientPayload: z.record(z.unknown()),
  templatePayload: z.record(z.unknown()).optional(),
});

export type SendRequest = z.infer<typeof SendRequestSchema>;

export interface CommRequest {
  commRequestId: string;
  tenantId: string;
  sourceApp: string;
  sourceEntityType: string;
  sourceEntityId: string;
  eventType: string;
  idempotencyKey: string;
  priority: Priority;
  requestedChannels: Array<{ type: Channel; recipientAddress: string }>;
  recipientPayload: Record<string, unknown>;
  templatePayload?: Record<string, unknown>;
  status: CommRequestStatus;
  createdAt: Date;
  updatedAt: Date;
}
