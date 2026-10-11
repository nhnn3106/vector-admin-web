import { spawn } from 'node:child_process';
import process from 'node:process';

const [surface, command] = process.argv.slice(2);
if (!['admin', 'business'].includes(surface) || !['dev', 'build', 'start'].includes(command)) {
  console.error('Usage: node scripts/surface.mjs <admin|business> <dev|build|start>');
  process.exit(2);
}

const port = surface === 'admin' ? '3000' : '3001';
const args = [command];
if (command !== 'build') {
  args.push('-H', '0.0.0.0', '-p', port);
}

const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', ...args], {
  stdio: 'inherit',
  env: { ...process.env, VECTOR_WEB_SURFACE: surface },
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
