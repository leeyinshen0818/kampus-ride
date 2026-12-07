// Point a (dev) bot at PUBLIC_URL: webhook, /start command, menu button.
// Reads BOT_TOKEN, PUBLIC_URL, WEBHOOK_SECRET from .dev.vars; real env vars take precedence.
// Usage: npm run bot:setup
import { existsSync, readFileSync } from 'node:fs';

function readDevVars(path = '.dev.vars') {
  if (!existsSync(path)) return {};
  const vars = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return vars;
}

const env = { ...readDevVars(), ...process.env };
const { BOT_TOKEN, PUBLIC_URL, WEBHOOK_SECRET } = env;

const missing = ['BOT_TOKEN', 'PUBLIC_URL', 'WEBHOOK_SECRET'].filter((k) => !env[k]);
if (missing.length) {
  console.error(`Missing ${missing.join(', ')} (set them in .dev.vars or the environment).`);
  process.exit(1);
}
if (!PUBLIC_URL.startsWith('https://')) {
  console.error('PUBLIC_URL must be https:// (Telegram requires it).');
  process.exit(1);
}
const base = PUBLIC_URL.replace(/\/+$/, '');

async function call(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  console.log(`${data.ok ? '✔' : '✘'} ${method}${data.ok ? '' : `: ${data.description}`}`);
  if (!data.ok) process.exitCode = 1;
  return data;
}

await call('setWebhook', {
  url: `${base}/bot`,
  secret_token: WEBHOOK_SECRET,
  allowed_updates: ['message'],
  drop_pending_updates: true,
});
await call('setMyCommands', { commands: [{ command: 'start', description: 'Open Kampus Ride' }] });
await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open', web_app: { url: base } } });
console.log(`Webhook → ${base}/bot`);
