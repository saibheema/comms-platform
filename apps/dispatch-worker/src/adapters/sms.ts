import twilio from 'twilio';
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

let _client: ReturnType<typeof twilio> | null = null;

async function getTwilioClient(): Promise<ReturnType<typeof twilio>> {
  if (_client) return _client;

  const projectId = process.env['GCP_PROJECT_ID'] ?? 'unicon-494419';
  const sm = new SecretManagerServiceClient();

  const [sidVer, tokenVer] = await Promise.all([
    sm.accessSecretVersion({
      name: `projects/${projectId}/secrets/comms-twilio-account-sid/versions/latest`,
    }),
    sm.accessSecretVersion({
      name: `projects/${projectId}/secrets/comms-twilio-auth-token/versions/latest`,
    }),
  ]);

  const accountSid = sidVer[0].payload?.data?.toString() ?? '';
  const authToken = tokenVer[0].payload?.data?.toString() ?? '';
  _client = twilio(accountSid, authToken);
  return _client;
}

interface DispatchMsg {
  recipientAddress: string;
  recipientPayload: Record<string, unknown>;
  templatePayload?: Record<string, unknown>;
}

export async function smsAdapter(msg: DispatchMsg): Promise<string> {
  const client = await getTwilioClient();

  const body = String(
    msg.templatePayload?.['smsBody'] ??
      msg.recipientPayload['smsBody'] ??
      'You have a new notification.',
  );
  const from = String(process.env['TWILIO_FROM_NUMBER'] ?? '+15005550006');

  const message = await client.messages.create({
    to: msg.recipientAddress,
    from,
    body,
  });

  return message.sid;
}
