import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import { sendRoute } from './routes/send';
import { statusRoute } from './routes/status';

const server = Fastify({ logger: true });

server.register(sensible);
server.register(sendRoute, { prefix: '/v1' });
server.register(statusRoute, { prefix: '/v1' });

server.get('/healthz', async () => ({ status: 'ok', service: 'intake-api' }));

const port = Number(process.env['PORT'] ?? 8080);

server.listen({ port, host: '0.0.0.0' }, (err) => {
  if (err) {
    server.log.error(err);
    process.exit(1);
  }
  server.log.info(`intake-api listening on port ${port}`);
});
