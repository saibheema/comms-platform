import { Resend } from 'resend';
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

let _resend: Resend | null = null;

async function getResendClient(): Promise<Resend> {
  if (_resend) return _resend;

  const projectId = process.env['GCP_PROJECT_ID'] ?? 'unicon-494419';
  const sm = new SecretManagerServiceClient();
  const [version] = await sm.accessSecretVersion({
    name: `projects/${projectId}/secrets/comms-resend-api-key/versions/latest`,
  });
  const apiKey = version.payload?.data?.toString() ?? '';
  _resend = new Resend(apiKey);
  return _resend;
}

interface DispatchMsg {
  recipientAddress: string;
  recipientPayload: Record<string, unknown>;
  templatePayload?: Record<string, unknown>;
  correlationId: string;
}

export async function emailAdapter(msg: DispatchMsg): Promise<string> {
  const client = await getResendClient();

  const subject = String(
    msg.templatePayload?.['subject'] ?? msg.recipientPayload['subject'] ?? 'Notification',
  );
  const html = String(
    msg.templatePayload?.['htmlBody'] ??
      msg.recipientPayload['htmlBody'] ??
      `<p>${subject}</p>`,
  );
  const fromAddress = String(
    process.env['EMAIL_FROM'] ?? 'notifications@yourdomain.com',
  );

  const result = await client.emails.send({
    from: fromAddress,
    to: msg.recipientAddress,
    subject,
    html,
  });

  if (result.error) {
    throw new Error(`Resend error: ${result.error.message}`);
  }

  return result.data?.id ?? 'unknown';
}
