import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import next from 'next';

// Local production runs may use backend/.env. Hostinger injects its own
// environment variables, which loadEnvFile does not overwrite.
const backendEnv = new URL('../../backend/.env', import.meta.url);
if (existsSync(backendEnv)) process.loadEnvFile(backendEnv);
const { default: api } = await import('../../backend/dist/app.js');
const { startShippingWorker } = await import('../../backend/dist/services/shipping.service.js');

const port = Number(process.env.PORT || 5173);
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const directory = fileURLToPath(new URL('..', import.meta.url));
const app = next({ dev: false, dir: directory, hostname: host, port });
const handle = app.getRequestHandler();

// Listen in this process so the hosting platform can detect the HTTP server.
let ready;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      api(request, response);
      return;
    }
    await ready;
    await handle(request, response);
  } catch (error) {
    console.error(error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  }
});

let stopShippingWorker = () => {};
server.listen(port, host, () => {
  console.log(`Frontend listening on ${host}:${port}`);
  console.log('Orionix API mounted at /api on the same server');
  stopShippingWorker = startShippingWorker();
  ready = app.prepare();
  ready.catch(error => {
    console.error('Failed to prepare frontend', error);
    server.close(() => process.exit(1));
  });
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopShippingWorker();
    server.close(() => process.exit(0));
  });
}
