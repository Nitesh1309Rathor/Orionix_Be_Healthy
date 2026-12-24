import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const maxProductImageBytes = 5 * 1024 * 1024;

export function imageExtension(bytes: Buffer, contentType: string): string | null {
  if (contentType === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (contentType === 'image/png' && bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (contentType === 'image/webp' && bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function uploadProductImage(req: Request, res: Response, next: NextFunction) {
  return uploadStoreImage(req, res, next, "");
}

export async function uploadReviewImage(req: Request, res: Response, next: NextFunction) {
  return uploadStoreImage(req, res, next, "reviews/");
}

async function uploadStoreImage(req: Request, res: Response, next: NextFunction, folder: string) {
  const projectUrl = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_STORAGE_KEY;
  if (!projectUrl || !key) return res.status(503).json({ message: 'Image storage is not configured.' });

  let origin: string;
  try {
    const url = new URL(projectUrl);
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error('Invalid storage URL');
    origin = url.origin;
  } catch {
    return res.status(503).json({ message: 'Image storage is not configured.' });
  }

  const contentType = req.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? '';
  const bytes: unknown = req.body;
  if (!Buffer.isBuffer(bytes) || bytes.length > maxProductImageBytes) return res.status(400).json({ message: 'Choose an image up to 5 MB.' });
  const extension = imageExtension(bytes, contentType);
  if (!extension) return res.status(400).json({ message: 'Choose a JPEG, PNG or WebP image.' });

  const path = `product-images/${folder}${randomUUID()}.${extension}`;
  try {
    const response = await fetch(`${origin}/storage/v1/object/${path}`, {
      method: 'POST',
      headers: {
        apikey: key,
        ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
        'Content-Type': contentType,
      },
      body: new Uint8Array(bytes),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) return res.status(502).json({ message: 'Storage rejected the upload. Check the product-images bucket and server credentials.' });
    return res.status(201).json({ url: `${origin}/storage/v1/object/public/${path}` });
  } catch (error) {
    return next(error);
  }
}
