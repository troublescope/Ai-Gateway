import { KEY_GROUPS } from '../config/access-keys.ts';
import { htmlResponse } from '../protocol/http.ts';
import { messages } from './messages.ts';

export function adminPage(request: Request) {
  const lang = request.headers.get('accept-language')?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US';
  const t = messages[lang];
  const nonce = crypto.randomUUID();
  return htmlResponse(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.title}</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:0 5vw 5rem;max-width:74rem;color:#152f30;background:#f6f8f6;font:1rem/1.5 system-ui,sans-serif;accent-color:#006553}
[hidden]{display:none!important}header,nav,article,.bar{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
header{padding:1.2rem 0;border-bottom:1px solid #cbd7d4;justify-content:space-between}h1{font-size:1.1rem;letter-spacing:-.02em}h2{font-size:1.6rem;margin:0 auto 0 0}
nav{margin:2rem 0}button,input,select,textarea{font:inherit;color:inherit;min-height:48px;border:1px solid #819492;background:white;border-radius:.5rem;padding:.65rem .9rem}
button{cursor:pointer;font-weight:600;transition:background .15s}button:hover{background:#e2eeeb}button:focus-visible,:focus-visible{outline:3px solid #1378b3;outline-offset:3px}
button[type=submit],[aria-pressed=true],#add{color:white;background:#006553;border-color:#006553}button:disabled{opacity:.6;cursor:wait}
#login,dialog{background:white;color:inherit;border:1px solid #cad6d3;border-radius:1rem;width:min(100%,31rem);padding:clamp(1rem,4vw,2rem)}#login{margin:12vh auto 0}dialog::backdrop{background:#0c222789}
label{display:block;margin:1rem 0;font-weight:550}input:not([type=checkbox]),textarea,select{width:100%;display:block;margin-top:.3rem;font-weight:400}input[type=checkbox]{width:1.2rem;min-height:1.2rem;vertical-align:middle}
p,small{color:#506361;display:block;overflow-wrap:anywhere}article{border-top:1px solid #cad6d3;padding:1rem 0}article div{flex:1 1 16rem;overflow-wrap:anywhere}article span{font-size:.88rem;font-weight:600;color:#006553}.paused{color:#88541b}.danger,[role=alert]{color:#a32c1c}
aside{background:#d9efe7;border-radius:.7rem;padding:1rem;margin:1rem 0}code{display:block;overflow-wrap:anywhere;user-select:all;margin:1rem 0}#notice{font-weight:600}
</style></head><body><header><h1>${t.title}</h1><button id="logout" hidden>${t.logout}</button></header>
<main><form id="login" method="post" action="/admin" aria-labelledby="loginTitle"><h2 id="loginTitle">${t.login}</h2>
<label>${t.secret}<input name="secret" type="password" autocomplete="current-password" required></label><p>${t.signInHint}</p><button type="submit">${t.login}</button></form>
<p id="notice" role="status"></p><section id="panel" hidden><nav><button id="providers">${t.providers}</button><button id="keys">${t.keys}</button><button id="refresh">${t.refresh}</button></nav>
<aside hidden id="issued">${t.once}<code id="value"></code><button id="dismiss">${t.dismiss}</button></aside>
<div class="bar"><h2 id="heading"></h2><button id="add"></button></div><p id="help"></p><div id="rows"></div></section></main>
<dialog aria-labelledby="title" id="dialog"><form method="post" action="/admin" id="editor"><h2 id="title"></h2>
<div id="providerFields"><label>${t.id}<input name="id" pattern="[a-z0-9][a-z0-9\\-]{0,63}" required></label>
<label>${t.provider}<input name="provider" required></label><label>${t.url}<input name="base_url" type="url" required></label>
<label>${t.tier}<select name="tier"><option>1</option><option>2</option></select></label>
<label>${t.priority}<input name="priority" type="number" min="0" value="100" required></label>
<label>${t.maps}<textarea name="models" rows="4" required spellcheck="false"></textarea></label></div>
<div id="keyFields"><input type="hidden" name="id"><label>${t.label}<input name="label" maxlength="100" required></label>
<label>${t.group}<select name="group">${KEY_GROUPS.map((g) => `<option>${g}</option>`).join('')}</select></label>
<label>${t.models}<input name="models" spellcheck="false"></label><label><input type="checkbox" name="allow_all"> ${t.all}</label></div>
<label><input type="checkbox" name="enabled" checked> ${t.enabled}</label><p role="alert" id="problem"></p>
<div class="bar"><button type="submit">${t.save}</button><button type="button" id="cancel">${t.cancel}</button></div></form></dialog>
<script nonce="${nonce}">
const t=${JSON.stringify(t)}, $=id=>document.getElementById(id);
let token='', tab='providers', busy=false;
const notice=$('notice'), editor=$('editor'), dialog=$('dialog');
function clearKey(){ $('value').textContent=''; $('issued').hidden=true }
function signOut(){ token=''; clearKey(); $('login').reset(); $('login').hidden=false; $('panel').hidden=$('logout').hidden=true; $('rows').replaceChildren(); notice.textContent=''; dialog.close(); editor.reset() }
$('logout').onclick=signOut; $('dismiss').onclick=clearKey; $('cancel').onclick=()=>dialog.close();
window.addEventListener('pagehide',signOut);
async function api(body){
  const response=await fetch('/admin/'+tab,{method:body?'POST':'GET',body,headers:{Authorization:'Bearer '+token},redirect:'error'});
  if(!response.ok){ if(response.status===401) signOut(); throw ({400:t.invalid,401:t.denied,403:t.disabled,409:t.conflict,413:t.invalid})[response.status]||t.error }
  return response.json();
}
async function run(work){
  if(busy)return;
  busy=true; notice.textContent=t.loading; $('problem').textContent='';
  document.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{await work()}catch(e){notice.textContent='';(dialog.open?$('problem'):notice).textContent=typeof e==='string'?e:t.error}
  finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}
}
function edit(row){
  editor.reset(); const keys=tab==='keys';
  for(const name of ['keyFields','providerFields']){
    const block=$(name); block.hidden=(name==='keyFields')!==keys;
    block.querySelectorAll('input,textarea,select').forEach(field=>field.disabled=block.hidden);
  }
  const fields=keys?$('keyFields'):$('providerFields');
  const values=keys?{...row,id:row?.key_id}:{...row?.node,tier:row?.tier,models:row&&Object.entries(row.node.models).map(pair=>pair.join('=')).join('\\n')};
  for(const input of fields.querySelectorAll('[name]')){
    if(input.name==='id')input.readOnly=!!row;
    if(input.type==='checkbox')input.checked=!!values[input.name];
    else if(values[input.name]!=null)input.value=values[input.name];
  }
  editor.elements.enabled.checked=keys?!row?.revoked:row?.state!=='paused';
  editor.dataset.action=row?'update':'add'; $('title').textContent=row?t.edit:$('add').textContent;
  $('problem').textContent=''; dialog.showModal();
}
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
async function load(message=''){
  const {rows,editable}=await api(); const keys=tab==='keys';
  $('login').hidden=true; $('panel').hidden=$('logout').hidden=false;
  for(const name of ['keys','providers'])$(name).setAttribute('aria-pressed',String(name===tab));
  $('heading').textContent=t[tab]+' ('+rows.length+')'; $('help').textContent=keys?t.access:editable?t.routing:t.readOnly;
  $('add').hidden=!editable; $('add').textContent=keys?t.create:t.add; $('rows').replaceChildren();
  if(!rows.length)$('rows').textContent=t.empty;
  for(const row of rows){
    const id=keys?row.key_id:row.node.id, name=keys?row.label:id, active=keys?!row.revoked:row.state==='active';
    const article=document.createElement('article'), info=document.createElement('div');
    info.append(element('strong',name),element('small',keys?row.group+' · '+(row.allow_all?t.all:row.models||t.none):[row.node.provider,t.tier+' '+row.tier,row.node.base_url].join(' · ')));
    const status=element('span',active?t.active:t.paused);if(!active)status.className='paused';article.append(info,status);
    if(editable){const update=element('button',t.edit),remove=element('button',t.remove);remove.className='danger';
      update.onclick=()=>edit(row);remove.onclick=()=>{if(confirm(t.confirm+' '+name))run(async()=>{await api(new URLSearchParams({id,action:'delete'}));clearKey();await load(t.deleted)})};
      article.append(update,remove)}
    $('rows').append(article);
  }
  notice.textContent=message;
}
$('login').onsubmit=e=>{e.preventDefault();token=$('login').elements.secret.value.trim();$('login').reset();run(()=>load())};
for(const name of ['providers','keys'])$(name).onclick=()=>run(async()=>{clearKey();tab=name;$('rows').replaceChildren();$('add').hidden=true;$('heading').textContent=t[name];$('help').textContent='';await load()});
$('refresh').onclick=()=>run(()=>load());$('add').onclick=()=>edit();
editor.onsubmit=e=>{e.preventDefault();run(async()=>{
  const body=new URLSearchParams(new FormData(editor));body.set('action',editor.dataset.action);
  const result=await api(body);dialog.close();clearKey();
  if(result.key){$('issued').hidden=false;$('value').textContent=result.key}
  await load(t.saved);
})};
</script></body></html>`,
    { nonce, allowSelfConnect: true },
  );
}
