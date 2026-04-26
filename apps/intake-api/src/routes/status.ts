import { FastifyInstance } from 'fastify';
import { commRequestsCol, deliveriesCol } from '@comms/firebase-client';

export async function statusRoute(fastify: FastifyInstance) {
  fastify.get<{ Params: { commRequestId: string } }>(
    '/comms/:commRequestId',
    async (request, reply) => {
      const { commRequestId } = request.params;

      const reqDoc = await commRequestsCol().doc(commRequestId).get();
      if (!reqDoc.exists) {
        return reply.notFound(`commRequest ${commRequestId} not found`);
      }

      const deliverySnap = await deliveriesCol(commRequestId).get();
      const deliveries = deliverySnap.docs.map((d) => d.data());

      return reply.send({
        commRequest: reqDoc.data(),
        deliveries,
      });
    },
  );
}
