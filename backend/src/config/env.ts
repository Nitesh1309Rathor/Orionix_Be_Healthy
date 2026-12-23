import 'dotenv/config';
import { z } from 'zod';

export const config = z.object({
  FRONTEND_URL: z.string().url().default('http://127.0.0.1:5173'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  DATABASE_URL: z.string().url().refine(value => value.startsWith('postgresql://') || value.startsWith('postgres://'), 'Expected a PostgreSQL URL'),
}).parse(process.env);
