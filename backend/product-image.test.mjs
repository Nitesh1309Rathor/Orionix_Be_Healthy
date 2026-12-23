import test from 'node:test';
import assert from 'node:assert/strict';
import { imageExtension, uploadProductImage } from './dist/controller/product-image.controller.js';

test('accepts supported image signatures only with matching MIME types', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const webp = Buffer.from('RIFF0000WEBP');
  assert.equal(imageExtension(jpeg, 'image/jpeg'), 'jpg');
  assert.equal(imageExtension(png, 'image/png'), 'png');
  assert.equal(imageExtension(webp, 'image/webp'), 'webp');
  assert.equal(imageExtension(png, 'image/jpeg'), null);
  assert.equal(imageExtension(Buffer.from('<svg></svg>'), 'image/svg+xml'), null);
  assert.equal(imageExtension(Buffer.alloc(0), 'image/png'), null);
});

test('uploads to the configured bucket and returns only a public URL', async (t) => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_STORAGE_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_STORAGE_KEY = 'test-server-key';
  t.after(() => {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_STORAGE_KEY;
    else process.env.SUPABASE_STORAGE_KEY = previousKey;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/product-images\/[\w-]+\.png$/);
    assert.equal(options.headers.apikey, 'test-server-key');
    return { ok: true };
  });
  let status, body, error;
  const response = { status(value) { status = value; return this; }, json(value) { body = value; return this; } };
  const request = { get: () => 'image/png', body: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) };
  await uploadProductImage(request, response, (value) => { error = value; });
  assert.equal(error, undefined);
  assert.equal(status, 201);
  assert.match(body.url, /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/product-images\/[\w-]+\.png$/);
  assert.equal(JSON.stringify(body).includes('test-server-key'), false);
});
