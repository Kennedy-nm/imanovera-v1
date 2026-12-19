// 9b paystack-setup.mjs
// Run once to create your three monthly plans in Paystack:
//   node --env-file=.env.local scripts/paystack-setup.mjs
// It prints three lines to paste into web\.env.local. Running it again will not create duplicates.
import {readFileSync} from 'node:fs';

const key = process.env.PAYSTACK_SECRET_KEY;
if (!key) {
  console.error('PAYSTACK_SECRET_KEY is missing from .env.local');
  process.exit(1);
}
const live = key.startsWith('sk_live');
if (live && !process.argv.includes('--live')) {
  console.error('This is a LIVE key. Add --live to the command if you really want to create live plans.');
  process.exit(1);
}
console.log(live ? 'Mode: LIVE' : 'Mode: test');

// Read the plans from pricing.ts so the prices can never drift apart.
const src = readFileSync(new URL('../src/lib/pricing.ts', import.meta.url), 'utf8');
const block = src.slice(src.indexOf('export const PLANS'), src.indexOf('] as const', src.indexOf('export const PLANS')));
const plans = [...block.matchAll(/id: '(\w+)', name: '([^']+)', priceUsd: (\d+)/g)].map((m) => ({
  id: m[1],
  name: m[2],
  cents: Number(m[3]) * 100,
}));
if (plans.length === 0) {
  console.error('Could not read the plans from src/lib/pricing.ts');
  process.exit(1);
}

async function call(path, init) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json'},
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.status) throw new Error(`Paystack ${res.status}: ${json?.message ?? 'request failed'}`);
  return json.data;
}

const existing = await call('/plan?perPage=200');
const lines = [];
for (const p of plans) {
  const name = `Imanovera ${p.name} (USD monthly)`;
  const found = existing.find((e) => e.name === name && e.amount === p.cents && e.currency === 'USD' && e.interval === 'monthly');
  const plan = found ?? (await call('/plan', {method: 'POST', body: JSON.stringify({name, amount: p.cents, interval: 'monthly', currency: 'USD'})}));
  console.log(`${found ? 'Found' : 'Created'}: ${name} -> ${plan.plan_code}`);
  lines.push(`PAYSTACK_PLAN_${p.id.toUpperCase()}=${plan.plan_code}`);
}
console.log('\nAdd these three lines to web\\.env.local:\n');
console.log(lines.join('\n'));
