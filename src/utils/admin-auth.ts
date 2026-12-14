import type { GatewayEnv } from '../../packages/contracts/runtime.ts';

// Web Crypto constant-time comparison for admin credentials (no secret material in timing side channels).
export async function adminConstantTimeEquals(presented: string, adminKey: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(presented)),
    crypto.subtle.digest('SHA-256', encoder.encode(adminKey)),
  ]);
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  if (left.length !== right.length) return false;
  let result = 0;
  for (let i = 0; i < left.length; i++) result |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return result === 0;
}

export function adminKeyFromEnv(env: GatewayEnv): string {
  return String(env?.AIG_ADMIN_KEY ?? '').trim();
}
