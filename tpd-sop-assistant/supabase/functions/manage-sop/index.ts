import { admin, corsHeaders, reply, requireCode } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'POST required.' }, 405);
  let storagePath = '';
  let createdDocumentId = '';
  try {
    requireCode(req,true);
    const body = await req.json();
    if (body.action === 'verify-owner') return reply({ok:true});
    if (body.action === 'feedback-export' || body.action === 'feedback-analytics') {
      const list = await getFilteredFeedback(body);
      const metrics = feedbackMetrics(list);
      if (body.action === 'feedback-analytics') {
        const queries = await getFilteredQueries(body);
        return reply({...metrics, query_count: queries.length, top_topics: topTopics(queries), learning_signals: list.length, last_learning_update: list[0]?.created_at ?? null, top_problems: topProblems(list), review_queue: list.filter((row: any) => row.review_status !== 'resolved' && (row.feedback_note || row.rating === 'not_helpful')).slice(0,20)});
      }
      return reply({...metrics, rows: list.map((row: any) => ({...row, is_a_thing: Array.isArray(row.source_refs) && row.source_refs.length > 0 ? 'yes' : 'no'}))});
    }
    if (body.action === 'feedback-review-update') {
      if (typeof body.id !== 'string' || !['new','search_issue','answer_issue','sop_gap','resolved'].includes(body.review_status)) return reply({error:'A valid review status is required.'},400);
      const {data,error}=await admin.from('sop_feedback').update({review_status:body.review_status,review_note:typeof body.review_note==='string'?body.review_note.slice(0,1000):'',reviewed_at:new Date().toISOString()}).eq('id',body.id).select('id,review_status,review_note,reviewed_at').single();
      if(error)throw error;
      return reply({ok:true,review:data});
    }
    if (body.action === 'signed-upload') {
      if (!['part1','part2'].includes(body.part) || typeof body.filename !== 'string' || !body.filename.toLowerCase().endsWith('.pdf')) return reply({error:'Choose Part 1 or Part 2 and a PDF file.'},400);
      const safeName=body.filename.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
      const path=`${body.part}/${crypto.randomUUID()}_${safeName}`;
      const {data,error}=await admin.storage.from('sop-pdfs').createSignedUploadUrl(path,{upsert:false});
      if(error)throw error;
      return reply({path,token:data.token});
    }
    if (body.action === 'publish') {
      const { error } = await admin.rpc('publish_sop_document',{p_document_id:body.document_id});
      if (error) throw error;
      return reply({ok:true,message:'SOP version published. The previous published version is now archived.'});
    }
    if (body.action !== 'ingest') return reply({error:'Unknown action.'},400);
    const {part,filename,version,effective_date,pages} = body;
    storagePath=String(body.storage_path||'');
    if (!['part1','part2'].includes(part) || typeof filename!=='string' || !filename.toLowerCase().endsWith('.pdf') || typeof version!=='string' || !/^\d+(\.\d+){0,2}$/.test(version)) return reply({error:'Part, PDF filename, and version (for example 1.1) are required.'},400);
    if (!storagePath || !storagePath.startsWith(`${part}/`) || !Array.isArray(pages) || pages.length<1 || pages.length>500) return reply({error:'Uploaded PDF path or extracted page list is invalid (maximum 500 pages).'},400);
    if (pages.some((p:any)=>typeof p!=='string'||p.length>100000) || pages.reduce((n:number,p:string)=>n+p.length,0)>5_000_000) return reply({error:'Extracted text is too large. Keep it under 5 MB.'},413);
    const {data:doc,error:de}=await admin.from('sop_documents').insert({part,filename,version,effective_date:effective_date||null,storage_path:storagePath,status:'draft'}).select('id').single();
    if(de) throw de;
    createdDocumentId=doc.id;
    const pageRows=pages.map((text:string,i:number)=>({document_id:doc.id,page_number:i+1,body:text.slice(0,100000)}));
    for(let i=0;i<pageRows.length;i+=100){const {error}=await admin.from('sop_pages').insert(pageRows.slice(i,i+100));if(error)throw error;}
    const chunks:any[]=[];
    pages.forEach((page:string,pIndex:number)=>{
      let section='SOP guidance';
      let buffer='';
      const flush=()=>{if(buffer.trim().length>70)chunks.push({document_id:doc.id,page_number:pIndex+1,section_title:section,content:buffer.trim()});buffer='';};
      for(const raw of page.split(/\n+/)){
        const line=raw.replace(/\s+/g,' ').trim();if(line.length<2)continue;
        const heading=line.match(/^(\d{1,2}(?:\.\d{1,2})?\.?\s+[A-Z][^.!?]{3,100})$/);
        if(heading){flush();section=heading[1].slice(0,160);continue;}
        let remaining=line;
        while(remaining.length>1200){const cut=remaining.lastIndexOf(' ',1200);const end=cut>700?cut:1200;buffer+=' '+remaining.slice(0,end);flush();remaining=remaining.slice(end).trim();}
        if((buffer+' '+remaining).length>1450)flush();
        buffer+=' '+remaining;
      }
      flush();
    });
    if(!chunks.length)throw new Error('The PDF text could not be split into searchable passages.');
    for(let i=0;i<chunks.length;i+=100){
      const {error}=await admin.from('sop_chunks').insert(chunks.slice(i,i+100));if(error)throw error;
    }
    const {error:publishError}=await admin.rpc('publish_sop_document',{p_document_id:doc.id});
    if(publishError)throw publishError;
    return reply({ok:true,document_id:doc.id,part,version,pages:pages.length,chunks:chunks.length,status:'published',message:'PDF and extracted text are saved in Supabase. This SOP is published for the team and remains available after refresh.'});
  } catch(e) {
    if(createdDocumentId) {
      try {
        await admin.from('sop_chunks').delete().eq('document_id',createdDocumentId);
        await admin.from('sop_pages').delete().eq('document_id',createdDocumentId);
        await admin.from('sop_documents').delete().eq('id',createdDocumentId);
      } catch(cleanupError) { console.error('Draft cleanup failed:',cleanupError); }
    }
    if(storagePath) {
      try { await admin.storage.from('sop-pdfs').remove([storagePath]); }
      catch(cleanupError) { console.error('PDF cleanup failed:',cleanupError); }
    }
    return reply({error:e instanceof Error?e.message:'Upload could not be indexed.'},400);
  }
});

async function getFilteredFeedback(body: any) {
  const {data,error}=await admin.from('sop_feedback').select('id,question,answer,summary,best_steps,feedback_note,rating,source_refs,created_at,review_status,review_note,reviewed_at').order('created_at',{ascending:false}).limit(10000);
  if(error)throw error;
  const from=typeof body.from==='string'&&body.from?new Date(body.from+'T00:00:00Z'):null;
  const to=typeof body.to==='string'&&body.to?new Date(body.to+'T23:59:59Z'):null;
  return (data??[]).filter((row:any)=>{
    const created=new Date(row.created_at);
    const parts=Array.isArray(row.source_refs)?row.source_refs.map((source:any)=>source?.part):[];
    return (!from||created>=from)&&(!to||created<=to)&&(!body.rating||row.rating===body.rating)&&(!body.part||parts.includes(body.part));
  });
}
function feedbackMetrics(rows:any[]) {
  const helpful_count=rows.filter((row:any)=>row.rating==='helpful').length;
  const not_helpful_count=rows.filter((row:any)=>row.rating==='not_helpful').length;
  return {helpful_count,not_helpful_count,total:rows.length};
}
function topProblems(rows:any[]) {
  const counts=new Map<string,number>();
  for(const row of rows.filter((item:any)=>item.rating==='not_helpful')) counts.set(row.question,(counts.get(row.question)||0)+1);
  return [...counts.entries()].map(([question,count])=>({question,count})).sort((a,b)=>b.count-a.count).slice(0,10);
}

async function getFilteredQueries(body: any) {
  const {data,error}=await admin.from('sop_query_events').select('question,confidence,created_at').order('created_at',{ascending:false}).limit(10000);
  if(error)throw error;
  const from=typeof body.from==='string'&&body.from?new Date(body.from+'T00:00:00Z'):null;
  const to=typeof body.to==='string'&&body.to?new Date(body.to+'T23:59:59Z'):null;
  return (data??[]).filter((row:any)=>{const created=new Date(row.created_at);return (!from||created>=from)&&(!to||created<=to)});
}
function topTopics(rows:any[]) {
  const counts=new Map<string,number>();
  for(const row of rows) {
    const topic=String(row.question||'').trim().toLowerCase();
    if(topic)counts.set(topic,(counts.get(topic)||0)+1);
  }
  return [...counts.entries()].map(([question,count])=>({question,count})).sort((a,b)=>b.count-a.count).slice(0,8);
}
