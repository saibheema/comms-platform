import { z } from 'zod';

export const ReminderUpsertSchema = z.object({
  tenantId: z.string().min(1),
  externalReminderId: z.string().min(1),
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().min(1),
  scheduleType: z.enum(['one_time', 'relative']),
  scheduledFor: z.string().datetime().optional(),
  relativeConfig: z
    .object({
      offsetMinutes: z.number(),
      anchorField: z.string(),
      anchorValue: z.string().datetime(),
    })
    .optional(),
  channelConfig: z.array(
    z.object({
      type: z.enum(['email', 'sms', 'push', 'webhook']),
      recipientAddress: z.string().min(1),
    }),
  ),
  templatePayload: z.record(z.unknown()).optional(),
  idempotencyKey: z.string().min(1),
});

export type ReminderUpsert = z.infer<typeof ReminderUpsertSchema>;

export type ReminderStatus = 'active' | 'cancelled' | 'completed' | 'superseded';
export type OccurrenceStatus = 'scheduled' | 'superseded' | 'fired' | 'failed';

export interface Reminder {
  reminderId: string;
  externalReminderId: string;
  tenantId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  scheduleType: 'one_time' | 'relative';
  scheduledFor?: Date;
  relativeConfig?: Record<string, unknown>;
  channelConfig: Array<{ type: string; recipientAddress: string }>;
  templatePayload?: Record<string, unknown>;
  status: ReminderStatus;
  version: number;
  cloudTaskName?: string;
  lastIdempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReminderOccurrence {
  occurrenceId: string;
  reminderId: string;
  reminderVersion: number;
  scheduledFor: Date;
  status: OccurrenceStatus;
  commRequestId?: string;
  createdAt: Date;
}
