import { normalizeModelKey } from '../observability/token-usage-store.ts';
import type { PublicModelStatusEntry, PublicModelStatusState } from '../runtime/model-status.ts';
import { getPublicModelStatus } from '../runtime/model-status.ts';
import type { RuntimeNode } from '../types/node.ts';
import { escapeHtml } from './format.ts';

const STATE_LABEL: Record<PublicModelStatusState, string> = {
  available: 'Available',
  fluctuating: 'Degraded',
  no_recent: 'No recent records',
  no_record: 'No records',
  down: 'Down',
};
const STATE_STYLE: Record<PublicModelStatusState, string> = {
  available: '',
  fluctuating: ' warn',
  no_recent: ' muted',
  no_record: ' muted',
  down: ' down',
};

const STATE_TOOLTIP: Record<PublicModelStatusState, string> = {
  available: 'Successful service evidence within the last 24 hours',
  fluctuating: 'Recently successful, but the current service state is abnormal',
  no_recent: 'No new successful records in the last 24 hours; older successful records exist',
  no_record: 'No successful records within the current model-statistics retention window',
  down: 'All currently known service paths are unavailable',
};

export type DashboardModelStatusEnvelope = {
  observed_at: string;
  models: PublicModelStatusEntry[];
};

export function filterDashboardModelStatus(status: DashboardModelStatusEnvelope, raw: unknown): DashboardModelStatusEnvelope {
  const configured = typeof raw === 'string' ? raw.trim() : '';
  if (!configured) return status;

  const requested: string[] = [];
  for (const token of configured.split(',')) {
    const key = normalizeModelKey(token);
    if (key) requested.push(key);
  }
  if (!requested.length) return status;

  const byKey = new Map<string, PublicModelStatusEntry>();
  for (const model of status.models || []) {
    const key = normalizeModelKey(model.id);
    if (key && !byKey.has(key)) byKey.set(key, model);
  }

  const seen = new Set<string>();
  const models: PublicModelStatusEntry[] = [];
  for (const key of requested) {
    if (seen.has(key)) continue;
    seen.add(key);
    const model = byKey.get(key);
    if (model) models.push(model);
  }

  return { ...status, models };
}

export function publicModelStatus(
  nodes: ReadonlyArray<RuntimeNode>,
  env: Record<string, unknown> | null | undefined,
  evidence: ReadonlySet<string> = new Set(),
  now: number = Date.now(),
  historicalEvidence: ReadonlySet<string> = new Set(),
): DashboardModelStatusEnvelope {
  const status = getPublicModelStatus(nodes, env, evidence, now, historicalEvidence);
  return filterDashboardModelStatus(status, env?.AIG_DASHBOARD_MODELS);
}

function modelStatusRows(status: { models?: PublicModelStatusEntry[] } | null | undefined): PublicModelStatusEntry[] {
  if (!status || !Array.isArray(status.models)) return [];
  return status.models;
}

export type TtftEntry = {
  available?: boolean;
  p50?: number | null;
  p95?: number | null;
  sampleCount?: number;
  p50Insufficient?: boolean;
  p95Insufficient?: boolean;
};

export function ensureModelTtftContainers(
  ttft: Map<string, TtftEntry> | null | undefined,
  models: PublicModelStatusEntry[] | { models?: PublicModelStatusEntry[] } | null | undefined,
): Map<string, TtftEntry> {
  const map = ttft instanceof Map ? ttft : new Map<string, TtftEntry>();
  const rows: PublicModelStatusEntry[] = Array.isArray(models)
    ? models
    : Array.isArray((models as { models?: PublicModelStatusEntry[] })?.models)
      ? (models as { models: PublicModelStatusEntry[] }).models
      : [];
  for (const m of rows) {
    const key = normalizeModelKey(m?.id);
    if (!key || map.has(key)) continue;
    map.set(key, { available: true, p50: null, p95: null, sampleCount: 0, p50Insufficient: true, p95Insufficient: true });
  }
  return map;
}

function fmtTtftInterval(bucketUpperBoundMs: number): string {
  if (!Number.isFinite(bucketUpperBoundMs)) return '≥10s';
  if (bucketUpperBoundMs < 1000) return `≤${bucketUpperBoundMs}ms`;
  const sec = bucketUpperBoundMs / 1000;
  return `≤${Number.isInteger(sec) ? sec : sec.toFixed(1)}s`;
}

export function fmtModelTtft(modelTtft: TtftEntry | null | undefined): {
  p50: string;
  p95: string;
  samples: number;
  noSamples: boolean;
  p50Insufficient: boolean;
  p95Insufficient: boolean;
} {
  if (!modelTtft || modelTtft.available === false) {
    return { p50: '--', p95: '--', samples: 0, noSamples: true, p50Insufficient: true, p95Insufficient: true };
  }
  const samples = modelTtft.sampleCount ?? 0;
  const p50Insuff = modelTtft.p50Insufficient === true;
  const p95Insuff = modelTtft.p95Insufficient === true;
  const p50 = p50Insuff || modelTtft.p50 == null ? '--' : fmtTtftInterval(modelTtft.p50);
  const p95 = p95Insuff || modelTtft.p95 == null ? '--' : fmtTtftInterval(modelTtft.p95);
  return { p50, p95, samples, noSamples: samples === 0, p50Insufficient: p50Insuff, p95Insufficient: p95Insuff };
}

function renderModelRow(m: PublicModelStatusEntry, ttft: Map<string, TtftEntry> | null | undefined): string {
  const state = STATE_LABEL[m.status] || 'No records';
  const stateTooltip = STATE_TOOLTIP[m.status] || STATE_TOOLTIP.no_record;
  const style = STATE_STYLE[m.status] ?? ' down';
  const t = fmtModelTtft(ttft?.get?.(normalizeModelKey(m.id)));
  const samplesText = t.noSamples ? '--' : String(t.samples);
  let p50Title = 'P50: TTFT 50th percentile of successful requests in the last 24 hours';
  let p95Title = 'P95: TTFT 95th percentile of successful requests in the last 24 hours';
  let sampleTitle = 'TTFT samples for successful requests in the last 24 hours';
  if (t.p50Insufficient) p50Title = 'P50 insufficient samples (≥5 required)';
  if (t.p95Insufficient) p95Title = 'P95 insufficient samples (≥20 required)';
  if (t.noSamples) sampleTitle = 'No TTFT samples yet';
  if (!ttft) p50Title = p95Title = sampleTitle = 'TTFT statistics unavailable';
  return `<div class="model-row">
    <div class="mr-name" title="${escapeHtml(stateTooltip)}">${escapeHtml(m.id)}</div>
    <div class="mr-status-cell" title="${escapeHtml(stateTooltip)}">
      <span class="mr-dot${style}"></span>
      <span class="mr-status">${state}</span>
    </div>
    <div class="mr-p50-val" title="${escapeHtml(p50Title)}">${t.p50}</div>
    <div class="mr-p95-val" title="${escapeHtml(p95Title)}">${t.p95}</div>
    <div class="mr-samples" title="${escapeHtml(sampleTitle)}">${samplesText}</div>
  </div>`;
}

function renderModelBlock(title: string, models: PublicModelStatusEntry[], ttft: Map<string, TtftEntry> | null | undefined): string {
  if (!models.length) return '';
  const rows = models.map((m) => renderModelRow(m, ttft)).join('');
  return `<div class="status-panel">
    <div class="status-panel-head">
      <div class="status-panel-title">${escapeHtml(title)}</div>
      <div class="status-panel-note">Service status · TTFT (24h)</div>
    </div>
    <div class="model-table-head">
      <span>Model</span><span>Status</span><span>P50</span><span>P95</span><span>Samples</span>
    </div>
    <div class="status-grid-inner">${rows}</div>
  </div>`;
}

export function renderModels(
  status: { models?: PublicModelStatusEntry[] } | null | undefined,
  ttft: Map<string, TtftEntry> | null | undefined,
): { html: string } {
  const allModels = modelStatusRows(status);
  const general = allModels.filter((m) => !normalizeModelKey(m.id).startsWith('code-'));
  const code = allModels.filter((m) => normalizeModelKey(m.id).startsWith('code-'));
  const html = `<div class="status-grid">${renderModelBlock('General models', general, ttft)}${renderModelBlock('Coding models', code, ttft)}</div>`;
  return { html };
}
