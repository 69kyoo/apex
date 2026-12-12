// =====================================================================
//  Supabase Edge Function: claude-usage
//  Valódi Claude-használati adat a kaszinó „Claude használat-monitorához”.
//
//  Adatforrás: Anthropic Admin API (Usage & Cost API) – hivatalos, támogatott.
//    GET /v1/organizations/usage_report/messages  (tokenek, modellenként)
//    GET /v1/organizations/cost_report            (költség USD-ben)
//  Az Admin API kulcs (sk-ant-admin…) CSAK itt, a szerveren van, titokként
//  tárolva; a böngésző soha nem látja.
//
//  FONTOS: a claude.ai előfizetés (Pro/Max) üzenet-keretére nincs nyilvános
//  API. Ez a függvény a szervezet API-használatát mutatja; ha be van állítva
//  havi keret (CLAUDE_MONTHLY_BUDGET_USD), abból számol „maradékot”, és ezt
//  a válasz egyértelműen „saját keret”-ként jelöli.
//
//  Telepítés:
//    supabase secrets set ANTHROPIC_ADMIN_KEY=sk-ant-admin...
//    supabase secrets set CLAUDE_MONTHLY_BUDGET_USD=50        (opcionális)
//    supabase secrets set CLAUDE_USAGE_PUBLIC=false           (true = minden bejelentkezett látja)
//    supabase functions deploy claude-usage
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN_KEY = Deno.env.get('ANTHROPIC_ADMIN_KEY') || '';
const BUDGET = Number(Deno.env.get('CLAUDE_MONTHLY_BUDGET_USD') || '') || null;
const PUBLIC = (Deno.env.get('CLAUDE_USAGE_PUBLIC') || '').toLowerCase() === 'true';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SB_ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const API = 'https://api.anthropic.com/v1/organizations';
const CACHE_MS = 5 * 60 * 1000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

let cache: { at: number; data: unknown } | null = null;

async function anthropic(path: string, params: Record<string, string | string[]>) {
  const out: any[] = [];
  let page: string | null = null;
  for (let i = 0; i < 4; i++) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach(x => q.append(k, x));
    if (page) q.set('page', page);
    const res = await fetch(`${API}${path}?${q}`, { headers: { 'x-api-key': ADMIN_KEY, 'anthropic-version': '2023-06-01' } });
    if (!res.ok) {
      const t = await res.text();
      throw Object.assign(new Error(`Anthropic API ${res.status}`), { status: res.status, detail: t.slice(0, 300) });
    }
    const body = await res.json();
    out.push(...(body.data || []));
    if (!body.has_more || !body.next_page) break;
    page = body.next_page;
  }
  return out;
}

async function collect() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const resetAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const starting_at = monthStart.toISOString();

  const [usage, cost] = await Promise.all([
    anthropic('/usage_report/messages', { starting_at, bucket_width: '1d', limit: '31', 'group_by[]': ['model'] }),
    anthropic('/cost_report', { starting_at, bucket_width: '1d', limit: '31' }).catch(e => { console.error('cost_report', e.message); return null; }),
  ]);

  const zero = () => ({ input: 0, output: 0, cache_read: 0, cache_write: 0 });
  const month = zero(), today = zero();
  const models = new Map<string, ReturnType<typeof zero>>();
  const days: { day: string; tokens: number; cost_usd: number }[] = [];
  for (const b of usage) {
    let dayTotal = 0;
    for (const r of b.results || []) {
      const t = {
        input: r.uncached_input_tokens || 0,
        output: r.output_tokens || 0,
        cache_read: r.cache_read_input_tokens || 0,
        cache_write: (r.cache_creation?.ephemeral_1h_input_tokens || 0) + (r.cache_creation?.ephemeral_5m_input_tokens || 0),
      };
      for (const k of Object.keys(t) as (keyof typeof t)[]) { month[k] += t[k]; if (new Date(b.starting_at) >= dayStart) today[k] += t[k]; }
      const m = models.get(r.model || 'ismeretlen') || zero();
      for (const k of Object.keys(t) as (keyof typeof t)[]) m[k] += t[k];
      models.set(r.model || 'ismeretlen', m);
      dayTotal += t.input + t.output + t.cache_read + t.cache_write;
    }
    days.push({ day: String(b.starting_at).slice(0, 10), tokens: dayTotal, cost_usd: 0 });
  }
  let costUsd: number | null = null, costToday: number | null = null;
  if (cost) {
    costUsd = 0; costToday = 0;
    for (const b of cost) {
      const cents = (b.results || []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0);
      costUsd += cents / 100;
      if (new Date(b.starting_at) >= dayStart) costToday += cents / 100;
      const d = days.find(x => x.day === String(b.starting_at).slice(0, 10)); if (d) d.cost_usd = Math.round(cents) / 100;
    }
  }
  const total = (t: ReturnType<typeof zero>) => t.input + t.output + t.cache_read + t.cache_write;
  return {
    configured: true,
    source: 'anthropic_admin_api',
    scope: 'organization_api',
    period: { start: starting_at, end: now.toISOString(), reset_at: resetAt.toISOString() },
    tokens: { ...month, total: total(month) },
    today: { ...today, total: total(today), cost_usd: costToday },
    cost: costUsd == null ? null : { usd: Math.round(costUsd * 100) / 100 },
    budget: BUDGET && costUsd != null ? { usd: BUDGET, used_usd: Math.round(costUsd * 100) / 100, remaining_usd: Math.max(0, Math.round((BUDGET - costUsd) * 100) / 100), pct: Math.min(100, Math.round(costUsd / BUDGET * 1000) / 10), kind: 'self_set' } : null,
    models: [...models.entries()].map(([model, t]) => ({ model, ...t, total: total(t) })).sort((a, b) => b.total - a.total).slice(0, 6),
    days,
    fetched_at: now.toISOString(),
    // a felhasználói (claude.ai) előfizetés üzenet-kerete nem érhető el nyilvános API-n
    subscription_limits: null,
  };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') || '';
  const sb = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json({ error: 'not_signed_in' }, 401);
  if (!PUBLIC) {
    const { data: admin } = await sb.rpc('is_admin');
    if (admin !== true) return json({ error: 'admin_only' }, 403);
  }
  if (!ADMIN_KEY) return json({ configured: false, reason: 'no_admin_key' });
  const force = new URL(req.url).searchParams.has('force');
  if (cache && !force && Date.now() - cache.at < CACHE_MS) return json({ ...(cache.data as object), cached: true });
  try {
    const data = await collect();
    cache = { at: Date.now(), data };
    return json(data);
  } catch (e) {
    const status = (e as any).status;
    return json({ configured: true, error: status === 401 || status === 403 ? 'invalid_admin_key' : 'upstream_error', detail: (e as Error).message }, 502);
  }
});
