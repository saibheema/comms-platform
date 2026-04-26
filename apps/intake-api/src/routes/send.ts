import { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';
import { PubSub } from '@google-cloud/pubsub';
import { SendRequestSchema } from '@comms/types';
import {
  commRequestsCol,
  deliveriesCol,
  idempotencyKeysCol,
  historyCol,
} from '@comms/firebase-client';
import { FieldValue } from 'firebase-admin/firestore';

const pubsub = new PubSub({ projectId: process.env['GCP_PROJECT_ID'] ?? 'unicon-494419' });
const DISPATCH_TOPIC = 'comms-dispatch';

export async function sendRoute(fastify: FastifyInstance) {
  fastify.post('/comms/send', async (request, reply) => {
    const body = SendRequestSchema.safeParse(request.body);
    if (!body.success) {
      return reply.badRequest(body.error.message);
    }
    const req = body.data;
    const now = new Date();

    // --- 1. Idempotency check ---
    const idempKey = `send_${req.tenantId}_${req.idempotencyKey}`;
    const idempRef = idempotencyKeysCol().doc(idempKey);

    const commRequestId = await (await idempRef.get()).exists
      ? null
      : randomUUID();

    if (!commRequestId) {
      const cached = await idempRef.get();
      const data = cached.data();
      return reply.status(200).send({
        commRequestId: data?.['resourceId'],
        status: 'accepted',
        cached: true,
      });
    }

    // --- 2. Batch write: commRequest + deliveries + idempotency doc ---
    const db = commRequestsCol().firestore;
    const batch = db.batch();

    const commReqRef = commRequestsCol().doc(commRequestId);
    batch.set(commReqRef, {
      commRequestId,
      tenantId: req.tenantId,
      sourceApp: req.sourceApp,
      sourceEntityType: req.sourceEntityType,
      sourceEntityId: req.sourceEntityId,
      eventType: req.eventType,
      idempotencyKey: req.idempotencyKey,
      priority: req.priority,
      requestedChannels: req.channels,
      recipientPayload: req.recipientPayload,
      templatePayload: req.templatePayload ?? null,
      status: 'accepted',
      createdAt: now,
      updatedAt: now,
    });

    const deliveryIds: string[] = [];
    for (const ch of req.channels) {
      const deliveryId = randomUUID();
      deliveryIds.push(deliveryId);
      const deliveryIdempKey = `${commRequestId}_${ch.type}_${ch.recipientAddress}`;
      const delivRef = deliveriesCol(commRequestId).doc(deliveryId);
      batch.set(delivRef, {
        commDeliveryId: deliveryId,
        commRequestId,
        channelType: ch.type,
        recipientAddress: ch.recipientAddress,
        idempotencyKey: deliveryIdempKey,
        deliveryStatus: 'queued',
        attemptCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(idempRef, {
      requestHash: idempKey,
      status: 'accepted',
      resourceType: 'commRequest',
      resourceId: commRequestId,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      createdAt: now,
    });

    await batch.commit();

    // --- 3. Publish one Pub/Sub message per channel ---
    const topic = pubsub.topic(DISPATCH_TOPIC);
    await Promise.all(
      req.channels.map((ch, i) =>
        topic.publishMessage({
          json: {
            commRequestId,
            commDeliveryId: deliveryIds[i],
            channelType: ch.type,
            recipientAddress: ch.recipientAddress,
            tenantId: req.tenantId,
            templatePayload: req.templatePayload,
            recipientPayload: req.recipientPayload,
            correlationId: commRequestId,
          },
          attributes: { channel: ch.type, priority: req.priority },
        }),
      ),
    );

    // --- 4. Append history event ---
    await historyCol().add({
      entityType: req.sourceEntityType,
      entityId: req.sourceEntityId,
      eventName: 'comm.request.accepted',
      eventPayload: { commRequestId, channels: req.channels.map((c) => c.type) },
      correlationId: commRequestId,
      occurredAt: FieldValue.serverTimestamp(),
    });

    return reply.status(202).send({ commRequestId, status: 'accepted' });
  });
}
