import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import { dispatchRoute } from './routes/dispatch';

const server = Fastify({ logger: true });

server.register(sensible);
server.register(dispatchRoute, { prefix: '/v1' });

server.get('/healthz', async () => ({ status: 'ok', service: 'dispatch-worker' }));

const port = Number(process.env['PORT'] ?? 8080);

server.listen({ port, host: '0.0.0.0' }, (err) => {
  if (err) {
    server.log.error(err);
    process.exit(1);
  }
  server.log.info(`dispatch-worker listening on port ${port}`);
});
