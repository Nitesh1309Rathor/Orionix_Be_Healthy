import app from './app.js';
import { config } from './config/env.js';

const server = app.listen(config.PORT, '127.0.0.1', () => {
  console.log(`API listening on http://127.0.0.1:${config.PORT}`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
