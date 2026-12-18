import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Confirm, Empty, Field, Input, Modal, Select, Spinner, TeamLogo, useToast } from '../components/ui';
import MatchCard from '../components/MatchCard';
import FavButton from '../components/FavButton';
import { FORMAT_LABELS, POSITION_LABELS, type MatchRow, type Player, type Position, type Team } from '../lib/types';

const emptyPlayer = { full_name: '', jersey_number: '', position: '' as Position | '', birth_date: '', city: '', is_captain: false };

export default function TeamDetail() {
  const { id } = useParams<{ id: string }>();
  const { profile, isAdmin } = useAuth();
  const { push } = useToast();
  const [team, setTeam] = useState<Team | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [summary, setSummary] = useState<{ played: number; won: number; drawn: number; lost: number; goals_for: number; goals_against: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [openPlayer, setOpenPlayer] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [form, setForm] = useState(emptyPlayer);
  const [delId, setDelId] = useState<string | null>(null);
  const [openTeam, setOpenTeam] = useState(false);
  const [teamForm, setTeamForm] = useState({ name: '', city: '', coach_name: '', manager_name: '', contact_phone: '', logo_url: '', founded_on: '' });

  const load = useCallback(async () => {
    if (!id) return;
    const [t, p, m, s] = await Promise.all([
      supabase.from('teams').select('*').eq('id', id).maybeSingle(),
      supabase.from('players').select('*').eq('team_id', id).order('jersey_number', { nullsFirst: false }),
      supabase.from('v_matches').select('*').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).order('kickoff_at', { ascending: false }).limit(20),
      supabase.rpc('get_team_summary', { p_team: id }),
    ]);
    setTeam((t.data as Team) ?? null);
    setPlayers((p.data as Player[]) ?? []);
    setMatches((m.data as MatchRow[]) ?? []);
    setSummary(Array.isArray(s.data) ? (s.data[0] ?? null) : null);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;
  if (!team) return <Empty title="الفريق مش موجود" />;

  const canManage = isAdmin || team.owner_id === profile?.id;

  const savePlayer = async () => {
    if (!form.full_name.trim()) { push('اكتب اسم اللاعب', 'error'); return; }
    const payload = {
      team_id: team.id,
      full_name: form.full_name.trim(),
      jersey_number: form.jersey_number ? Number(form.jersey_number) : null,
      position: form.position || null,
      birth_date: form.birth_date || null,
      city: form.city.trim() || null,
      is_captain: form.is_captain,
    };
    const res = editing
      ? await supabase.from('players').update(payload).eq('id', editing.id)
      : await supabase.from('players').insert(payload);
    if (res.error) { push(res.error.message, 'error'); return; }
    push(editing ? 'تم تعديل اللاعب' : 'تم إضافة اللاعب');
    setOpenPlayer(false); setEditing(null); setForm(emptyPlayer);
    load();
  };

  const removePlayer = async () => {
    if (!delId) return;
    const { error } = await supabase.from('players').delete().eq('id', delId);
    setDelId(null);
    if (error) { push(error.message, 'error'); return; }
    push('تم حذف اللاعب');
    load();
  };

  const saveTeam = async () => {
    const { error } = await supabase.from('teams').update({
      name: teamForm.name.trim(),
      city: teamForm.city.trim() || null,
      coach_name: teamForm.coach_name.trim() || null,
      manager_name: teamForm.manager_name.trim() || null,
      contact_phone: teamForm.contact_phone.trim() || null,
      logo_url: teamForm.logo_url.trim() || null,
      founded_on: teamForm.founded_on || null,
    }).eq('id', team.id);
    if (error) { push(error.message, 'error'); return; }
    push('تم حفظ بيانات الفريق');
    setOpenTeam(false);
    load();
  };

  return (
    <div>
      <Card>
        <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
          <TeamLogo name={team.name} url={team.logo_url} size="lg" />
          <div style={{ flex: 1 }}>
            <h1 style={{ marginBottom: 2 }}>{team.name}</h1>
            <small className="muted">{team.city ?? '—'} · {FORMAT_LABELS[team.format]}</small>
            <div className="row wrap mt">
              {team.coach_name ? <Badge>المدرب: {team.coach_name}</Badge> : null}
              {team.manager_name ? <Badge>المدير: {team.manager_name}</Badge> : null}
              {team.contact_phone ? <Badge>{team.contact_phone}</Badge> : null}
            </div>
          </div>
          <FavButton teamId={team.id} />
          {canManage ? (
            <Button variant="ghost" size="sm" onClick={() => {
              setTeamForm({
                name: team.name, city: team.city ?? '', coach_name: team.coach_name ?? '', manager_name: team.manager_name ?? '',
                contact_phone: team.contact_phone ?? '', logo_url: team.logo_url ?? '', founded_on: team.founded_on ?? '',
              });
              setOpenTeam(true);
            }}>تعديل</Button>
          ) : null}
        </div>
      </Card>

      {summary ? (
        <div className="grid cols-3 mt">
          <div className="stat"><div className="n">{summary.played}</div><div className="l">مباريات</div></div>
          <div className="stat"><div className="n">{summary.won}</div><div className="l">فوز</div></div>
          <div className="stat"><div className="n">{summary.drawn}</div><div className="l">تعادل</div></div>
          <div className="stat"><div className="n">{summary.lost}</div><div className="l">خسارة</div></div>
          <div className="stat"><div className="n">{summary.goals_for}</div><div className="l">أهداف له</div></div>
          <div className="stat"><div className="n">{summary.goals_against}</div><div className="l">أهداف عليه</div></div>
        </div>
      ) : null}

      <Card>
        <div className="card-head">
          <h2>اللاعبين ({players.length})</h2>
          {canManage ? <Button size="sm" onClick={() => { setEditing(null); setForm(emptyPlayer); setOpenPlayer(true); }}>+ لاعب</Button> : null}
        </div>
        {players.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>#</th><th className="team-cell">اللاعب</th><th>المركز</th><th>الحالة</th>{canManage ? <th></th> : null}</tr></thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.id}>
                    <td>{p.jersey_number ?? '—'}</td>
                    <td className="team-cell">
                      <Link to={`/players/${p.id}`} style={{ fontWeight: 700 }}>{p.full_name}</Link>
                      {p.is_captain ? <span className="badge primary" style={{ marginInlineStart: 6 }}>كابتن</span> : null}
                    </td>
                    <td>{p.position ? POSITION_LABELS[p.position] : '—'}</td>
                    <td>{p.status === 'active' ? 'متاح' : p.status === 'injured' ? 'مصاب' : 'منتهي'}</td>
                    {canManage ? (
                      <td>
                        <div className="row" style={{ justifyContent: 'center' }}>
                          <Button variant="ghost" size="sm" onClick={() => {
                            setEditing(p);
                            setForm({ full_name: p.full_name, jersey_number: p.jersey_number?.toString() ?? '', position: (p.position ?? '') as Position | '', birth_date: p.birth_date ?? '', city: p.city ?? '', is_captain: p.is_captain });
                            setOpenPlayer(true);
                          }}>تعديل</Button>
                          <Button variant="ghost" size="sm" onClick={() => setDelId(p.id)}>حذف</Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon="👕" title="مفيش لاعبين" sub={canManage ? 'ضيف أول لاعب في الفريق' : 'الفريق لسه مضافش لاعبين'} />}
      </Card>

      <Card>
        <div className="card-head"><h2>مباريات الفريق</h2></div>
        {matches.length ? matches.map((m) => <MatchCard key={m.id} m={m} />) : <Empty icon="⚽" title="مفيش مباريات" />}
      </Card>

      <Modal open={openPlayer} onClose={() => setOpenPlayer(false)} title={editing ? 'تعديل اللاعب' : 'لاعب جديد'}>
        <Field label="الاسم *"><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
        <div className="field-row">
          <Field label="رقم القميص"><Input type="number" value={form.jersey_number} onChange={(e) => setForm({ ...form, jersey_number: e.target.value })} min={1} max={99} /></Field>
          <Field label="المركز">
            <Select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as Position | '' })}>
              <option value="">—</option>
              {(Object.keys(POSITION_LABELS) as Position[]).map((p) => <option key={p} value={p}>{POSITION_LABELS[p]}</option>)}
            </Select>
          </Field>
        </div>
        <div className="field-row">
          <Field label="تاريخ الميلاد"><Input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} /></Field>
          <Field label="المدينة"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
        </div>
        <label className="row" style={{ gap: 8, marginBottom: 12 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={form.is_captain} onChange={(e) => setForm({ ...form, is_captain: e.target.checked })} />
          <span>قائد الفريق</span>
        </label>
        <Button className="block" onClick={savePlayer}>{editing ? 'حفظ التعديل' : 'إضافة اللاعب'}</Button>
      </Modal>

      <Modal open={openTeam} onClose={() => setOpenTeam(false)} title="تعديل بيانات الفريق">
        <Field label="اسم الفريق"><Input value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} /></Field>
        <div className="field-row">
          <Field label="المدينة"><Input value={teamForm.city} onChange={(e) => setTeamForm({ ...teamForm, city: e.target.value })} /></Field>
          <Field label="رقم التواصل"><Input value={teamForm.contact_phone} onChange={(e) => setTeamForm({ ...teamForm, contact_phone: e.target.value })} /></Field>
        </div>
        <div className="field-row">
          <Field label="المدرب"><Input value={teamForm.coach_name} onChange={(e) => setTeamForm({ ...teamForm, coach_name: e.target.value })} /></Field>
          <Field label="مدير الفريق"><Input value={teamForm.manager_name} onChange={(e) => setTeamForm({ ...teamForm, manager_name: e.target.value })} /></Field>
        </div>
        <Field label="لينك الشعار"><Input value={teamForm.logo_url} onChange={(e) => setTeamForm({ ...teamForm, logo_url: e.target.value })} dir="ltr" /></Field>
        <Button className="block" onClick={saveTeam}>حفظ</Button>
      </Modal>

      <Confirm open={!!delId} title="حذف اللاعب" body="اللاعب هيتشال من الفريق نهائيًا. متأكد؟" confirmText="حذف" onCancel={() => setDelId(null)} onConfirm={removePlayer} />
      <div className="mt"><Link to="/teams" className="small muted">← كل الفرق</Link></div>
    </div>
  );
}
