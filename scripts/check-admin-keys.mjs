#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { authorizeCredentials } from '../apps/gateway/policy/auth.ts';
import { routingEnv } from '../src/admin/providers.ts';
import { loadGatewayConfig } from '../src/config/nodes.ts';
import gateway from '../src/index.ts';

const db = new DatabaseSync(':memory:');
const migrations = new URL('../migrations/', import.meta.url);
for (const name of readdirSync(migrations)
  .filter((file) => file.endsWith('.sql'))
  .sort())
  db.exec(readFileSync(new URL(name, migrations), 'utf8'));
const env = {
  AIG_ADMIN_KEY: crypto.randomUUID(),
  AIG_ACCESS_KEY_AIR: crypto.randomUUID(),
  AIG_ACCESS_MODELS_AIR: '*',
  AIG_ADMIN_PROVIDERS_ENABLED: 'true',
  AIG_TIER1_NODES_02: JSON.stringify([
    { id: 'original', provider: 'openai', base_url: 'https://provider.invalid', models: { demo: 'native' }, quota_group: 'shared' },
  ]),
  TOKEN_STATS_DB: {
    batch(statements) {
      return statements.map((statement) => statement.run());
    },
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        all: () => ({ success: true, results: stmt.all() }),
        bind: (...args) => ({ first: () => stmt.get(...args), run: () => ({ success: true, meta: stmt.run(...args) }) }),
      };
    },
  },
};
async function request(path, fields, token = env.AIG_ADMIN_KEY, status = 200) {
  const response = await gateway.fetch(
    new Request(`https://gateway.invalid${path}`, {
      method: fields ? 'POST' : 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: fields ? new URLSearchParams(fields) : undefined,
    }),
    env,
    { waitUntil() {} },
  );
  assert.equal(response.status, status, path);
  return response;
}
const page = await request('/admin', null, null);
assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
const html = await page.text();
assert.ok(!html.includes(env.AIG_ADMIN_KEY));
assert.match(html, /id="editor"/);
await request('/admin/keys', null, null, 401);
await request('/admin/providers', null, null, 401);
const keys = '/admin/keys',
  providers = '/admin/providers';
const input = { label: 'Test', group: 'AIR', models: 'demo', enabled: 'on' };
const { key } = await (await request(keys, { action: 'add', ...input })).json();
assert.ok(key.startsWith('aig_'));
const list = await (await request(keys)).json();
assert.ok(!JSON.stringify(list).includes(key));
const id = list.rows[0].key_id;
const auth = () => authorizeCredentials([key], env);
assert.deepEqual([...(await auth()).allowlist], ['demo']);
await request('/v1/models', null, key);
await request(keys, { action: 'update', id, ...input, allow_all: 'on' });
assert.equal((await auth()).allowAll, true);
await request(keys, { action: 'update', id, group: 'PRO', label: 'Paused', models: 'demo' });
assert.equal((await auth()).authorized, false);
await request(keys, { action: 'update', id, ...input });
assert.equal((await auth()).allowAll, false);
await request(keys, { action: 'delete', id });
assert.equal((await auth()).authorized, false);
await request(keys, { action: 'delete', id }, undefined, 409);
await request(keys, { action: 'update', id, ...input }, undefined, 409);
const provider = { id: 'second', provider: 'openai', base_url: 'https://provider.invalid', models: 'extra=native', priority: '3', tier: '2' };
const models = async () => (await (await request('/v1/models', null, env.AIG_ACCESS_KEY_AIR)).json()).data.map((row) => row.id);
await request(providers, { action: 'add', ...provider, models: 'bad' }, undefined, 400);
await request(providers, { action: 'add', ...provider, enabled: 'on' });
assert.ok((await models()).includes('extra'));
assert.equal(loadGatewayConfig(await routingEnv(env)).tiers[2][0].priority, 3);
const dispatched = [];
env.AIG_INFERENCE_AUTH_KEY = crypto.randomUUID();
env.AIG_INFERENCE_SERVICE = {
  async fetch(req) {
    dispatched.push(req.headers.get('x-aig-node-id'));
    return Response.json(
      {
        id: 'chatcmpl-test',
        object: 'chat.completion',
        model: 'extra',
        choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
      },
      { headers: { 'x-aig-result': 'dispatched' } },
    );
  },
};
const chat = () =>
  gateway.fetch(
    new Request('https://gateway.invalid/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.AIG_ACCESS_KEY_AIR}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'extra', messages: [{ role: 'user', content: 'test' }] }),
    }),
    env,
    { waitUntil() {} },
  );
const delivered = await chat();
assert.equal(delivered.status, 200);
await delivered.text();
assert.deepEqual(dispatched, ['second']);
await request(providers, { action: 'update', ...provider });
assert.equal((await chat()).status, 404);
assert.deepEqual(dispatched, ['second']);
assert.ok(!(await models()).includes('extra'));
await request(providers, { action: 'delete', id: 'second' });
await request(providers, { action: 'update', ...provider, id: 'original', tier: '1', models: 'demo=native', enabled: 'on' });
assert.equal(loadGatewayConfig(await routingEnv(env)).nodes[0].quotaGroup, 'shared');
await request(providers, { action: 'delete', id: 'original' });
assert.equal(loadGatewayConfig(await routingEnv(env)).nodes.length, 0);
assert.equal(loadGatewayConfig(env).nodes.length, 1);
assert.equal((await (await request(providers)).json()).rows.length, 0);
db.close();
console.log('Admin dashboard and routing checks passed.');
