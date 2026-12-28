import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, x-retry-count, content-type, x-sop-access-code, x-sop-owner-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' } });
}

function equalSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function requireCode(req: Request, owner = false) {
  const expected = Deno.env.get(owner ? 'SOP_OWNER_CODE' : 'SOP_TEAM_CODE') ?? '';
  const received = req.headers.get(owner ? 'x-sop-owner-code' : 'x-sop-access-code') ?? '';
  if (!expected || !equalSecret(received, expected)) throw new Error(owner ? 'Owner code is missing or incorrect.' : 'Team access code is missing or incorrect.');
}

// Supabase now injects project secret keys as a JSON object. Keep the service
// credential on the Edge Function side; never expose it to the browser.
const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
const adminKey = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!adminKey) throw new Error('The Supabase server key is unavailable to this function.');

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, adminKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function embedding(input: string) {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) throw new Error('OPENAI_API_KEY is not configured for the Edge Functions.');
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('OPENAI_EMBEDDING_MODEL') || 'text-embedding-3-small', input }),
  });
  if (!response.ok) throw await embeddingError(response);
  const result = await response.json();
  return result.data[0].embedding as number[];
}

export async function embeddings(inputs: string[]) {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) throw new Error('OPENAI_API_KEY is not configured for the Edge Functions.');
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('OPENAI_EMBEDDING_MODEL') || 'text-embedding-3-small', input: inputs }),
  });
  if (!response.ok) throw await embeddingError(response);
  const result = await response.json();
  return (result.data as Array<{index:number,embedding:number[]}>).sort((a,b)=>a.index-b.index).map(x=>x.embedding);
}

async function embeddingError(response: Response) {
  let info: any = {};
  try { info = (await response.json()).error ?? {}; } catch {}
  const code = String(info.code ?? info.type ?? 'unknown');
  if (['insufficient_quota','billing_hard_limit_reached','organization_usage_limit_exceeded','organization_spend_limit_exceeded','project_spend_limit_exceeded','credit_balance_exhausted','api_key_spend_limit_exceeded'].includes(code)) {
    return new Error(`OpenAI API blocked this request (${code}). Check the API billing balance and the organization, project, and API-key spend limits before retrying.`);
  }
  if (code === 'rate_limit_exceeded') {
    return new Error('OpenAI API rate limit reached. Wait a minute and retry.');
  }
  if (response.status === 401) {
    return new Error('OpenAI rejected the API key. Check that OPENAI_API_KEY is an active API key, then replace the Supabase secret.');
  }
  const message = typeof info.message === 'string' ? info.message.slice(0,180) : '';
  return new Error(`OpenAI embeddings failed (${response.status}; ${code})${message ? `: ${message}` : '.'}`);
}
