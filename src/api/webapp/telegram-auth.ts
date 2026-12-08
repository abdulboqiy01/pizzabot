import * as crypto from 'crypto';

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
): { user: TelegramWebAppUser } | null {
  if (!initData || !botToken) return null;

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    params.delete('hash');
    const entries = Array.from(params.entries()).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    const expectedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (
      expectedHash.length !== hash.length ||
      !crypto.timingSafeEqual(
        Buffer.from(expectedHash, 'hex'),
        Buffer.from(hash, 'hex'),
      )
    ) {
      return null;
    }

    const userRaw = params.get('user');
    if (!userRaw) return null;

    const user = JSON.parse(userRaw) as TelegramWebAppUser;
    if (!user?.id) return null;

    return { user };
  } catch {
    return null;
  }
}
