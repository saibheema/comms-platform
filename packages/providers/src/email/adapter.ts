import { Resend } from 'resend';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

export async function emailAdapter(
  payload: EmailPayload,
  apiKey: string,
): Promise<string> {
  const client = new Resend(apiKey);
  const result = await client.emails.send({
    from: payload.from ?? 'notifications@yourdomain.com',
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
  });
  if (result.error) {
    throw new Error(`Resend error: ${result.error.message}`);
  }
  return result.data?.id ?? 'unknown';
}
