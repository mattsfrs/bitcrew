// Starts the local server and the web UI together. Pass --demo for the isolated simulation database.
import { spawn } from 'node:child_process';
const demo = process.argv.includes('--demo');
const env = { ...process.env, ...(demo ? { NEXUS_MODE: 'demo' } : {}) };
const opts = { stdio: 'inherit', env, shell: process.platform === 'win32' };
const procs = [
  spawn('npm', ['run', 'dev', '-w', '@nexus/server'], opts),
  spawn('npm', ['run', 'dev', '-w', '@nexus/web'], opts),
];
const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
