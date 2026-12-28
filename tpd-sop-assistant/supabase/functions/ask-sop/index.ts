import { admin, corsHeaders, reply, requireCode } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'POST required.' }, 405);
  try {
    requireCode(req);
    const body = await req.json();
    if (body.action === 'feedback') {
      if (typeof body.question !== 'string' || body.question.trim().length < 3 || body.question.length > 1200) return reply({ error: 'The question for this feedback is missing or too long.' }, 400);
      if (!['helpful','not_helpful'].includes(body.rating)) return reply({ error: 'Choose helpful or not helpful.' }, 400);
      const sourceRefs = Array.isArray(body.citations) ? body.citations.slice(0,10).map((source: any) => ({
        document_id: typeof source?.document_id === 'string' ? source.document_id.slice(0,80) : null,
        part: typeof source?.part === 'string' ? source.part.slice(0,20) : null,
        version: typeof source?.version === 'string' ? source.version.slice(0,30) : null,
        page: Number.isInteger(source?.page) ? source.page : null,
        section: typeof source?.section === 'string' ? source.section.slice(0,160) : null,
      })) : [];
      const { error } = await admin.from('sop_feedback').insert({
        rating: body.rating,
        question: body.question.trim(),
        summary: typeof body.summary === 'string' ? body.summary.slice(0,500) : '',
        feedback_note: typeof body.feedback_note === 'string' ? body.feedback_note.slice(0,1000) : '',
        answer: typeof body.answer === 'string' ? body.answer.slice(0,12000) : '',
        best_steps: Array.isArray(body.best_steps) ? body.best_steps.slice(0,8).map((step: any) => String(step).slice(0,500)) : [],
        source_refs: sourceRefs,
        review_status: body.feedback_note ? 'new' : 'new',
      });
      if (error) throw error;
      return reply({ ok: true });
    }
    const { question } = body;
    if (typeof question !== 'string' || question.trim().length < 3 || question.length > 1200) return reply({ error: 'Enter a question between 3 and 1,200 characters.' }, 400);
    const { data: sources, error } = await admin.rpc('search_sop_chunks', { query_text: question.trim(), match_count: 10 });
    if (error) throw error;
    const { data: signals } = await admin.from('sop_feedback')
      .select('question,rating,source_refs,review_status')
      .order('created_at', { ascending: false }).limit(2000);
    const learned = learnFromFeedback(question.trim(), signals ?? []);
    const passages = (sources ?? []).map((s: any) => ({
      ...s,
      content: cleanContentsPageText(String(s.content ?? '')),
      learned_score: adaptiveScore(s, question.trim(), learned),
    })).filter((s: any) => s.content.length > 30)
      .sort((a: any, b: any) => (Number(b.rank ?? 0) + b.learned_score) - (Number(a.rank ?? 0) + a.learned_score))
      .slice(0, 5);
    if (!passages.length) { await recordQuery(question.trim(), 'low', []); return reply({ answer: 'No exact SOP match found. Try a shorter phrase, a key process term, or browse the related handbook topics. If the process is missing from the SOP, report it to the Admin.', summary: '', best_steps: [], steps: [], citations: [], confidence: 'low', confidence_label: 'No exact match', learning_applied: learned.applied }); }

    const citations = passages.map((s: any) => ({ part: s.part, version: s.version, page: s.page_number, section: s.section_title, document_id: s.document_id, published_at: s.published_at }));
    await recordQuery(question.trim(), confidence, citations);
    const topRank = Number(passages[0].rank ?? 0);
    const confidence = topRank >= 0.22 ? 'high' : topRank >= 0.08 ? 'medium' : 'low';
    const confidence_label = confidence === 'high' ? 'Strong source match' : confidence === 'medium' ? 'Useful source match' : 'Weak source match';
    return reply({
      answer: 'These are the closest matching passages from the published SOP. Follow the cited page for full context.',
      summary: shortSummary(question.trim(), passages[0].content),
      best_steps: bestSteps(question.trim(), passages),
      steps: passages.map((s: any) => String(s.content)),
      citations,
      confidence,
      confidence_label,
      learning_applied: learned.applied,
      learning_mode: 'local feedback-weighted ranking',
    });
  } catch (e) { return reply({ error: e instanceof Error ? e.message : 'Request failed.' }, 400); }
});

function cleanContentsPageText(value: string) {
  return value
    .replace(/(?:^|\s)\d{1,2}(?:\.\d{1,2})?\.?\s+[A-Z][^.\n]{2,100}?\s*\.{3,}\s*\d{1,3}(?=\s|$)/g, ' ')
    .replace(/\.{3,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function shortSummary(question: string, passage: string) {
  const sentences = passage
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 24);
  if (!sentences.length) return passage.slice(0, 260).trim();
  const common = new Set(['the','and','for','that','this','with','from','what','when','where','which','should','does','have','how','into','your','are','was','were','will','would','could','about','after','before','then','than','their','there','they','them','you','use']);
  const terms = question.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2 && !common.has(term));
  const scored = sentences.map((text, index) => ({
    text,
    index,
    score: terms.reduce((score, term) => score + (text.toLowerCase().includes(term) ? 1 : 0), 0),
  }));
  const selected = scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 2).sort((a, b) => a.index - b.index);
  const summary = (selected.length ? selected : scored.slice(0, 2)).map((item) => item.text).join(' ');
  if (summary.length <= 320) return summary;
  const shortened = summary.slice(0, 317).replace(/\s+\S*$/, '');
  return `${shortened}…`;
}

function bestSteps(question: string, passages: any[]) {
  const common = new Set(['the','and','for','that','this','with','from','what','when','where','which','should','does','have','how','into','your','are','was','were','will','would','could','about','after','before','then','than','their','there','they','them','you','use']);
  const terms = question.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2 && !common.has(term));
  const action = /\b(check|confirm|review|record|raise|report|contact|follow|select|open|enter|complete|escalate|verify|ensure|use|ask|tell|make|take|log|update|investigate|refund|wait|send|provide|remove|add|set|choose|capture|notify|submit|approve|decline)\b/i;
  const candidates = passages.flatMap((source: any) => cleanContentsPageText(String(source.content ?? '')).split(/(?<=[.!?])\s+(?=[A-Z0-9])/))
    .map((text) => text.trim()).filter((text) => text.length >= 18);
  const scored = candidates.map((text, index) => ({
    text, index,
    score: (action.test(text) ? 3 : 0) + terms.reduce((score, term) => score + (text.toLowerCase().includes(term) ? 1 : 0), 0)
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  const selected: string[] = [];
  for (const item of scored) {
    if (!selected.some((existing) => existing.toLowerCase() === item.text.toLowerCase())) selected.push(item.text);
    if (selected.length >= 5) break;
  }
  return selected.length ? selected : candidates.slice(0, 3);
}

function tokenize(value: string) {
  return new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2));
}
function overlap(left: Set<string>, right: Set<string>) {
  if (!left.size || !right.size) return 0;
  let matches = 0;
  for (const term of left) if (right.has(term)) matches++;
  return matches / Math.max(left.size, right.size);
}
function learnFromFeedback(question: string, signals: any[]) {
  const questionTokens = tokenize(question);
  const sourceWeights = new Map<string, number>();
  const questionWeights = new Map<string, number>();
  let applied = 0;
  for (const signal of signals) {
    const base = signal.rating === 'helpful' ? 0.16 : -0.22;
    const reviewAdjustment = signal.review_status === 'search_issue' ? -0.08 : signal.review_status === 'answer_issue' ? -0.12 : signal.review_status === 'sop_gap' ? -0.16 : 0;
    const similarity = overlap(questionTokens, tokenize(String(signal.question ?? '')));
    if (similarity < 0.15) continue;
    applied++;
    const weight = (base + reviewAdjustment) * (0.5 + similarity);
    for (const source of Array.isArray(signal.source_refs) ? signal.source_refs : []) {
      const key = [source?.part, source?.page, source?.section].join('|');
      sourceWeights.set(key, (sourceWeights.get(key) ?? 0) + weight);
    }
    for (const term of tokenize(String(signal.question ?? ''))) {
      questionWeights.set(term, (questionWeights.get(term) ?? 0) + weight * 0.25);
    }
  }
  return { sourceWeights, questionWeights, applied };
}
function adaptiveScore(source: any, question: string, learned: any) {
  const key = [source.part, source.page_number, source.section_title].join('|');
  const sourceWeight = learned.sourceWeights.get(key) ?? 0;
  const passageTokens = tokenize([source.section_title, source.content].join(' '));
  let termWeight = 0;
  for (const term of tokenize(question)) termWeight += (learned.questionWeights.get(term) ?? 0);
  return sourceWeight + termWeight * overlap(tokenize(question), passageTokens);
}

async function recordQuery(question: string, confidence: string, sourceRefs: any[]) {
  try {
    await admin.from('sop_query_events').insert({
      question: question.slice(0, 1200),
      confidence,
      source_refs: sourceRefs.slice(0, 10),
    });
  } catch (error) {
    console.error('Query telemetry failed:', error);
  }
}
