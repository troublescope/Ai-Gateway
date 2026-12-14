import type { GatewayEnv } from '../../packages/contracts/runtime.ts';

export type AdminKeyRow = {
  key_id: string;
  label: string;
  group: string;
  allow_all: number;
  models: string;
  revoked: number;
};

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createAdminStore(env: GatewayEnv) {
  const db = env.TOKEN_STATS_DB;
  if (!db) throw new Error('Missing admin database');
  return {
    async list() {
      const result = await db
        .prepare('SELECT key_id, label, group_name AS "group", allow_all, models, revoked FROM access_keys ORDER BY created_at DESC')
        .all<AdminKeyRow>();
      if (!result.success) throw new Error('Key list failed');
      return result.results ?? [];
    },
    async save(row: AdminKeyRow) {
      const now = Date.now();
      const fields = [row.label, row.group, row.allow_all, row.models, row.revoked, now];
      if (row.key_id) {
        const result = await db
          .prepare('UPDATE access_keys SET label=?, group_name=?, allow_all=?, models=?, revoked=?, updated_at=? WHERE key_id=?')
          .bind(...fields, row.key_id)
          .run();
        return result.meta?.changes === 1 ? {} : null;
      }
      const key = `aig_${crypto.randomUUID().replaceAll('-', '')}${crypto.randomUUID().slice(0, 8)}`;
      const result = await db
        .prepare(
          'INSERT INTO access_keys (label,group_name,allow_all,models,revoked,updated_at,key_id,secret_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        )
        .bind(...fields, crypto.randomUUID(), await sha256Hex(key), now)
        .run();
      if (result.meta?.changes !== 1) throw new Error('Key creation failed');
      return { key };
    },
    async remove(id: string) {
      const result = await db.prepare('DELETE FROM access_keys WHERE key_id=?').bind(id).run();
      return result.meta?.changes === 1 ? {} : null;
    },
  };
}

export async function findActiveKeyBySecret(env: GatewayEnv, secret: string) {
  const row = await env.TOKEN_STATS_DB?.prepare('SELECT group_name, allow_all, models FROM access_keys WHERE secret_hash = ? AND revoked = 0')
    .bind(await sha256Hex(secret))
    .first<{ group_name: string; allow_all: number; models: string }>();
  if (!row) return null;
  return { group: row.group_name, allowAll: row.allow_all === 1, models: row.models.split(',').filter(Boolean) };
}
