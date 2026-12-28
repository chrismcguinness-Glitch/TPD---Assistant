// ==UserScript==
// @name         Touch2Success TPD SOP Assistant
// @namespace    foodhub-ops/tpd-sop
// @version      1.0.0
// @description  Floating SOP Q&A and handbook reader on internal team pages.
// @icon         https://raw.githubusercontent.com/chrismcguinness-Glitch/TPD---Assistant/main/tpd-sop-assistant/public/icons/icon-180.png
// @updateURL    https://raw.githubusercontent.com/chrismcguinness-Glitch/TPD---Assistant/main/tpd-sop-assistant/tampermonkey/tpd-sop-widget.user.js
// @downloadURL  https://raw.githubusercontent.com/chrismcguinness-Glitch/TPD---Assistant/main/tpd-sop-assistant/tampermonkey/tpd-sop-widget.user.js
// @match        http://*/*
// @match        https://*/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      eptmgnorofbdelteorqs.supabase.co
// ==/UserScript==

(() => {
  'use strict';
  // Replace these two placeholders before distributing this userscript.
  const SUPABASE_URL = 'https://eptmgnorofbdelteorqs.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_nGrzpFxA0ekqB6wkTNr9wA_0GfiFmc9';
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:22px;bottom:22px';
  document.documentElement.append(host);
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `<style>
    *{box-sizing:border-box}button,input{font:inherit}#bubble{width:56px;height:56px;border:0;border-radius:50%;background:#286878;color:white;font:bold 17px Arial;box-shadow:0 5px 24px #142d2870;cursor:pointer}#bubble span{display:block;font-size:9px;margin-top:1px;letter-spacing:.05em}#panel{display:none;position:fixed;right:22px;bottom:90px;width:min(390px,calc(100vw - 32px));height:min(590px,calc(100vh - 125px));background:#f7f9f6;border:1px solid #dce5df;border-radius:15px;box-shadow:0 15px 55px #142d2850;overflow:hidden;color:#202625;font:13px Arial,sans-serif}#panel.open{display:flex;flex-direction:column}.bar{height:56px;background:white;border-bottom:1px solid #e4e8e5;padding:0 14px;display:flex;align-items:center;justify-content:space-between}.bar strong{font-size:12px;letter-spacing:.06em}.bar button,.tabs button{border:0;background:none;color:#286878;cursor:pointer}.body{overflow:auto;padding:15px;flex:1}.tabs{display:flex;gap:7px;margin-bottom:13px}.tabs button{border:1px solid #dce5df;border-radius:20px;padding:7px 11px;color:#53625a;font-size:11px}.tabs button.on{background:#286878;color:white;border-color:#286878}.askrow{display:flex;gap:7px}.askrow input,.codebox input{min-width:0;flex:1;height:41px;border:1px solid #dce5df;border-radius:7px;padding:0 10px;background:white}.go,.codebox button{border:0;border-radius:7px;background:#286878;color:white;font-weight:bold;padding:0 12px;cursor:pointer}.small{color:#6d7872;font-size:11px;line-height:1.5}.result{margin-top:13px;padding-top:12px;border-top:1px solid #e1e7e2;font-size:12px;line-height:1.6}.result ol{padding-left:19px}.cite,.topic{display:block;border:0;background:#e5f3ed;border-radius:5px;color:#286878;padding:7px 8px;text-align:left;margin:5px 0;cursor:pointer;font-size:10px;width:100%}.book h3{font-size:13px;margin:8px 0}.book .topic{background:white;border:1px solid #e4e8e5;color:#34483d;font-size:11px}.pager{display:flex;align-items:center;justify-content:space-between;margin:8px 0}.pager button{border:1px solid #dce5df;border-radius:5px;background:white;color:#286878;padding:6px 9px;cursor:pointer}.page{white-space:pre-wrap;font:11px/1.55 Arial;color:#47514c;background:white;padding:11px;border-radius:6px;max-height:260px;overflow:auto}.codebox{padding:14px;background:white;border:1px solid #dce5df;border-radius:9px}.codebox input{width:100%;margin:9px 0}.codebox button{height:37px;width:100%}.status{font-size:11px;color:#a04b31;margin-top:9px}
  </style>
  <button id="bubble" title="TPD SOP assistant">T2S<span>TPD GUIDE</span></button>
  <section id="panel"><header class="bar"><strong>TOUCH2SUCCESS · TPD GUIDE</strong><div><button id="lock" title="Change access code">CODE</button> <button id="close" title="Close">✕</button></div></header><div class="body" id="body"></div></section>`;
  const $ = s => root.querySelector(s);
  const panel=$('#panel'), body=$('#body');
  $('#bubble').onclick=()=>{panel.classList.toggle('open');render()};$('#close').onclick=()=>panel.classList.remove('open');
  $('#lock').onclick=()=>{GM_deleteValue('tpd_team_code');render()};
  function req(path,data){return new Promise((resolve,reject)=>GM_xmlhttpRequest({method:'POST',url:`${SUPABASE_URL}/functions/v1/${path}`,headers:{'Content-Type':'application/json','apikey':SUPABASE_PUBLISHABLE_KEY,'x-sop-access-code':GM_getValue('tpd_team_code','')},data:JSON.stringify(data),onload:r=>{let j={};try{j=JSON.parse(r.responseText)}catch{};if(r.status>=200&&r.status<300)resolve(j);else reject(Error(j.error||`SOP service returned ${r.status}`))},onerror:()=>reject(Error('Could not reach SOP service.'))}))}
  function safe(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function render(){if(!GM_getValue('tpd_team_code','')){body.innerHTML=`<div class="codebox"><strong>Team access</strong><p class="small">Enter the shared TPD SOP access code.</p><input id="code" type="password" autocomplete="off"><button id="save">Continue →</button><div class="status" id="err"></div></div>`;$('#save').onclick=async()=>{GM_setValue('tpd_team_code',$('#code').value);try{await req('sop-reader',{action:'list'});render()}catch(e){GM_deleteValue('tpd_team_code');$('#err').textContent=e.message}};return}body.innerHTML=`<div class="tabs"><button class="on" data-tab="ask">Ask a question</button><button data-tab="book">Read the SOP</button></div><div id="pane"></div>`;root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x===b));b.dataset.tab==='ask'?askView():bookView()});askView()}
  function askView(){const pane=$('#pane');pane.innerHTML=`<p class="small">Searches the published SOP text and links to source pages.</p><form class="askrow" id="ask"><input id="q" placeholder="Ask about a TPD process…" required><button class="go">Ask</button></form><div id="out"></div>`;$('#ask').onsubmit=async e=>{e.preventDefault();$('#out').innerHTML='<p class="small">Searching…</p>';try{const d=await req('ask-sop',{question:$('#q').value});$('#out').innerHTML=`<div class="result"><strong>Matching SOP passages</strong><p>${safe(d.answer)}</p>${d.steps?.length?`<ol>${d.steps.map(x=>`<li>${safe(x)}</li>`).join('')}</ol>`:''}${(d.citations||[]).map(c=>`<button class="cite" data-id="${c.document_id}" data-page="${c.page}">${safe(c.part.toUpperCase())} · ${safe(c.section)} · page ${c.page} · v${safe(c.version)} ↗</button>`).join('')}</div>`;root.querySelectorAll('.cite').forEach(b=>b.onclick=()=>pageView(b.dataset.id,+b.dataset.page))}catch(err){$('#out').innerHTML=`<div class="status">${safe(err.message)}</div>`}}}
  async function bookView(){const pane=$('#pane');pane.innerHTML='<p class="small">Loading the current handbook…</p>';try{const [d,s]=await Promise.all([req('sop-reader',{action:'list'}),req('sop-reader',{action:'sections'})]);pane.innerHTML='<div class="book"></div>';const b=pane.firstElementChild;for(const doc of d.documents||[]){b.insertAdjacentHTML('beforeend',`<h3>${safe(doc.part.toUpperCase())} · v${safe(doc.version)}</h3>`);for(const sec of (s.sections||[]).filter(x=>x.document_id===doc.id)){const x=document.createElement('button');x.className='topic';x.textContent=`${sec.title} · page ${sec.page}`;x.onclick=()=>pageView(doc.id,sec.page);b.append(x)}}}catch(e){pane.innerHTML=`<div class="status">${safe(e.message)}</div>`}}
  async function pageView(id,n){const pane=$('#pane');pane.innerHTML='<p class="small">Loading page…</p>';try{const d=await req('sop-reader',{action:'page',document_id:id,page:n});pane.innerHTML=`<div class="book"><button class="topic" id="back">← Back to contents</button><h3>${safe(d.document.part.toUpperCase())} · v${safe(d.document.version)} · page ${d.page}</h3><div class="pager"><button id="prev" ${n<=1?'disabled':''}>←</button><span class="small">${n} / ${d.total_pages}</span><button id="next" ${n>=d.total_pages?'disabled':''}>→</button></div><div class="page">${safe(d.text)}</div><p><a href="${safe(d.pdf_url)}" target="_blank" rel="noopener" style="color:#286878;font-size:11px">Open original PDF ↗</a></p></div>`;$('#back').onclick=bookView;$('#prev').onclick=()=>pageView(id,n-1);$('#next').onclick=()=>pageView(id,n+1)}catch(e){pane.innerHTML=`<div class="status">${safe(e.message)}</div>`}}
  function askViewDefault(){askView()}
  render();
})();
