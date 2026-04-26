import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import { remindersRoute } from './routes/reminders';
import { dispatchReminderRoute } from './routes/dispatch-reminder';

const server = Fastify({ logger: true });

server.register(sensible);
server.register(remindersRoute, { prefix: '/v1' });
server.register(dispatchReminderRoute, { prefix: '/v1' });

server.get('/healthz', async () => ({ status: 'ok', service: 'reminder-service' }));

const port = Number(process.env['PORT'] ?? 8080);

server.listen({ port, host: '0.0.0.0' }, (err) => {
  if (err) {
    server.log.error(err);
    process.exit(1);
  }
  server.log.info(`reminder-service listening on port ${port}`);
});
