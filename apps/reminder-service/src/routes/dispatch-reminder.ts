import { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';
import { PubSub } from '@google-cloud/pubsub';
import { remindersCol, occurrencesCol, historyCol } from '@comms/firebase-client';
import { FieldValue } from 'firebase-admin/firestore';

const pubsub = new PubSub({ projectId: process.env['GCP_PROJECT_ID'] ?? 'unicon-494419' });
const INTAKE_TOPIC = 'comms-intake';

interface DispatchPayload {
  reminderId: string;
  reminderDocId: string;
  occurrenceVersion: number;
  scheduledFor: string;
}

export async function dispatchReminderRoute(fastify: FastifyInstance) {
  // Called by Cloud Tasks when a reminder is due
  fastify.post('/reminders/dispatch', async (request, reply) => {
    const payload = request.body as DispatchPayload;
    if (!payload?.reminderDocId) {
      return reply.send({ status: 'skipped', reason: 'missing payload' });
    }

    const reminderSnap = await remindersCol().doc(payload.reminderDocId).get();
    if (!reminderSnap.exists) {
      return reply.send({ status: 'skipped', reason: 'reminder not found' });
    }

    const reminder = reminderSnap.data()!;

    // Version guard: skip if this is an old task for a superseded reminder version
    if (reminder['version'] !== payload.occurrenceVersion) {
      return reply.send({ status: 'skipped', reason: 'version superseded' });
    }

    if (reminder['status'] !== 'active') {
      return reply.send({ status: 'skipped', reason: `reminder status: ${reminder['status']}` });
    }

    const now = new Date();
    const commRequestId = randomUUID();

    // Mark occurrence fired
    const occurrences = await occurrencesCol(payload.reminderDocId)
      .where('reminderVersion', '==', payload.occurrenceVersion)
      .where('status', '==', 'scheduled')
      .get();

    const occurrenceBatch = remindersCol().firestore.batch();
    occurrences.docs.forEach((d) =>
      occurrenceBatch.update(d.ref, {
        status: 'fired',
        commRequestId,
        updatedAt: now,
      }),
    );
    await occurrenceBatch.commit();

    // Mark reminder completed
    await remindersCol().doc(payload.reminderDocId).update({
      status: 'completed',
      updatedAt: now,
    });

    // Publish to comms-intake for full intake flow
    const topic = pubsub.topic(INTAKE_TOPIC);
    await topic.publishMessage({
      json: {
        commRequestId,
        tenantId: reminder['tenantId'],
        sourceApp: 'reminder-service',
        sourceEntityType: reminder['sourceEntityType'],
        sourceEntityId: reminder['sourceEntityId'],
        eventType: 'reminder.due',
        idempotencyKey: `reminder_${payload.reminderDocId}_v${payload.occurrenceVersion}`,
        priority: 'normal',
        channels: reminder['channelConfig'],
        recipientPayload: {},
        templatePayload: reminder['templatePayload'] ?? {},
        correlationId: commRequestId,
      },
    });

    await historyCol().add({
      entityType: 'reminder',
      entityId: reminder['reminderId'],
      eventName: 'reminder.fired',
      eventPayload: { commRequestId, occurrenceVersion: payload.occurrenceVersion },
      correlationId: commRequestId,
      occurredAt: FieldValue.serverTimestamp(),
    });

    return reply.send({ status: 'fired', commRequestId });
  });
}
