import twilio from 'twilio';

export interface SmsPayload {
  to: string;
  body: string;
  from: string;
}

export async function smsAdapter(
  payload: SmsPayload,
  accountSid: string,
  authToken: string,
): Promise<string> {
  const client = twilio(accountSid, authToken);
  const message = await client.messages.create({
    to: payload.to,
    from: payload.from,
    body: payload.body,
  });
  return message.sid;
}
