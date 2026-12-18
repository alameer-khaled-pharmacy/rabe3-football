// Admin-only account provisioning for Rabe3 Football.
// Verifies the caller's JWT, checks the caller is an app admin, then creates
// the account with a one-time password the admin hands over.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function randomPassword(len = 14) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const sym = '!@#$%';
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  return out + sym[arr[0] % sym.length] + '7a';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return json({ error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(url, service);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', userData.user.id).maybeSingle();
  if (!prof || prof.role !== 'admin') return json({ error: 'forbidden' }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const fullName = String(body.full_name ?? '').trim();
  const role = String(body.role ?? 'fan');
  const phone = body.phone ? String(body.phone).trim() : null;
  const city = body.city ? String(body.city).trim() : null;

  const allowed = ['organizer', 'coach', 'player', 'referee', 'fan', 'admin'];
  if (!email.includes('@') || !fullName) return json({ error: 'الاسم والإيميل مطلوبين' }, 400);
  if (!allowed.includes(role)) return json({ error: 'دور غير معروف' }, 400);

  const password = randomPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role: role === 'admin' ? 'fan' : role, phone, city },
  });
  if (createErr || !created.user) {
    const msg = createErr?.message?.includes('already') ? 'الإيميل ده متسجل قبل كده' : createErr?.message ?? 'فشل إنشاء الحساب';
    return json({ error: msg }, 400);
  }

  const { error: upErr } = await admin
    .from('profiles')
    .update({ role, full_name: fullName, phone, city })
    .eq('id', created.user.id);
  if (upErr) return json({ error: upErr.message }, 400);

  await admin.from('audit_log').insert({
    actor_id: userData.user.id,
    action: 'invite_user',
    entity: 'profiles',
    entity_id: created.user.id,
    details: { email, role },
  });

  return json({ id: created.user.id, email, role, temp_password: password }, 200);
});
