import type { GatewayEnv } from '../../packages/contracts/runtime.ts';
import { createAdminStore } from '../config/access-key-store.ts';
import { KEY_GROUPS } from '../config/access-keys.ts';
import { getBool } from '../config/env.ts';
import { BodyAdmissionBudgetError, BodyTooLargeError, readBodyTextWithLimit } from '../protocol/http.ts';
import { adminConstantTimeEquals } from '../utils/admin-auth.ts';
import { adminPage } from './page.ts';
import { changeProvider, providerCatalog, providersEnabled } from './providers.ts';

function reply(status: number, value: unknown = {}) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

async function changeKey(env: GatewayEnv, form: URLSearchParams) {
  const store = createAdminStore(env);
  const id = form.get('id') ?? '';
  const action = form.get('action');
  if (action === 'delete') return id ? store.remove(id) : false;
  if ((action === 'update') !== Boolean(id)) return false;
  const label = form.get('label')?.trim() ?? '';
  const group = form.get('group') ?? '';
  const models = [
    ...new Set(
      (form.get('models') ?? '')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
    ),
  ];
  if (!label || label.length > 100 || !KEY_GROUPS.includes(group) || !form.has('models') || models.includes('*')) return false;
  return store.save({
    key_id: id,
    label,
    group,
    models: models.join(','),
    allow_all: Number(form.has('allow_all')),
    revoked: Number(!form.has('enabled')),
  });
}

export async function handleAdminRequest(request: Request, env: GatewayEnv, adminKey: string, pathname: string, observe?: (size: number) => boolean) {
  if (pathname === '/admin' && request.method === 'GET') return adminPage(request);
  if (pathname !== '/admin/keys' && pathname !== '/admin/providers') return reply(404);
  const presented = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!presented || !(await adminConstantTimeEquals(presented, adminKey))) return reply(401);
  const isKey = pathname === '/admin/keys';
  if (isKey && !getBool(env, 'AIG_ADMIN_KEYS_ENABLED', true)) return reply(403);
  try {
    if (request.method === 'GET') {
      if (isKey) return reply(200, { rows: await createAdminStore(env).list(), editable: true });
      const routes = await providerCatalog(env);
      return reply(200, { rows: [...routes.values()], editable: providersEnabled(env) });
    }
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return reply(403);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return reply(415);
    const form = new URLSearchParams(await readBodyTextWithLimit(request, 32768, observe));
    if (!['add', 'update', 'delete'].includes(form.get('action') ?? '')) return reply(400);
    const result = isKey ? await changeKey(env, form) : await changeProvider(env, form);
    if (result === null) return reply(409);
    return result === false ? reply(400) : reply(200, result);
  } catch (error) {
    if (error instanceof BodyTooLargeError || error instanceof BodyAdmissionBudgetError) return reply(413);
    return reply(503);
  }
}
