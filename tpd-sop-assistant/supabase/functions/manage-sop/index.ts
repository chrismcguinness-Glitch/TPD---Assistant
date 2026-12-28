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
    if (body.action === 'feedback-export') {
      const { data: rows, error } = await admin.from('sop_feedback')
        .select('question,answer,summary,best_steps,rating,source_refs,created_at')
        .order('created_at', { ascending: false }).limit(10000);
      if (error) throw error;
      const list = rows ?? [];
      return reply({
        helpful_count: list.filter((row: any) => row.rating === 'helpful').length,
        not_helpful_count: list.filter((row: any) => row.rating === 'not_helpful').length,
        rows: list.map((row: any) => ({
          ...row,
          is_a_thing: Array.isArray(row.source_refs) && row.source_refs.length > 0 ? 'yes' : 'no'
        }))
      });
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
