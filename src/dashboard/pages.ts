import { loadGatewayConfig } from '../config/nodes.ts';
import { normalizeModelKey } from '../observability/token-usage-store.ts';
import { htmlResponse } from '../protocol/http.ts';
import type { RuntimeNode } from '../types/node.ts';
import type { GatewayEnv } from '../types/runtime.ts';
import { escapeHtml } from './format.ts';
import { ensureModelTtftContainers, publicModelStatus, renderModels } from './model-status-view.ts';
import { quickStartSection } from './quick-start-view.ts';
import { THEME_CSS } from './theme.ts';
import { getCachedDashboardStats, usageSection } from './usage-view.ts';

export { __resetDashboardCacheForTests } from './usage-view.ts';

const FAVICON =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'><path d='M7 37L24 5L41 37Q33 40 24 31Q15 40 7 37Z' fill='none' stroke='%230f5d53' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/></svg>";

function shell({ title, body, nonce }: { title: string; body: string; nonce: string }): string {
  return `<!DOCTYPE html><html lang="en-US"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="AI Gateway — One endpoint. Built for upstream change.">
<title>${escapeHtml(title)}</title><link rel="icon" href="${FAVICON}"><style>${THEME_CSS}</style></head>
<body>

<header>
  <div class="wrap header-row">
    <a class="brand" href="#" aria-label="AI Gateway home">
      <svg class="brand-logo" viewBox="0 -2.6 48 48" aria-hidden="true">
        <path d="M7 37L24 5L41 37Q33 40 24 31Q15 40 7 37Z"
          fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span class="brand-copy">
        <span class="brand-name">AI Gateway</span>
        <span class="brand-slogan">One endpoint. Built for upstream change.</span>
      </span>
    </a>
  </div>
</header>

<main class="main-content">${body}</main>

<footer>
  <div class="wrap footer-row">
    <span>© 2026 DeltaxApp</span>
  </div>
</footer>

<script nonce="${nonce}">(function(){
var root=document.body;
function activateTab(tab,moveFocus){
  var group=tab.closest('.tabs');var scope=group.parentElement;
  var id=tab.getAttribute('data-tab');
  for(var i=0;i<group.children.length;i++){
    var item=group.children[i];var active=item===tab;
    item.classList.toggle('active',active);item.setAttribute('aria-selected',active?'true':'false');
    item.tabIndex=active?0:-1;
  }
  var panes=scope.querySelectorAll(':scope > .pane');
  for(var j=0;j<panes.length;j++){var shown=panes[j].id==='pane-'+id;
    panes[j].classList.toggle('active',shown);panes[j].hidden=!shown;}
  if(moveFocus)tab.focus();
}
root.addEventListener('click',function(e){
  var tab=e.target.closest&&e.target.closest('.tab');
  if(tab){activateTab(tab,false);return;}
  var b=e.target.closest&&e.target.closest('[data-copy]');if(!b)return;
  var label=b.textContent;var t=document.querySelector(b.getAttribute('data-copy'));
  var text=t?t.textContent:'';
  function done(ok){var msgs='Copied|Copy failed'.split('|');b.textContent=msgs[ok?0:1];setTimeout(function(){b.textContent=label;},1400);}
  function fallback(text){var ta=document.createElement('textarea');ta.value=text;
    ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
    var ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(ta);return ok;}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){done(true);},function(){done(fallback(text));});}
  else{done(fallback(text));}
});
root.addEventListener('keydown',function(e){
  var tab=e.target.closest&&e.target.closest('.tab');if(!tab)return;
  var keys=['ArrowLeft','ArrowRight','Home','End'];if(keys.indexOf(e.key)<0)return;
  e.preventDefault();var items=Array.prototype.slice.call(tab.closest('.tabs').children);
  var index=items.indexOf(tab);
  if(e.key==='Home')index=0;else if(e.key==='End')index=items.length-1;
  else index=(index+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;
  activateTab(items[index],true);
});
var tipEl=document.createElement('div');tipEl.className='tooltip';tipEl.setAttribute('role','tooltip');
document.body.appendChild(tipEl);
var tipSel='[data-tooltip]';
function showTip(target){
  var text=target.getAttribute('data-tooltip');if(!text)return;
  tipEl.textContent=text;tipEl.classList.add('show');
  var r=target.getBoundingClientRect();
  var tw=tipEl.offsetWidth,th=tipEl.offsetHeight;
  var left=r.left+r.width/2-tw/2;var top=r.bottom+8;
  if(top+th>window.innerHeight-4)top=r.top-th-8;
  if(top<4)top=4;
  if(left<4)left=4;
  if(left+tw>window.innerWidth-4)left=window.innerWidth-tw-4;
  var section=target.closest('section')||target.closest('.heatmap-wrap');
  if(section){
    var sr=section.getBoundingClientRect();
    if(top<sr.top)top=sr.top+4;
    if(top+th>sr.bottom)top=sr.bottom-th-4;
    if(left<sr.left)left=sr.left+4;
    if(left+tw>window.innerWidth-4)left=window.innerWidth-tw-4;
  }
  tipEl.style.left=left+'px';tipEl.style.top=top+'px';
}
function hideTip(){tipEl.classList.remove('show');tipEl.textContent='';}
root.addEventListener('mouseover',function(e){
  var t=e.target.closest&&e.target.closest(tipSel);if(t)showTip(t);
});
root.addEventListener('mouseout',function(e){
  var t=e.target.closest&&e.target.closest(tipSel);if(t)hideTip();
});
root.addEventListener('focusin',function(e){
  var t=e.target.closest&&e.target.closest(tipSel);if(t)showTip(t);
});
window.addEventListener('scroll',hideTip,{passive:true});
root.addEventListener('focusout',function(e){
  var t=e.target.closest&&e.target.closest(tipSel);if(t)hideTip();
});
})()</script>
</body></html>`;
}

export async function dashboardResponse(request: Request, env: Record<string, unknown>): Promise<Response> {
  const nonce = base64url(crypto.getRandomValues(new Uint8Array(16)));

  const gatewayEnv = env as GatewayEnv;
  try {
    const config = loadGatewayConfig(gatewayEnv);
    const now = Date.now();
    const stats = await getCachedDashboardStats(gatewayEnv, now);
    const recentEvidence = stats.recentEvidence instanceof Set ? stats.recentEvidence : new Set<string>();
    const historicalEvidence = stats.historicalEvidence instanceof Set ? stats.historicalEvidence : new Set<string>();
    const statusNow = typeof stats.observedAt === 'string' ? new Date(stats.observedAt).getTime() : now;
    const nodes: ReadonlyArray<RuntimeNode> = config.nodes || [];
    const models = publicModelStatus(nodes, gatewayEnv, recentEvidence, statusNow, historicalEvidence);
    const configuredPublicUrl = String(gatewayEnv?.AIG_PUBLIC_URL || '').trim();
    const publicOrigin = configuredPublicUrl ? new URL(configuredPublicUrl).origin : new URL(request.url).origin;
    const apiBase = `${publicOrigin}/v1`;

    const officialNames = new Map<string, string>();
    for (const node of config.nodes || []) {
      for (const id of Object.keys(node.models || {})) {
        const key = normalizeModelKey(id);
        if (key && !officialNames.has(key)) officialNames.set(key, id);
      }
    }

    const modelsResult = renderModels(models, stats.ttft ? ensureModelTtftContainers(stats.ttft, models) : null);
    const usageHtml = await usageSection(gatewayEnv, now, stats, officialNames);
    const quickHtml = quickStartSection({ apiBase });

    const body = [
      '<section id="status">',
      '  <div class="wrap">',
      '    <div class="section-head">',
      '      <span class="section-title">Model status</span>',
      '    </div>',
      `    ${modelsResult.html}`,
      '  </div>',
      '</section>',
      usageHtml,
      quickHtml,
    ].join('\n');

    return htmlResponse(shell({ title: 'AI Gateway', body, nonce }), { nonce });
  } catch (e) {
    try {
      console.error('[dashboard] dashboardResponse error:', (e as Error)?.message || e, (e as Error)?.stack || '');
    } catch {}
    const body = `
  <section class="fallback-section">
    <div class="wrap">
      <div class="fallback-card">
        <h1>AI Gateway</h1>
        <p>The service is temporarily unavailable. Please try again later.</p>
      </div>
    </div>
  </section>`;

    return htmlResponse(shell({ title: 'AI Gateway', body, nonce }), { status: 500, nonce });
  }
}

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
