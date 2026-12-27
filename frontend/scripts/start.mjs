import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import next from 'next';

const port = Number(process.env.PORT || 5173);
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const directory = fileURLToPath(new URL('..', import.meta.url));
const app = next({ dev: false, dir: directory, hostname: host, port });
const handle = app.getRequestHandler();

// Listen in this process so the hosting platform can detect the HTTP server.
let ready;
const server = createServer(async (request, response) => {
  try {
    await ready;
    await handle(request, response);
  } catch (error) {
    console.error(error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  }
});

server.listen(port, host, () => {
  console.log(`Frontend listening on ${host}:${port}`);
  ready = app.prepare();
  ready.catch(error => {
    console.error('Failed to prepare frontend', error);
    server.close(() => process.exit(1));
  });
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
