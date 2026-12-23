import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const next = require.resolve('next/dist/bin/next');
const port = process.env.PORT || '5173';
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const frontendDirectory = fileURLToPath(new URL('..', import.meta.url));
const server = spawn(process.execPath, [next, 'start', '-H', host, '-p', port], { cwd: frontendDirectory, stdio: 'inherit' });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
server.on('error', error => { console.error(error); process.exit(1); });
server.on('exit', code => process.exit(code ?? 1));
