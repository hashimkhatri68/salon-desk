// Owner-only staff account management. Needs the service role key, so it
// runs server-side as a Supabase Edge Function (Deno).
//
// Staff sign in with: shop code + username + PIN. Under the hood that is a
// normal Supabase auth user with a synthetic email, so RLS, sessions and
// token refresh all work the same as for the owner.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-salon-id',
};

export const staffEmail = (shopCode: string, username: string) =>
  `${username.toLowerCase()}.${shopCode.toLowerCase()}@staff.salon-app.local`;
// Keyed by the shop's fixed login_key (not the changeable shop code). Supabase needs >= 6 chars; the key pads short PINs. Sign-in attempts are rate limited by Supabase Auth.
export const staffPassword = (shopCode: string, pin: string) => `${shopCode.toUpperCase()}-${pin}`;

type Body =
  | { action: 'create'; name: string; username: string; pin: string; role: 'barber' | 'cashier' }
  | { action: 'reset_pin'; employee_id: string; pin: string }
  | { action: 'set_active'; employee_id: string; active: boolean };

/** New projects expose keys as JSON dictionaries; older ones as single legacy keys. */
function pickKey(dictVar: string, legacyVar: string): string {
  const dict = Deno.env.get(dictVar);
  if (dict) {
    try {
      const parsed = JSON.parse(dict) as Record<string, string>;
      const key = parsed['default'] ?? Object.values(parsed)[0];
      if (key) return key;
    } catch { /* fall through to legacy */ }
  }
  return Deno.env.get(legacyVar) ?? '';
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, pickKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    });
    const caller = createClient(url, pickKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
      // x-salon-id: the salon picked on the owner's device (owners can have several salons)
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '', 'x-salon-id': req.headers.get('x-salon-id') ?? '' } },
      auth: { persistSession: false },
    });

    const { data: me, error: meErr } = await caller.rpc('current_employee');
    if (meErr || !me?.id) return json(401, { error: 'Sign in again' });
    if (me.role !== 'owner') return json(403, { error: 'Only the owner can manage staff' });

    const { data: biz } = await admin.from('businesses').select('login_key').eq('id', me.business_id).single();
    if (!biz) return json(404, { error: 'Shop not found' });

    const body = (await req.json()) as Body;
    // New and reset PINs are exactly 4 digits. Older 5-6 digit PINs keep working until the owner resets them.
    const pinOk = (pin: string) => /^\d{4}$/.test(pin);

    if (body.action === 'create') {
      const username = body.username?.trim().toLowerCase();
      if (!body.name?.trim()) return json(400, { error: 'Name is required' });
      if (!/^[a-z0-9_]{2,20}$/.test(username ?? '')) return json(400, { error: 'Username: 2-20 letters, numbers or _' });
      if (!pinOk(body.pin)) return json(400, { error: 'PIN must be 4 digits' });
      if (!['barber', 'cashier'].includes(body.role)) return json(400, { error: 'Role must be barber or cashier' });

      const { data: created, error } = await admin.auth.admin.createUser({
        email: staffEmail(biz.login_key, username),
        password: staffPassword(biz.login_key, body.pin),
        email_confirm: true,
        user_metadata: { name: body.name.trim(), staff: true },
      });
      if (error) {
        const taken = /already/i.test(error.message);
        return json(400, { error: taken ? 'That username is taken' : error.message });
      }
      const { data: employeeId, error: linkErr } = await admin.rpc('link_staff_account', {
        p_business: me.business_id, p_user: created.user.id, p_name: body.name,
        p_username: username, p_role: body.role, p_actor: me.id,
      });
      if (linkErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        return json(400, { error: linkErr.message });
      }
      return json(200, { employee_id: employeeId });
    }

    // Both remaining actions target an existing employee of this shop.
    const { data: emp } = await admin.from('employees')
      .select('id, user_id, role, business_id').eq('id', body.employee_id).single();
    if (!emp || emp.business_id !== me.business_id || !emp.user_id) return json(404, { error: 'Employee not found' });
    if (emp.role === 'owner') return json(400, { error: 'Use the owner account settings instead' });

    if (body.action === 'reset_pin') {
      if (!pinOk(body.pin)) return json(400, { error: 'PIN must be 4 digits' });
      const { error } = await admin.auth.admin.updateUserById(emp.user_id, {
        password: staffPassword(biz.login_key, body.pin),
      });
      if (error) return json(400, { error: error.message });
      await admin.from('audit_log').insert({
        business_id: me.business_id, actor_id: me.id, action: 'employee.reset_pin', entity: 'employee', entity_id: emp.id,
      });
      return json(200, { ok: true });
    }

    if (body.action === 'set_active') {
      // Blocks sign-in immediately; history stays linked to the employee.
      const { error } = await admin.auth.admin.updateUserById(emp.user_id, {
        ban_duration: body.active ? 'none' : '876000h',
      });
      if (error) return json(400, { error: error.message });
      const { error: rpcErr } = await caller.rpc('set_employee_active', { p_employee: emp.id, p_active: body.active });
      if (rpcErr) return json(400, { error: rpcErr.message });
      return json(200, { ok: true });
    }

    return json(400, { error: 'Unknown action' });
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
