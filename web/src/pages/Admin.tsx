import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Select, Spinner, useToast } from '../components/ui';
import { ROLE_LABELS, type Profile, type Role } from '../lib/types';

interface AuditRow { id: number; action: string; entity: string; entity_id: string | null; created_at: string; details: Record<string, unknown> }

export default function Admin() {
  const { isAdmin, profile } = useAuth();
  const { push } = useToast();
  const [users, setUsers] = useState<Profile[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [counts, setCounts] = useState({ teams: 0, tournaments: 0, players: 0, matches: 0 });
  const [loading, setLoading] = useState(true);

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
        <div className="card-head"><h2>المستخدمين ({users.length})</h2></div>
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
