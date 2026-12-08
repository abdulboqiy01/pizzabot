import * as dotenv from 'dotenv';

dotenv.config({ quiet: true });

export const config = {
  PORT: Number(process.env.PORT) || 3000,
  BOT_TOKEN: String(process.env.BOT_TOKEN || ''),
  DATABASE_URL: String(process.env.DATABASE_URL || ''),
  GEMINI_API_KEY: String(process.env.GEMINI_API_KEY || ''),
  ADMIN_IDS: String(process.env.ADMIN_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
  ORDERS_CHANNEL_ID: String(process.env.ORDERS_CHANNEL_ID || '').trim(),
  WEBAPP_URL: String(process.env.WEBAPP_URL || '')
    .trim()
    .replace(/\/+$/, ''),
  ADMIN_SECRET: String(process.env.ADMIN_SECRET || '').trim(),
};
