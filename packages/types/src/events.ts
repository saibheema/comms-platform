export interface EventEnvelope {
  eventId: string;
  eventType: string;
  occurredAt: string;
  tenantId: string;
  sourceApp: string;
  correlationId: string;
  causationId?: string;
  schemaVersion: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
}

export interface CommEventHistory {
  eventId: string;
  entityType: string;
  entityId: string;
  eventName: string;
  eventPayload?: Record<string, unknown>;
  correlationId?: string;
  causationId?: string;
  occurredAt: Date;
}
