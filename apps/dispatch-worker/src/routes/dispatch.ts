import { FastifyInstance } from 'fastify';
import { deliveriesCol, historyCol } from '@comms/firebase-client';
import { FieldValue } from 'firebase-admin/firestore';
import { emailAdapter } from '../adapters/email';
import { smsAdapter } from '../adapters/sms';

interface DispatchMessage {
  commRequestId: string;
  commDeliveryId: string;
  channelType: string;
  recipientAddress: string;
  tenantId: string;
  templatePayload?: Record<string, unknown>;
  recipientPayload: Record<string, unknown>;
  correlationId: string;
}

export async function dispatchRoute(fastify: FastifyInstance) {
  // Pub/Sub push endpoint — Pub/Sub POSTs base64-encoded messages here
  fastify.post('/dispatch', async (request, reply) => {
    const body = request.body as { message?: { data?: string } };
    if (!body?.message?.data) {
      // Return 200 so Pub/Sub doesn't retry a malformed message
      return reply.send({ status: 'skipped', reason: 'no message data' });
    }

    let msg: DispatchMessage;
    try {
      const decoded = Buffer.from(body.message.data, 'base64').toString('utf-8');
      msg = JSON.parse(decoded) as DispatchMessage;
    } catch {
      return reply.send({ status: 'skipped', reason: 'invalid json' });
    }

    const delivRef = deliveriesCol(msg.commRequestId).doc(msg.commDeliveryId);
    const delivSnap = await delivRef.get();

    if (!delivSnap.exists) {
      fastify.log.warn({ commDeliveryId: msg.commDeliveryId }, 'delivery doc not found');
      return reply.send({ status: 'skipped', reason: 'delivery not found' });
    }

    const deliv = delivSnap.data()!;

    // Idempotency: skip if already processed
    if (deliv['deliveryStatus'] !== 'queued') {
      fastify.log.info({ commDeliveryId: msg.commDeliveryId, status: deliv['deliveryStatus'] }, 'already processed');
      return reply.send({ status: 'duplicate', deliveryStatus: deliv['deliveryStatus'] });
    }

    // Mark in_progress
    await delivRef.update({ deliveryStatus: 'in_progress', updatedAt: new Date() });

    try {
      let providerMsgId: string | undefined;

      switch (msg.channelType) {
        case 'email':
          providerMsgId = await emailAdapter(msg);
          break;
        case 'sms':
          providerMsgId = await smsAdapter(msg);
          break;
        default:
          fastify.log.warn({ channelType: msg.channelType }, 'unsupported channel');
          await delivRef.update({
            deliveryStatus: 'failed',
            lastErrorCode: 'UNSUPPORTED_CHANNEL',
            lastErrorMsg: `Channel ${msg.channelType} not implemented`,
            failedAt: new Date(),
            updatedAt: new Date(),
          });
          return reply.send({ status: 'failed', reason: 'unsupported channel' });
      }

      // Success path
      await delivRef.update({
        deliveryStatus: 'sent',
        providerMsgId: providerMsgId ?? null,
        sentAt: new Date(),
        attemptCount: FieldValue.increment(1),
        updatedAt: new Date(),
      });

      await historyCol().add({
        entityType: 'commDelivery',
        entityId: msg.commDeliveryId,
        eventName: 'comm.channel.sent',
        eventPayload: { channelType: msg.channelType, providerMsgId },
        correlationId: msg.correlationId,
        occurredAt: FieldValue.serverTimestamp(),
      });

      return reply.send({ status: 'sent' });
    } catch (err: unknown) {
      const error = err as Error;
      fastify.log.error({ err, commDeliveryId: msg.commDeliveryId }, 'dispatch failed');

      const isHardFailure =
        error.message?.includes('invalid') ||
        error.message?.includes('unsubscribed') ||
        error.message?.includes('not found');

      if (isHardFailure) {
        await delivRef.update({
          deliveryStatus: 'failed',
          lastErrorCode: 'HARD_FAILURE',
          lastErrorMsg: error.message,
          failedAt: new Date(),
          attemptCount: FieldValue.increment(1),
          updatedAt: new Date(),
        });

        await historyCol().add({
          entityType: 'commDelivery',
          entityId: msg.commDeliveryId,
          eventName: 'comm.channel.failed',
          eventPayload: { channelType: msg.channelType, error: error.message },
          correlationId: msg.correlationId,
          occurredAt: FieldValue.serverTimestamp(),
        });

        return reply.send({ status: 'failed' });
      }

      // Transient failure — return 500 so Pub/Sub retries
      await delivRef.update({
        deliveryStatus: 'queued',
        lastErrorCode: 'TRANSIENT',
        lastErrorMsg: error.message,
        attemptCount: FieldValue.increment(1),
        updatedAt: new Date(),
      });

      return reply.status(500).send({ status: 'retry', error: error.message });
    }
  });
}
