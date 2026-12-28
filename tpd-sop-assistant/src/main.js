import { createClient } from '@supabase/supabase-js';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import './style.css';

GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
const url = import.meta.env.VITE_SUPABASE_URL || 'https://eptmgnorofbdelteorqs.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_nGrzpFxA0ekqB6wkTNr9wA_0GfiFmc9';
const supabase = url && key ? createClient(url,key) : null;
const app=document.querySelector('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let documents=[],sections=[],deferredInstallPrompt=null;

app.innerHTML=`<header class="top"><a class="brand" href="#"><img src="/touch2success-wordmark.png" alt="Touch2Success — Optimising your business"><span class="brand-context">TPD Operations Guide</span></a><nav class="topnav" aria-label="Primary"><button class="textbtn" id="nav-home">Ask</button><button class="textbtn" id="nav-browse">Browse SOP</button><button class="textbtn" id="nav-admin">Admin</button></nav><div class="topright"><span class="secure">INTERNAL SOP LIBRARY</span><button class="textbtn install-app hidden" id="install-app">Install app</button><button class="textbtn" id="change-code">Access code</button></div></header><main><div class="view view-home" id="home-view"><section class="hero"><div class="hero-copy"><div class="eyebrow">TOUCH2SUCCESS OPERATIONS HUB</div><h1><span id="hero-line-1">Clear answers.</span><br><em id="hero-line-2">Confident operations.</em></h1><p>Your TPD home for quick guidance and the approved operational and portal handbooks. Every answer points back to its source.</p></div><div class="hero-visual" aria-hidden="true"><div class="flow-label">HOW IT WORKS</div><div class="flow-track"><span>QUESTION</span><i>→</i><span>SOP MATCH</span><i>→</i><span>NEXT STEPS</span></div><div class="flow-pulse"></div></div></section><section class="ask panel" id="ask-panel"><div class="sectionhead"><div><div class="eyebrow">QUICK ANSWER</div><h2>What do you need help with?</h2></div><span class="spark" aria-hidden="true"><svg viewBox="0 0 32 32" role="img"><path d="M16 1l2.7 10.3L29 14l-10.3 2.7L16 27l-2.7-10.3L3 14l10.3-2.7L16 1z"></path><circle cx="16" cy="14" r="2"></circle></svg></span></div><form id="ask-form"><input id="question" placeholder="e.g. What should I check when a delivery is delayed?" maxlength="1200" required><button>Find guidance <b>→</b></button></form><div class="suggestions"><span>Try:</span><button data-q="How do I investigate a delayed delivery?">delivery delay</button><button data-q="How do I raise an incident report?">incident report</button><button data-q="What is the refund dashboard workflow?">refund workflow</button><div id="recent-questions" class="recent-questions"></div></div><div id="answer"></div></section></div><div class="view hidden" id="browse-view"><section class="manual" id="browse-panel"><div class="sectionhead"><div><div class="eyebrow">THE HANDBOOK</div><h2>Browse the SOP</h2></div><input class="filter" id="section-filter" placeholder="⌕ Search topics"><span id="library-freshness" class="freshness"></span></section><div id="library" class="library"></div><section class="reader panel" id="reader"><div class="empty"><span>01 / 02</span><h3>Your guide, page by page.</h3><p>Choose a section to read its source page, or open the original PDF.</p></div></section></div><div class="view hidden" id="admin-view"><section class="admin panel admin-gate" id="admin-gate"><div class="eyebrow">ADMIN AREA</div><h2>You do not have access to this page</h2><p class="sub">Admin tools are protected. Enter the Admin code to open document publishing, feedback analytics, review status, and CSV downloads.</p><button type="button" id="gate-unlock">Enter Admin code →</button><p id="gate-status" class="gate-status" aria-live="polite"></p></section><section class="admin panel hidden" id="owner-panel"><div class="sectionhead"><div><div class="eyebrow">ADMIN CONTROLS</div><h2>Manage the knowledge base</h2></div><button class="textbtn" id="lock-owner">Lock Admin tools</button></div><p class="sub">Upload a replacement PDF, publish it for the team, download filtered feedback, and review problem answers.</p><form id="upload-form" class="upload"><label>Document part<select id="part"><option value="part1">Part 1 · Product, Process & Incident Adjudication</option><option value="part2">Part 2 · Interface & Portal Execution</option></select></label><label>Version<input id="version" value="1.1" pattern="[0-9]+(\\.[0-9]+){0,2}" required></label><label>Effective date<input id="effective" type="date"></label><label class="filelabel">Approved PDF<input id="file" type="file" accept="application/pdf,.pdf" required></label><button>Upload and publish →</button></form><div class="admin-export"><div class="filter-row"><label>From<input type="date" id="feedback-from"></label><label>To<input type="date" id="feedback-to"></label><label>Rating<select id="feedback-rating"><option value="">All ratings</option><option value="helpful">Helpful</option><option value="not_helpful">Not helpful</option></select></label><label>Part<select id="feedback-part"><option value="">All parts</option><option value="part1">Part 1</option><option value="part2">Part 2</option></select></label></div><div class="admin-actions"><button type="button" class="textbtn" id="refresh-analytics">Refresh feedback analytics</button><button type="button" class="textbtn" id="export-feedback">Download filtered CSV ↓</button></div><span id="export-status" aria-live="polite"></span><div id="feedback-analytics" class="feedback-analytics"></div></div><div id="upload-status" aria-live="polite"></div><small class="note">Review labels help separate search problems, answer interpretation problems, and SOP content gaps.</small></section></div><footer><span>TOUCH2SUCCESS · TPD OPERATIONS HUB</span><span>Guidance linked to the approved SOP source.</span><span class="footer-meta">SOP-OPS-TPD-001 · Internal use</span><button class="owner-link" id="unlock-owner">Admin</button></footer></main><div class="codeveil hidden" id="codeveil"><form class="codecard" id="code-form"><span class="eyebrow">TEAM ACCESS</span><h2>Enter your team code</h2><p>Your code is saved in this browser for quick access.</p><input id="code-input" type="password" autocomplete="off" required><div id="code-error"></div><button>Continue →</button></form></div>`;

function getCode(){return localStorage.getItem('tpd_team_code')||''}
function cleanSopText(value){return String(value??'').replace(/(?:^|\s)\d{1,2}(?:\.\d{1,2})?\.?\s+[A-Z][^.\n]{2,100}?\s*\.{3,}\s*\d{1,3}(?=\s|$)/g,' ').replace(/\.{3,}/g,' ').replace(/\s+/g,' ').trim()}
function formatPassage(value){const text=cleanSopText(value).replace(/\s+(?=\d{1,2}(?:\.\d{1,2})+\.?\s+[A-Z])/g,'\n').replace(/\s+(?=\d{1,2}\.\s+[A-Z])/g,'\n');return esc(text).replace(/\n/g,'<br>').replace(/(^|<br>)(\d{1,2}(?:\.\d{1,2})+\.?|\d{1,2}\.)(?=\s)/g,'$1<span class="passage-number">$2</span>')}
function speechText(value){return cleanSopText(value).replace(/\b(\d{1,2})\.(\d{1,2})\b/g,'section $1 point $2').replace(/\b(\d{1,2})\.\s+(?=[A-Z])/g,'step $1, ')}
function readAloudControls(defaultRate='1'){return `<div class="speech-controls"><button type="button" data-speak>Read</button><button type="button" data-pause class="hidden">Pause</button><button type="button" data-stop class="hidden">Stop</button><label class="speech-rate">Speed <select data-rate aria-label="Read aloud speed"><option value="1" ${defaultRate==='1'?'selected':''}>1×</option><option value="1.25" ${defaultRate==='1.25'?'selected':''}>1.25×</option><option value="1.5" ${defaultRate==='1.5'?'selected':''}>1.5×</option><option value="1.75" ${defaultRate==='1.75'?'selected':''}>1.75×</option><option value="2" ${defaultRate==='2'?'selected':''}>2×</option></select></label><span data-speech-status aria-live="polite"></span></div>`}
let activeSpeech=null;
function speechChunks(value,limit=220){const text=speechText(value);const sentences=text.match(/[^.!?]+[.!?]?/g)||[text];const chunks=[];let current='';for(const sentence of sentences){const words=sentence.trim().split(/\s+/);for(const word of words){if(!word)continue;if(current&&current.length+word.length+1>limit){chunks.push(current.trim());current=word}else current+=(current?' ':'')+word;if(/[.!?]$/.test(word)&&current.length>limit*.55){chunks.push(current.trim());current=''}}}if(current.trim())chunks.push(current.trim());return chunks}
function bindReadAloud(root,value){const speak=root.querySelector('[data-speak]'),pause=root.querySelector('[data-pause]'),stop=root.querySelector('[data-stop]'),rateSelect=root.querySelector('[data-rate]'),status=root.querySelector('[data-speech-status]');const reset=()=>{speak.classList.remove('hidden');pause.classList.add('hidden');stop.classList.add('hidden');pause.textContent='Pause'};speak.onclick=()=>{if(!('speechSynthesis'in window)){status.textContent='Read aloud is not supported by this browser.';return}if(activeSpeech)activeSpeech.stop();const chunks=speechChunks(value);if(!chunks.length){status.textContent='There is no text to read.';return}let index=0;const state={reset,stop:()=>{if(activeSpeech===state)activeSpeech=null;window.speechSynthesis.cancel();reset()}};activeSpeech=state;status.textContent=`Starting read aloud · ${chunks.length} short sections`;speak.classList.add('hidden');pause.classList.remove('hidden');stop.classList.remove('hidden');const readNext=()=>{if(activeSpeech!==state)return;if(index>=chunks.length){activeSpeech=null;reset();status.textContent='Finished reading.';return}status.textContent=`Reading section ${index+1} of ${chunks.length}`;const utterance=new SpeechSynthesisUtterance(chunks[index]);utterance.lang='en-GB';utterance.rate=Number(rateSelect.value)||1.25;const voices=window.speechSynthesis.getVoices();utterance.voice=voices.find(v=>v.lang==='en-GB')||voices.find(v=>v.lang.toLowerCase().startsWith('en'))||null;utterance.onend=()=>{if(activeSpeech!==state)return;index++;readNext()};utterance.onerror=event=>{if(activeSpeech!==state)return;activeSpeech=null;reset();status.textContent=`Read aloud stopped${event.error?`: ${event.error}`:''}. Try Read again.`};window.speechSynthesis.speak(utterance)};readNext()};pause.onclick=()=>{if(window.speechSynthesis.paused){window.speechSynthesis.resume();pause.textContent='Pause'}else{window.speechSynthesis.pause();pause.textContent='Resume'}};stop.onclick=()=>{if(activeSpeech)activeSpeech.stop();status.textContent='Stopped.'}}
async function invoke(name,body,owner=false){if(!supabase)throw Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the deployment environment.');const headers={};if(!owner)headers['x-sop-access-code']=getCode();else headers['x-sop-owner-code']=sessionStorage.getItem('tpd_owner_code')||await askOwnerCode();const {data,error}=await supabase.functions.invoke(name,{body,headers});if(error){let detail=data?.error;try{if(!detail&&error.context?.clone)detail=(await error.context.clone().json()).error}catch{}throw Error(detail||error.message)}if(data?.error)throw Error(data.error);return data}
function showCode(){if(!getCode())$('#codeveil').classList.remove('hidden')}
function $(s){return document.querySelector(s)}
function recentQuestions(){try{return JSON.parse(localStorage.getItem('tpd_recent_questions')||'[]')}catch{return []}}
function saveRecentQuestion(question){const rows=[question,...recentQuestions().filter(item=>item!==question)].slice(0,4);localStorage.setItem('tpd_recent_questions',JSON.stringify(rows));renderRecentQuestions()}
function renderRecentQuestions(){const root=$('#recent-questions');if(!root)return;const rows=recentQuestions();root.innerHTML=rows.length?'<span class="recent-label">Recent:</span>'+rows.map(q=>'<button type="button" data-recent-q="'+esc(q)+'">'+esc(q)+'</button>').join(''):'';root.querySelectorAll('[data-recent-q]').forEach(button=>button.onclick=()=>{$('#question').value=button.dataset.recentQ;$('#ask-form').requestSubmit()})}

function startHeroTypewriter(){
  const first=$('#hero-line-1'), second=$('#hero-line-2');
  if(!first||!second)return;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const type=(element,text)=>new Promise(resolve=>{
    element.classList.add('typing');element.textContent='';let index=0;
    const tick=()=>{element.textContent=text.slice(0,index++);if(index<=text.length)window.setTimeout(tick,42);else{element.classList.remove('typing');resolve()}};
    tick();
  });
  const run=async()=>{
    if(reduced){first.textContent='Clear answers.';second.textContent='Confident operations.';return}
    await type(first,'Clear answers.');await new Promise(resolve=>window.setTimeout(resolve,120));await type(second,'Confident operations.');
  };
  run();window.setInterval(run,60000);
}
$('#code-form').onsubmit=async e=>{e.preventDefault();const error=$('#code-error');error.textContent='Checking code…';localStorage.setItem('tpd_team_code',$('#code-input').value);try{await invoke('sop-reader',{action:'list'});$('#codeveil').classList.add('hidden');await refreshLibrary()}catch(err){localStorage.removeItem('tpd_team_code');error.textContent=err.message}};
$('#change-code').onclick=()=>{localStorage.removeItem('tpd_team_code');showCode()};
function showView(viewName){
  const views={home:$('#home-view'),browse:$('#browse-view'),admin:$('#admin-view')};
  Object.entries(views).forEach(([name,view])=>{if(!view)return;view.classList.toggle('hidden',name!==viewName);view.classList.remove('view-in')});
  const active=views[viewName];if(active)requestAnimationFrame(()=>active.classList.add('view-in'));
  document.querySelectorAll('.topnav button').forEach(button=>button.classList.toggle('active',button.id==='nav-'+(viewName==='home'?'home':viewName)));
  window.scrollTo({top:0,behavior:'smooth'});
}
$('#nav-home').onclick=()=>showView('home');
$('#nav-browse').onclick=()=>{showView('browse');if(getCode())refreshLibrary()};
$('#nav-admin').onclick=()=>{showView('admin');$('#admin-gate').classList.remove('hidden');$('#owner-panel').classList.add('hidden');$('#gate-status').textContent=''};
$('#unlock-owner').onclick=async()=>{const code=prompt('Enter the Admin code to open document control.');if(!code){$('#admin-gate').classList.remove('hidden');return}sessionStorage.setItem('tpd_owner_code',code);try{await invoke('manage-sop',{action:'verify-owner'},true);$('#admin-gate').classList.add('hidden');$('#owner-panel').classList.remove('hidden');loadAnalytics();$('#owner-panel').scrollIntoView({behavior:'smooth',block:'start'})}catch(err){sessionStorage.removeItem('tpd_owner_code');$('#owner-panel').classList.add('hidden');$('#admin-gate').classList.remove('hidden');$('#gate-status').textContent='You do not have access to this page. The Admin code was not accepted.'}};
$('#gate-unlock').onclick=()=>$('#unlock-owner').click();
$('#lock-owner').onclick=()=>{sessionStorage.removeItem('tpd_owner_code');$('#owner-panel').classList.add('hidden');$('#admin-gate').classList.remove('hidden');$('#upload-status').textContent='';showView('admin');$('#gate-unlock').focus()};
function csvCell(value){return '"'+String(value??'').replace(/"/g,'""').replace(/\r?\n/g,' ')+'"'}
function feedbackFilters(){return {from:$('#feedback-from').value,to:$('#feedback-to').value,rating:$('#feedback-rating').value,part:$('#feedback-part').value}}
function reviewFilterQuery(){return Object.entries(feedbackFilters()).filter(([,value])=>value).map(([key,value])=>key+'='+encodeURIComponent(value)).join('&')}
async function loadAnalytics(){
  const box=$('#feedback-analytics');box.innerHTML='<p class="sub">Loading feedback analytics…</p>';
  try{
    const data=await invoke('manage-sop',{action:'feedback-analytics',...feedbackFilters()},true);
    const rate=data.total?Math.round((data.helpful_count/data.total)*100):0;
    box.innerHTML='<div class="metric-grid"><div><strong>'+data.query_count+'</strong><span>Questions asked</span></div><div><strong>'+data.total+'</strong><span>Feedback responses</span></div><div><strong>'+data.helpful_count+'</strong><span>Helpful</span></div><div><strong>'+data.not_helpful_count+'</strong><span>Not helpful</span></div><div><strong>'+rate+'%</strong><span>Helpful rate</span></div><div><strong>'+data.learning_signals+'</strong><span>Learning signals</span></div></div><h3>Most searched topics</h3><div class="problem-list">'+(data.top_topics||[]).map(row=>'<div class="problem-row"><span>'+esc(row.question)+'</span><b>'+row.count+' searches</b></div>').join('')||'<p class="sub">No questions recorded yet.</p>'+'</div><h3>Most problematic questions</h3><div class="problem-list">'+(data.top_problems||[]).map(row=>'<div class="problem-row"><span>'+esc(row.question)+'</span><b>'+row.count+' not helpful</b></div>').join('')||'<p class="sub">No not-helpful questions in this filter.</p>'+'</div><h3>Admin review queue</h3><div class="review-list">'+(data.review_queue||[]).map(row=>'<div class="review-row"><div><b>'+esc(row.question)+'</b><small>'+esc(row.feedback_note||'No note supplied')+'</small></div><select data-review-status="'+row.id+'"><option value="new" '+(row.review_status==='new'?'selected':'')+'>New</option><option value="search_issue" '+(row.review_status==='search_issue'?'selected':'')+'>Search issue</option><option value="answer_issue" '+(row.review_status==='answer_issue'?'selected':'')+'>Answer issue</option><option value="sop_gap" '+(row.review_status==='sop_gap'?'selected':'')+'>SOP gap</option><option value="resolved" '+(row.review_status==='resolved'?'selected':'')+'>Resolved</option></select><button type="button" class="textbtn" data-save-review="'+row.id+'">Save</button></div>').join('')||'<p class="sub">No reports waiting for review.</p>'+'</div>';
    const chart=document.createElement('div');chart.className='topic-chart';chart.innerHTML='<h3>Search activity pulse</h3><div class="chart-bars">'+(data.top_topics||[]).slice(0,6).map((row,index)=>'<div class="chart-row"><span>'+esc(row.question)+'</span><div class="bar"><i style="width:'+Math.max(12,Math.round((row.count/Math.max(1,(data.top_topics||[])[0]?.count||1))*100))+'%"></i></div><b>'+row.count+'</b></div>').join('')+'</div>';box.querySelector('.metric-grid')?.after(chart);
    box.querySelectorAll('[data-save-review]').forEach(button=>button.onclick=async()=>{const id=button.dataset.saveReview;const status=box.querySelector('[data-review-status="'+id+'"]').value;button.textContent='Saving…';await invoke('manage-sop',{action:'feedback-review-update',id,review_status:status},true);button.textContent='Saved'});
  }catch(err){box.innerHTML='<p class="error">Could not load analytics: '+esc(err.message)+'</p>'}
}
$('#refresh-analytics').onclick=loadAnalytics;
$('#export-feedback').onclick=async()=>{
  const status=$('#export-status');status.textContent='Preparing filtered feedback export…';
  try{
    const data=await invoke('manage-sop',{action:'feedback-export',...feedbackFilters()},true);const rows=data.rows||[];
    const headers=['helpful_count','not_helpful_count','total_responses','question','answer_given','short_summary','feedback_rating','feedback_note','is_a_thing','source_pages','created_at'];
    const total=(data.helpful_count||0)+(data.not_helpful_count||0);
    const csv=[headers.join(','),...(rows.length?rows:[{}]).map(row=>[data.helpful_count||0,data.not_helpful_count||0,total,row.question||'',row.answer||'',row.summary||'',row.rating||'',row.feedback_note||'',row.is_a_thing||'no',(row.source_refs||[]).map(source=>(source.part||'')+' page '+(source.page||'')).join('; '),row.created_at||''].map(csvCell).join(','))].join('\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='tpd-sop-feedback-'+new Date().toISOString().slice(0,10)+'.csv';link.click();URL.revokeObjectURL(link.href);status.textContent='Downloaded '+rows.length+' filtered responses.';
  }catch(err){status.textContent='Could not download feedback: '+err.message}
};
function askOwnerCode(){return new Promise(resolve=>{const c=prompt('Enter the Admin code to upload or publish a document.');if(!c)throw Error('Owner code is required.');sessionStorage.setItem('tpd_owner_code',c);resolve(c)})}
async function refreshLibrary(){if(!getCode())return;$('#library').innerHTML='<div class="library-state">Loading the published SOP handbook…</div>';try{const [d,s]=await Promise.all([invoke('sop-reader',{action:'list'}),invoke('sop-reader',{action:'sections'})]);documents=d.documents||[];sections=s.sections||[];const dates=documents.map(doc=>doc.published_at).filter(Boolean).sort();$('#library-freshness').textContent=dates.length?'Published SOPs last updated '+new Date(dates[dates.length-1]).toLocaleDateString('en-GB'):'';renderLibrary($('#section-filter').value)}catch(e){$('#library').innerHTML=`<div class="error">The handbook could not be loaded: ${esc(e.message)} <button id="retry-library" class="retry">Retry</button></div>`;$('#retry-library').onclick=()=>refreshLibrary()}}
function renderLibrary(filter=''){let root=$('#library');root.innerHTML='';for(const doc of documents){const partSections=sections.filter(s=>s.document_id===doc.id&&s.title.toLowerCase().includes(filter.toLowerCase()));const card=document.createElement('article');card.className='doccard';card.innerHTML=`<span class="docnum">${doc.part.toUpperCase()} · VERSION ${esc(doc.version)}</span><h3>${doc.part==='part1'?'Product, Process & Incident Adjudication':'Interface & Portal Execution'}</h3><p>Effective ${esc(doc.effective_date||'date not listed')} · ${partSections.length} section references</p><button class="pdfopen" data-doc="${doc.id}">Open original PDF ↗</button><div class="topics"></div>`;for(const s of partSections.slice(0,14)){const b=document.createElement('button');b.className='topic';b.textContent=s.title;b.onclick=()=>openPage(doc.id,s.page);card.querySelector('.topics').append(b)}root.append(card)}if(!documents.length)root.innerHTML='<div class="error">No published SOPs yet. An owner can upload and publish Part 1 and Part 2 below.</div>';root.querySelectorAll('.pdfopen').forEach(b=>b.onclick=async()=>{try{const r=await invoke('sop-reader',{action:'page',document_id:b.dataset.doc,page:1});window.open(r.pdf_url,'_blank','noopener')}catch(e){alert(e.message)}})}
$('#section-filter').oninput=e=>renderLibrary(e.target.value);
async function openPage(id,page){try{const d=await invoke('sop-reader',{action:'page',document_id:id,page});$('#reader').innerHTML=`<div class="readerhead"><h3>${d.document.part.toUpperCase()} · VERSION ${esc(d.document.version)} · PAGE ${d.page}</h3><button class="pdfopen" id="sourcepdf">Open source PDF ↗</button></div><div class="pagenav"><button id="prev" ${page<=1?'disabled':''}>← Previous</button><span>Page ${page} of ${d.total_pages}</span><button id="next" ${page>=d.total_pages?'disabled':''}>Next →</button></div><div class="pagetext">${esc(d.text||'No extractable text on this page.')}</div>`;$('#sourcepdf').onclick=()=>window.open(`${d.pdf_url}#page=${page}`,'_blank','noopener');$('#prev').onclick=()=>openPage(id,page-1);$('#next').onclick=()=>openPage(id,page+1);const reader=$('#reader');reader.classList.remove('reader-flash');requestAnimationFrame(()=>{const top=reader.getBoundingClientRect().top+window.scrollY-92;window.scrollTo({top:Math.max(0,top),behavior:'smooth'});reader.classList.add('reader-flash');window.setTimeout(()=>reader.classList.remove('reader-flash'),900)})}catch(e){$('#reader').innerHTML=`<p class="error">${esc(e.message)}</p>`}}
$('#ask-form').onsubmit=async e=>{
  e.preventDefault();
  const q=$('#question').value.trim();
  saveRecentQuestion(q);
  $('#answer').innerHTML='<div class="answer loading-state"><span class="loading-orb"></span><p>Searching the published SOPs…</p><small>Checking approved SOP sections and learned feedback signals.</small></div>';
  try{
    const a=await invoke('ask-sop',{question:q});
    $('#answer').innerHTML=`<div class="answer">
      <div class="feedback-row"><span>Was this helpful and accurate?</span><div class="feedback-actions"><button type="button" data-rating="helpful" aria-label="Helpful and accurate">👍 Helpful</button><button type="button" data-rating="not_helpful" aria-label="Not helpful or inaccurate">👎 Not helpful</button></div><small class="feedback-note">Your rating, question, and cited pages are saved for SOP review. Avoid including customer personal details.</small><button type="button" class="report-link" data-report>Report an issue</button><small class="feedback-status" aria-live="polite"></small></div>
      ${a.summary?`<section class="quick-summary"><div class="content-heading"><span class="eyebrow">SHORT SUMMARY</span>${readAloudControls('1')}</div><p>${esc(a.summary)}</p></section>`:''}
      ${a.best_steps?.length?`<section class="best-steps"><div class="content-heading"><span class="eyebrow">BEST STEPS · WHAT TO DO NEXT</span>${readAloudControls('1.15')}</div><ol>${a.best_steps.map(x=>`<li>${formatPassage(x)}</li>`).join('')}</ol></section>`:''}
      <section class="passage-section"><div class="content-heading"><h3>Matching passages from the SOP</h3>${a.steps?.length?readAloudControls('1.25'):''}</div><p>${esc(a.answer)}</p>${a.steps?.length?`<ul>${a.steps.map(x=>`<li>${formatPassage(x)}</li>`).join('')}</ul>`:''}</section>
      <div class="citations">${(a.citations||[]).map(c=>`<button class="citation" data-id="${c.document_id}" data-page="${c.page}">${esc(c.part.toUpperCase())} · ${esc(c.section)} · PDF page ${c.page} · v${esc(c.version)} ↗</button>`).join('')||'<span class="sub">No supporting passage was found; check with the process owner.</span>'}</div>
      <small>Matches come directly from published SOP text. Review the linked page for full context.</small>
    </div>`;
    const answer=$('#answer');
    const confidenceLabel=a.confidence_label||'Low confidence';
    answer.insertAdjacentHTML('beforeend',a.citations?.length?'':'<div class="no-match-actions"><strong>No exact SOP match.</strong><span>Try a shorter phrase, browse the handbook, or report a missing SOP section to Admin.</span><button type="button" class="textbtn" data-broaden>Use a broader search</button></div>');
    answer.querySelector('[data-broaden]')?.addEventListener('click',()=>{$('#question').value=q.split(/\\s+/).slice(0,5).join(' ');$('#ask-form').requestSubmit()});
    const confidenceClass=(a.confidence||'low').toLowerCase();
    answer.querySelector('.feedback-row').insertAdjacentHTML('afterbegin',`<div class="confidence-wrap"><span class="confidence confidence-${confidenceClass}">Match confidence: ${esc(confidenceLabel)} <small>· source match, not a correctness guarantee${a.learning_applied?` · adapted from ${a.learning_applied} prior feedback signal${a.learning_applied===1?'':'s'}`:''}</small></span><span class="confidence-meter"><i style="width:${confidenceClass==='high'?'100':confidenceClass==='medium'?'66':'34'}%"></i></span></div>`);
    const sourceSection=answer.querySelector('.passage-section');
    if(sourceSection){
      sourceSection.classList.add('source-collapsed');
      const heading=sourceSection.querySelector('.content-heading');
      if(heading){const toggle=document.createElement('button');toggle.type='button';toggle.className='source-toggle';toggle.textContent='Show source passages';toggle.onclick=()=>{sourceSection.classList.toggle('source-collapsed');toggle.textContent=sourceSection.classList.contains('source-collapsed')?'Show source passages':'Hide source passages'};heading.append(toggle)}
    }
    const reportButton=answer.querySelector('[data-report]');
    if(reportButton)reportButton.onclick=()=>{
      const existing=answer.querySelector('.report-box');
      if(existing){existing.remove();return}
      reportButton.insertAdjacentHTML('afterend','<div class="report-box"><textarea placeholder="What was wrong or missing? (optional)" maxlength="1000"></textarea><button type="button" class="textbtn" data-send-report>Send report</button></div>');
      answer.querySelector('[data-send-report]').onclick=async()=>{
        const note=answer.querySelector('.report-box textarea').value.trim();
        if(!note){answer.querySelector('.feedback-status').textContent='Add a short note so the Admin can investigate.';return}
        try{await invoke('ask-sop',{action:'feedback',rating:'not_helpful',question:q,summary:a.summary||'',answer:a.answer||'',best_steps:a.best_steps||[],feedback_note:note,citations:a.citations||[]});answer.querySelector('.feedback-status').textContent='Report saved for Admin review.';answer.querySelector('.report-box').remove()}catch(err){answer.querySelector('.feedback-status').textContent='Could not save report: '+err.message}
      };
    };
    const summaryControls=answer.querySelector('.quick-summary .speech-controls');
    if(summaryControls)bindReadAloud(summaryControls,a.summary);
    const bestStepsControls=answer.querySelector('.best-steps .speech-controls');
    if(bestStepsControls)bindReadAloud(bestStepsControls,(a.best_steps||[]).join(' '));
    const passageControls=answer.querySelector('.passage-section .speech-controls');
    if(passageControls){const cited=(a.citations||[]).map(c=>`${c.part}, ${c.section}, PDF page ${c.page}, version ${c.version}.`).join(' ');const fullPassage=['Matching passages from the SOP.',a.answer,...(a.steps||[]).map(cleanSopText),cited].filter(Boolean).join('\n');bindReadAloud(passageControls,fullPassage)}
    answer.querySelectorAll('[data-rating]').forEach(button=>button.onclick=async()=>{
      const status=answer.querySelector('.feedback-status');
      status.textContent='Saving feedback…';
      try{
        await invoke('ask-sop',{action:'feedback',rating:button.dataset.rating,question:q,summary:a.summary||'',answer:[a.answer,...(a.best_steps||[]).map((step,i)=>'Step '+(i+1)+': '+step)].filter(Boolean).join('\\n'),best_steps:a.best_steps||[],citations:a.citations||[]});
        answer.querySelectorAll('[data-rating]').forEach(choice=>{choice.disabled=true;choice.classList.toggle('selected',choice===button)});
        status.textContent=button.dataset.rating==='helpful'?'Thanks. Marked helpful and accurate.':'Thanks. Marked not helpful or inaccurate.';status.classList.add('feedback-saved');window.setTimeout(()=>status.classList.remove('feedback-saved'),900);
      }catch(err){status.textContent=`Could not save feedback: ${err.message}`}
    });
    answer.querySelectorAll('.citation').forEach(b=>b.onclick=()=>{showView('browse');openPage(b.dataset.id,+b.dataset.page)});
  }catch(err){$('#answer').innerHTML=`<div class="answer error">${esc(err.message)}</div>`}
};
document.querySelectorAll('.suggestions button[data-q]').forEach(b=>b.onclick=()=>{$('#question').value=b.dataset.q;$('#ask-form').requestSubmit()});
renderRecentQuestions();

function layoutPage(items){const lines=[];for(const x of items){if(!x.str?.trim())continue;const y=Math.round(x.transform[5]/3)*3;let line=lines.find(l=>Math.abs(l.y-y)<=2);if(!line){line={y,x:x.transform[4],parts:[]};lines.push(line)}line.parts.push({x:x.transform[4],t:x.str})}return lines.sort((a,b)=>b.y-a.y).map(l=>l.parts.sort((a,b)=>a.x-b.x).map(x=>x.t).join(' ')).join('\n')}
async function parsePdf(file){const bytes=await file.arrayBuffer();const pdf=await getDocument({data:bytes}).promise;if(pdf.numPages>500)throw Error('Maximum supported size is 500 pages.');const pages=[];let total=0;for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),content=await p.getTextContent();const text=layoutPage(content.items);total+=text.length;if(total>5000000)throw Error('Extracted text exceeds 5 MB.');pages.push(text)}return pages}
$('#upload-form').onsubmit=async e=>{
  e.preventDefault();
  const file=$('#file').files[0],status=$('#upload-status');
  if(!file)return;
  if(file.size>25*1024*1024){status.textContent='PDF must be 25 MB or smaller.';return}
  try{
    status.textContent='Extracting page text in this browser…';
    const pages=await parsePdf(file);
    if(pages.every(p=>!p.trim()))throw Error('This PDF has no selectable text. Please use a text-based PDF; scanned images need OCR before upload.');
    status.textContent=`Uploading ${pages.length} pages to Supabase and indexing text…`;
    const part=$('#part').value;
    const signed=await invoke('manage-sop',{action:'signed-upload',part,filename:file.name},true);
    const {error:upError}=await supabase.storage.from('sop-pdfs').uploadToSignedUrl(signed.path,signed.token,file,{contentType:'application/pdf',upsert:false});
    if(upError)throw upError;
    const result=await invoke('manage-sop',{action:'ingest',part,filename:file.name,version:$('#version').value,effective_date:$('#effective').value||null,storage_path:signed.path,pages},true);
    status.innerHTML=`<strong>Published for the team.</strong> ${result.pages} pages, ${result.chunks} passages. The PDF and searchable text are saved in Supabase and will remain available after refresh. The previous version is archived.<pre>${esc(pages.slice(0,2).join('\n\n--- PAGE BREAK ---\n\n').slice(0,1600))}</pre>`;
    if(getCode())await refreshLibrary();
  }catch(err){status.textContent=`Upload failed: ${err.message}`}
};

startHeroTypewriter();
const installButton=$('#install-app');
const standalone=window.matchMedia?.('(display-mode: standalone)').matches||window.navigator.standalone===true;
if(installButton&&!standalone){
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstallPrompt=event;installButton.classList.remove('hidden')});
  installButton.onclick=async()=>{if(!deferredInstallPrompt)return;deferredInstallPrompt.prompt();const choice=await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;if(choice?.outcome==='accepted')installButton.classList.add('hidden')};
  window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;installButton.classList.add('hidden')});
}
if(!supabase){$('#answer').innerHTML='<div class="answer error">The knowledge service is not configured. Contact your SOP owner.</div>'}else if(getCode()){refreshLibrary()}else showCode();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
