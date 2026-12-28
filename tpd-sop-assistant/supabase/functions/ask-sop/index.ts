import { admin, corsHeaders, reply, requireCode } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'POST required.' }, 405);
  try {
    requireCode(req);
    const { question } = await req.json();
    if (typeof question !== 'string' || question.trim().length < 3 || question.length > 1200) return reply({ error: 'Enter a question between 3 and 1,200 characters.' }, 400);
    const { data: sources, error } = await admin.rpc('search_sop_chunks', { query_text: question.trim(), match_count: 5 });
    if (error) throw error;
    if (!sources?.length) return reply({ answer: 'I could not find a matching passage in the published TPD SOPs. Try a shorter phrase or a key term from the process, or contact the process owner.', steps: [], citations: [] });

    const citations = sources.map((s: any) => ({ part: s.part, version: s.version, page: s.page_number, section: s.section_title, document_id: s.document_id }));
    return reply({
      answer: 'These are the closest matching passages from the published SOP. Follow the cited page for full context.',
      steps: sources.map((s: any) => String(s.content)),
      citations,
    });
  } catch (e) { return reply({ error: e instanceof Error ? e.message : 'Request failed.' }, 400); }
});
