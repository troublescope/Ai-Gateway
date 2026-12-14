import { getBool } from '../../packages/config-core/env.ts';
import { loadGatewayConfig, TIER_SHARD_PATTERN } from '../../packages/config-core/nodes.ts';
import type { GatewayEnv } from '../../packages/contracts/runtime.ts';

type Provider = { id: string; provider: string; base_url: string; priority: number; models: Record<string, string> };
type Route = { node: Provider; tier: number; state: 'active' | 'paused' | 'removed' };

export function providersEnabled(env: GatewayEnv) {
  return getBool(env, 'AIG_ADMIN_PROVIDERS_ENABLED');
}

function configured(env: GatewayEnv) {
  const routes = new Map<string, Route>();
  for (const node of loadGatewayConfig(env).nodes) {
    const { id, provider, baseUrl, priority, models } = node;
    routes.set(id, { node: { id, provider, base_url: baseUrl, priority, models }, tier: node.tier === 'tier-1' ? 1 : 2, state: 'active' });
  }
  return routes;
}

async function overrides(env: GatewayEnv) {
  const result = await env.TOKEN_STATS_DB?.prepare('SELECT node_id, tier, config, state FROM provider_routes').all<{
    node_id: string;
    tier: number;
    config: string;
    state: Route['state'];
  }>();
  if (!result?.success) throw new Error('Provider routes unavailable');
  const routes = new Map<string, Route>();
  for (const row of result.results ?? []) {
    routes.set(row.node_id, { tier: row.tier, node: JSON.parse(row.config), state: row.state });
  }
  return routes;
}

export async function providerCatalog(env: GatewayEnv) {
  const routes = configured(env);
  if (providersEnabled(env)) {
    for (const [id, route] of await overrides(env)) {
      if (route.state === 'removed') routes.delete(id);
      else routes.set(id, route);
    }
  }
  return routes;
}

export async function routingEnv(env: GatewayEnv): Promise<GatewayEnv> {
  const routes = await overrides(env);
  if (!routes.size) return env;
  return applyRoutes(env, routes);
}

function applyRoutes(env: GatewayEnv, routes: Map<string, Route>) {
  const next = { ...env };
  const originals = new Map<string, Provider>();
  const shards = new Map<string, Provider[]>();
  for (const key of Object.keys(env)) {
    if (!TIER_SHARD_PATTERN.test(key)) continue;
    const shard: Provider[] = JSON.parse(String(env[key]));
    shards.set(
      key,
      shard.filter((node) => {
        const id = node.id.trim();
        if (!routes.has(id)) return true;
        originals.set(id, node);
        return false;
      }),
    );
  }
  for (const [id, route] of routes) {
    if (route.state !== 'active') continue;
    const key = `AIG_TIER${route.tier}_NODES_01`;
    const nodes = shards.get(key) ?? [];
    nodes.push({ ...originals.get(id), ...route.node });
    shards.set(key, nodes);
    if (route.node.id !== id) throw new Error('Invalid provider route');
  }
  for (const [key, nodes] of shards) next[key] = JSON.stringify(nodes);
  return next;
}

export async function changeProvider(env: GatewayEnv, form: URLSearchParams) {
  const db = env.TOKEN_STATS_DB;
  if (!db || !providersEnabled(env)) return false;
  const id = form.get('id')?.trim() ?? '';
  const action = form.get('action');
  const current = (await providerCatalog(env)).get(id);
  if ((action === 'add') === Boolean(current)) return null;
  let route: Route;
  if (action === 'delete' && current) {
    if (!configured(env).has(id)) {
      const result = await db.prepare('DELETE FROM provider_routes WHERE node_id=?').bind(id).run();
      return result.meta?.changes === 1 ? {} : null;
    }
    route = { ...current, state: 'removed' };
  } else {
    const tier = Number(form.get('tier'));
    const provider = form.get('provider')?.trim().toLowerCase() ?? '';
    const priority = Number(form.get('priority'));
    const baseUrl = form.get('base_url')?.trim() ?? '';
    const url = URL.canParse(baseUrl) ? new URL(baseUrl) : null;
    if (url?.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return false;
    if (![1, 2].includes(tier) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(provider) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return false;
    if (!form.get('priority') || !Number.isSafeInteger(priority) || priority < 0) return false;
    const models: Record<string, string> = Object.create(null);
    for (const line of (form.get('models') ?? '').trim().split('\n')) {
      const [logical, native, extra] = line.split('=').map((part) => part.trim());
      if (!logical || !native || extra !== undefined || Object.hasOwn(models, logical) || Object.hasOwn(Object.prototype, logical)) return false;
      models[logical] = native;
    }
    const node = { id, provider, priority, base_url: baseUrl, models };
    route = { node, tier, state: form.has('enabled') ? 'active' : 'paused' };
    const routes = await overrides(env);
    routes.set(id, { ...route, state: 'active' });
    if (!loadGatewayConfig(applyRoutes(env, routes)).nodeById?.has(id)) return false;
  }
  const result = await db
    .prepare(`INSERT INTO provider_routes(node_id,tier,config,state) VALUES (?,?,?,?)
    ON CONFLICT(node_id) DO UPDATE SET tier=excluded.tier,config=excluded.config,state=excluded.state`)
    .bind(id, route.tier, JSON.stringify(route.node), route.state)
    .run();
  if (result.meta?.changes !== 1) throw new Error('Provider update failed');
  return {};
}
