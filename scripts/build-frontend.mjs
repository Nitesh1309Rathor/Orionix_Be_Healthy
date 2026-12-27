import { spawnSync } from 'node:child_process';

if (process.env.BUILD_FRONTEND === 'true') {
  if (!process.env.API_ORIGIN || !process.env.npm_execpath) {
    throw new Error('API_ORIGIN and npm are required to build the frontend.');
  }

  for (const workspace of ['backend', 'frontend']) {
    const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build', '--workspace', workspace], {
      stdio: 'inherit',
      env: process.env,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
