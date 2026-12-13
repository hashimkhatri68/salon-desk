// Owner-only: reads a photo or PDF of a salon price list and returns the
// services and prices on it. Nothing is saved here; the app shows the list to
// the owner to check and edit first.
//
// Needs the secret ANTHROPIC_API_KEY (Supabase > Edge Functions > Secrets).
import Anthropic from 'npm:@anthropic-ai/sdk@1';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-salon-id',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function pickKey(dictVar: string, legacyVar: string): string {
  const dict = Deno.env.get(dictVar);
  if (dict) {
    try {
      const parsed = JSON.parse(dict) as Record<string, string>;
      const key = parsed['default'] ?? Object.values(parsed)[0];
      if (key) return key;
    } catch { /* fall through */ }
  }
  return Deno.env.get(legacyVar) ?? '';
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];
const MAX_BASE64 = 14_000_000; // about 10 MB of file

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'currency'],
  properties: {
    currency: { type: ['string', 'null'], description: 'Currency shown on the list, e.g. QAR, or null' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'price'],
        properties: {
          name: { type: 'string' },
          price: { type: ['number', 'null'] },
        },
      },
    },
  },
};

const PROMPT = `This is the price list of a barber shop or beauty salon.
List every service on it with its price.
- name: the service name as written. If it is written in both English and Arabic, give the English name. Keep it short, without the price or currency.
- price: the number only. For a range or "from" price, give the lowest number. If no price is shown, use null.
- If a service has prices for different sizes or types (for example adult and child), list each as its own item, like "Haircut (child)".
- Skip headings, phone numbers, addresses and notes that are not services.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const caller = createClient(url, pickKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '', 'x-salon-id': req.headers.get('x-salon-id') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: me, error: meErr } = await caller.rpc('current_employee');
    if (meErr || !me?.id) return json(401, { error: 'Sign in again' });
    if (me.role !== 'owner') return json(403, { error: 'Only the owner can import a price list' });

    if (!Deno.env.get('ANTHROPIC_API_KEY')) return json(503, { error: 'Price list reading is not switched on yet.' });

    const body = (await req.json()) as { file_base64?: string; mime_type?: string };
    const data = (body.file_base64 ?? '').replace(/\s/g, '');
    const mime = (body.mime_type ?? '').toLowerCase();
    if (!data) return json(400, { error: 'No file received' });
    if (data.length > MAX_BASE64) return json(413, { error: 'That file is too large. Use a file under 10 MB.' });

    let file: Anthropic.Beta.BetaContentBlockParam;
    if (mime === 'application/pdf') {
      file = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } };
    } else if ((IMAGE_TYPES as readonly string[]).includes(mime)) {
      if (data.length > 6_900_000) return json(413, { error: 'That photo is too large. Take the photo again, or use a smaller picture.' });
      file = { type: 'image', source: { type: 'base64', media_type: mime as ImageType, data } };
    } else {
      return json(400, { error: 'Use a photo (JPG or PNG) or a PDF.' });
    }

    const client = new Anthropic(); // reads ANTHROPIC_API_KEY
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: [file, { type: 'text', text: PROMPT }] }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === 'refusal') return json(422, { error: 'Could not read that file. Try a clearer photo.' });
    if (response.stop_reason === 'max_tokens') return json(422, { error: 'That list is too long to read in one go. Try one page at a time.' });
    const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const parsed = JSON.parse(text) as { currency: string | null; items: { name: string; price: number | null }[] };
    const items = (parsed.items ?? [])
      .map((i) => ({ name: String(i.name ?? '').trim().slice(0, 80), price: typeof i.price === 'number' && i.price >= 0 ? Math.round(i.price * 100) / 100 : null }))
      .filter((i) => i.name.length > 0);
    return json(200, { items, currency: parsed.currency ?? null });
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      console.error('anthropic', e.status, e.message);
      if (e.status === 401) return json(503, { error: 'Price list reading is not set up correctly.' });
      if (e.status === 429 || e.status === 529) return json(503, { error: 'Busy right now. Try again in a minute.' });
      return json(502, { error: 'Could not read that file. Try again.' });
    }
    console.error(e);
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
