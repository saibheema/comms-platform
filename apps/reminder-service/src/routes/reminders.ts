import { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';
import { CloudTasksClient } from '@google-cloud/tasks';
import { ReminderUpsertSchema } from '@comms/types';
import { remindersCol, occurrencesCol } from '@comms/firebase-client';
import { FieldValue } from 'firebase-admin/firestore';

const tasksClient = new CloudTasksClient();
const GCP_PROJECT = process.env['GCP_PROJECT_ID'] ?? 'unicon-494419';
const GCP_LOCATION = process.env['GCP_LOCATION'] ?? 'us-central1';
const REMINDER_QUEUE = process.env['CLOUD_TASKS_QUEUE'] ?? 'comms-reminder-queue';
const REMINDER_DISPATCH_URL = process.env['REMINDER_DISPATCH_URL'] ?? '';

export async function remindersRoute(fastify: FastifyInstance) {
  // Upsert a reminder
  fastify.post('/reminders', async (request, reply) => {
    const body = ReminderUpsertSchema.safeParse(request.body);
    if (!body.success) {
      return reply.badRequest(body.error.message);
    }
    const req = body.data;
    const now = new Date();

    // Compute scheduledFor
    let scheduledFor: Date | undefined;
    if (req.scheduleType === 'one_time' && req.scheduledFor) {
      scheduledFor = new Date(req.scheduledFor);
    } else if (req.scheduleType === 'relative' && req.relativeConfig) {
      const anchor = new Date(req.relativeConfig.anchorValue);
      scheduledFor = new Date(anchor.getTime() + req.relativeConfig.offsetMinutes * 60_000);
    }

    if (!scheduledFor) {
      return reply.badRequest('scheduledFor or relativeConfig required');
    }

    const reminderDocId = `${req.tenantId}_${req.externalReminderId}`;
    const reminderRef = remindersCol().doc(reminderDocId);
    const snap = await reminderRef.get();

    const existingVersion = snap.exists ? (snap.data()?.['version'] as number ?? 0) : 0;
    const newVersion = existingVersion + 1;
    const reminderId = snap.exists
      ? (snap.data()?.['reminderId'] as string)
      : randomUUID();

    // Cancel existing Cloud Task if superseding
    if (snap.exists && snap.data()?.['cloudTaskName']) {
      try {
        await tasksClient.deleteTask({ name: snap.data()?.['cloudTaskName'] as string });
      } catch {
        // Best-effort cancel — task may have already fired
      }
    }

    // Create new Cloud Task
    let cloudTaskName: string | undefined;
    if (REMINDER_DISPATCH_URL) {
      const delaySeconds = Math.max(0, Math.floor((scheduledFor.getTime() - Date.now()) / 1000));
      const queuePath = tasksClient.queuePath(GCP_PROJECT, GCP_LOCATION, REMINDER_QUEUE);
      const [task] = await tasksClient.createTask({
        parent: queuePath,
        task: {
          scheduleTime: { seconds: Math.floor(scheduledFor.getTime() / 1000) },
          httpRequest: {
            httpMethod: 'POST' as const,
            url: `${REMINDER_DISPATCH_URL}/v1/reminders/dispatch`,
            headers: { 'Content-Type': 'application/json' },
            body: Buffer.from(
              JSON.stringify({
                reminderId,
                reminderDocId,
                occurrenceVersion: newVersion,
                scheduledFor: scheduledFor.toISOString(),
              }),
            ).toString('base64'),
          },
        },
      });
      cloudTaskName = task.name ?? undefined;
    }

    // Supersede old occurrence docs
    if (snap.exists) {
      const oldOccurrences = await occurrencesCol(reminderDocId)
        .where('status', '==', 'scheduled')
        .get();
      const batch = remindersCol().firestore.batch();
      oldOccurrences.docs.forEach((d) =>
        batch.update(d.ref, { status: 'superseded', updatedAt: now }),
      );
      await batch.commit();
    }

    // Upsert reminder doc
    await reminderRef.set({
      reminderId,
      externalReminderId: req.externalReminderId,
      tenantId: req.tenantId,
      sourceEntityType: req.sourceEntityType,
      sourceEntityId: req.sourceEntityId,
      scheduleType: req.scheduleType,
      scheduledFor: scheduledFor ?? null,
      relativeConfig: req.relativeConfig ?? null,
      channelConfig: req.channelConfig,
      templatePayload: req.templatePayload ?? null,
      status: 'active',
      version: newVersion,
      cloudTaskName: cloudTaskName ?? null,
      lastIdempotencyKey: req.idempotencyKey,
      createdAt: snap.exists ? snap.data()!['createdAt'] : now,
      updatedAt: now,
    });

    // Create new occurrence
    const occurrenceId = randomUUID();
    await occurrencesCol(reminderDocId).doc(occurrenceId).set({
      occurrenceId,
      reminderId,
      reminderVersion: newVersion,
      scheduledFor,
      status: 'scheduled',
      createdAt: now,
    });

    return reply.status(202).send({
      reminderId,
      status: 'active',
      version: newVersion,
      scheduledFor: scheduledFor?.toISOString(),
    });
  });

  // Cancel a reminder
  fastify.delete<{ Params: { externalReminderId: string; tenantId: string } }>(
    '/reminders/:tenantId/:externalReminderId',
    async (request, reply) => {
      const { tenantId, externalReminderId } = request.params;
      const reminderDocId = `${tenantId}_${externalReminderId}`;
      const ref = remindersCol().doc(reminderDocId);
      const snap = await ref.get();

      if (!snap.exists) {
        return reply.notFound('reminder not found');
      }

      if (snap.data()?.['cloudTaskName']) {
        try {
          await tasksClient.deleteTask({ name: snap.data()?.['cloudTaskName'] as string });
        } catch {
          // Best-effort
        }
      }

      await ref.update({ status: 'cancelled', updatedAt: new Date() });
      return reply.send({ status: 'cancelled' });
    },
  );

  // Get reminder status
  fastify.get<{ Params: { externalReminderId: string; tenantId: string } }>(
    '/reminders/:tenantId/:externalReminderId',
    async (request, reply) => {
      const { tenantId, externalReminderId } = request.params;
      const reminderDocId = `${tenantId}_${externalReminderId}`;
      const snap = await remindersCol().doc(reminderDocId).get();

      if (!snap.exists) {
        return reply.notFound('reminder not found');
      }

      return reply.send(snap.data());
    },
  );
}
