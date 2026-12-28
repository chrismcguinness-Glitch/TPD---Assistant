import { admin, corsHeaders, reply, requireCode } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'POST required.' }, 405);
  try {
    requireCode(req);
    const body = await req.json();
    if (body.action === 'list') {
      const { data, error } = await admin.from('sop_documents').select('id,part,filename,version,effective_date,published_at').eq('status','published').order('part');
      if (error) throw error;
      return reply({ documents: data ?? [] });
    }
    if (body.action === 'sections') {
      const { data: docs, error: de } = await admin.from('sop_documents').select('id,part,version').eq('status','published').order('part');
      if (de) throw de;
      const result:any[]=[];
      for(const doc of docs??[]) {
        const {data:pages,error}=await admin.from('sop_pages').select('page_number,body').eq('document_id',doc.id).order('page_number');
        if(error)throw error;
        const seen=new Set<string>();
        for(const page of pages??[]) for(const raw of page.body.split('\n')) {
          const line=raw.trim().replace(/\s+/g,' ');
          if(line.length>110||/\.{5,}/.test(line))continue;
          if(/^\d{1,2}(?:\.\d{1,2})?\.?\s+[A-Z][\w &/’'(),-]{3,90}$/.test(line)&&!seen.has(`${line}:${page.page_number}`)) {
            seen.add(`${line}:${page.page_number}`);result.push({document_id:doc.id,part:doc.part,version:doc.version,page:page.page_number,title:line});
          }
        }
      }
      return reply({sections:result});
    }
    if (body.action === 'page') {
      if (typeof body.document_id !== 'string' || !Number.isInteger(body.page) || body.page < 1) return reply({ error: 'Choose a valid document page.' }, 400);
      const { data: doc, error: de } = await admin.from('sop_documents').select('id,part,filename,version,effective_date,storage_path').eq('id',body.document_id).eq('status','published').single();
      if (de || !doc) return reply({ error: 'Published SOP not found.' }, 404);
      const { data: page, error: pe } = await admin.from('sop_pages').select('page_number,body').eq('document_id',doc.id).eq('page_number',body.page).single();
      if (pe || !page) return reply({ error: 'Page not found.' }, 404);
      const { data: signed, error: se } = await admin.storage.from('sop-pdfs').createSignedUrl(doc.storage_path,900);
      if (se) throw se;
      return reply({ document: { id:doc.id,part:doc.part,version:doc.version,effective_date:doc.effective_date }, page:page.page_number, total_pages: await pageCount(doc.id), text:page.body, pdf_url:signed.signedUrl });
    }
    return reply({ error: 'Unknown action.' }, 400);
  } catch (e) { return reply({ error: e instanceof Error ? e.message : 'Request failed.' }, 400); }
});

async function pageCount(id:string) {
  const { count, error } = await admin.from('sop_pages').select('*',{count:'exact',head:true}).eq('document_id',id);
  if (error) throw error;
  return count ?? 0;
}
