import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Spinner, useToast } from '../components/ui';
import { ROLE_LABELS, type Profile, type Role } from '../lib/types';

interface AuditRow { id: number; action: string; entity: string; entity_id: string | null; created_at: string; details: Record<string, unknown> }

export default function Admin() {
  const { isAdmin, profile } = useAuth();
  const { push } = useToast();
  const [users, setUsers] = useState<Profile[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [counts, setCounts] = useState({ teams: 0, tournaments: 0, players: 0, matches: 0 });
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteForm, setInviteForm] = useState({ full_name: '', email: '', role: 'organizer' as Role, phone: '', city: '' });
  const [invited, setInvited] = useState<{ email: string; password: string; role: Role } | null>(null);

  const load = async () => {
    const [u, a, teams, tours, players, matches] = await Promise.all([
      supabase.from('v_profiles_public').select('id,full_name,avatar_url,role,city').order('role'),
      supabase.from('audit_log').select('id,action,entity,entity_id,created_at,details').order('created_at', { ascending: false }).limit(30),
      supabase.from('teams').select('id', { count: 'exact', head: true }),
      supabase.from('tournaments').select('id', { count: 'exact', head: true }),
      supabase.from('players').select('id', { count: 'exact', head: true }),
      supabase.from('matches').select('id', { count: 'exact', head: true }),
    ]);
    setUsers((u.data as unknown as Profile[]) ?? []);
    setAudit((a.data as unknown as AuditRow[]) ?? []);
    setCounts({ teams: teams.count ?? 0, tournaments: tours.count ?? 0, players: players.count ?? 0, matches: matches.count ?? 0 });
    setLoading(false);
  };

  useEffect(() => { if (isAdmin) load(); else setLoading(false); }, [isAdmin]);

  if (!isAdmin) return <Empty icon="🔒" title="الصفحة دي لمدير التطبيق فقط" />;
  if (loading) return <Spinner />;

  const setRole = async (id: string, role: Role) => {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
    if (error) { push(error.message, 'error'); return; }
    push('تم تحديث الصلاحية');
    load();
  };

  return (
    <div>
      <h1>إدارة التطبيق</h1>

      <div className="grid cols-3 mb">
        <div className="stat"><div className="n">{counts.teams}</div><div className="l">فريق</div></div>
        <div className="stat"><div className="n">{counts.tournaments}</div><div className="l">بطولة</div></div>
        <div className="stat"><div className="n">{counts.players}</div><div className="l">لاعب</div></div>
        <div className="stat"><div className="n">{counts.matches}</div><div className="l">مباراة</div></div>
      </div>

      <Card>
        <div className="card-head">
          <h2>المستخدمين ({users.length})</h2>
          <Button size="sm" onClick={() => { setInvited(null); setInviteOpen(true); }}>+ مستخدم جديد</Button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th className="team-cell">الاسم</th><th>المدينة</th><th>الصلاحية</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="team-cell">
                    <span style={{ fontWeight: 700 }}>{u.full_name || 'بدون اسم'}</span>
                    {u.id === profile?.id ? <Badge kind="primary" >أنت</Badge> : null}
                  </td>
                  <td>{u.city ?? '—'}</td>
                  <td>
                    <Select value={u.role} onChange={(e) => setRole(u.id, e.target.value as Role)} style={{ width: 'auto', padding: '6px 8px' }}>
                      {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="card-head"><h2>سجل التعديلات</h2></div>
        {audit.length ? (
          <div className="stack">
            {audit.map((a) => (
              <div key={a.id} className="row between small">
                <span>
                  <Badge>{a.action}</Badge> <span className="muted">{a.entity}</span>
                  {a.details?.home_score !== undefined ? <span className="muted"> · {String(a.details.home_score)}-{String(a.details.away_score)}</span> : null}
                </span>
                <span className="muted">{new Date(a.created_at).toLocaleString('ar-EG')}</span>
              </div>
            ))}
          </div>
        ) : <Empty icon="📝" title="مفيش عمليات مسجلة" />}
      </Card>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="إضافة مستخدم">
        {invited ? (
          <div>
            <p style={{ fontWeight: 800 }}>اتعمل الحساب. ابعت البيانات دي للمستخدم:</p>
            <div style={{ background: 'var(--surface-2)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
              <div className="small muted">الإيميل</div>
              <div style={{ direction: 'ltr', fontWeight: 700, marginBottom: 8 }}>{invited.email}</div>
              <div className="small muted">الباسورد المؤقت</div>
              <div style={{ direction: 'ltr', fontWeight: 900, fontFamily: 'monospace' }}>{invited.password}</div>
            </div>
            <p className="small muted">الباسورد بيظهر مرة واحدة بس. المستخدم يدخل بيه ويغيّره من «حسابي → تغيير الباسورد».</p>
            <Button
              className="block"
              onClick={async () => {
                try { await navigator.clipboard.writeText(`الإيميل: ${invited.email}\nالباسورد: ${invited.password}`); push('اتنسخ'); } catch { push('انسخه يدوي', 'error'); }
              }}
            >نسخ البيانات</Button>
            <Button variant="ghost" className="block" style={{ marginTop: 8 }} onClick={() => setInviteOpen(false)}>تم</Button>
          </div>
        ) : (
          <div>
            <Field label="الاسم بالكامل"><Input value={inviteForm.full_name} onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })} /></Field>
            <Field label="الإيميل"><Input dir="ltr" value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} placeholder="name@example.com" /></Field>
            <Field label="الدور">
              <Select value={inviteForm.role} onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as Role })}>
                {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </Select>
            </Field>
            <div className="field-row">
              <Field label="الموبايل (اختياري)"><Input value={inviteForm.phone} onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })} inputMode="tel" /></Field>
              <Field label="المدينة (اختياري)"><Input value={inviteForm.city} onChange={(e) => setInviteForm({ ...inviteForm, city: e.target.value })} /></Field>
            </div>
            <Button
              className="block"
              disabled={inviting}
              onClick={async () => {
                if (!inviteForm.full_name.trim() || !inviteForm.email.includes('@')) { push('اكتب الاسم والإيميل', 'error'); return; }
                setInviting(true);
                const { data, error } = await supabase.functions.invoke('admin-create-user', { body: inviteForm });
                setInviting(false);
                if (error || (data as { error?: string })?.error) {
                  const msg = (data as { error?: string })?.error ?? error?.message ?? 'فشل إنشاء الحساب';
                  push(msg, 'error');
                  return;
                }
                const d = data as { email: string; temp_password: string; role: Role };
                setInvited({ email: d.email, password: d.temp_password, role: d.role });
                setInviteForm({ full_name: '', email: '', role: 'organizer', phone: '', city: '' });
                load();
              }}
            >{inviting ? 'جاري الإنشاء…' : 'إنشاء الحساب'}</Button>
          </div>
        )}
      </Modal>

      <Card>
        <h2>ملاحظات</h2>
        <ul className="small muted" style={{ paddingInlineStart: 18 }}>
          <li>النتائج والترتيب والإحصائيات بتتحسب من أحداث المباريات المعتمدة — مفيش إدخال يدوي.</li>
          <li>أي تعديل على أحداث مباراة بيتسجل في سجل التعديلات.</li>
          <li>الحكم المسؤول عن المباراة بيقدر يسجل الأحداث ويعتمد النتيجة.</li>
        </ul>
      </Card>
      <Button variant="ghost" onClick={load}>تحديث</Button>
    </div>
  );
}
