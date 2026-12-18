import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Field, Modal, Select, Spinner, Tabs, TeamLogo, useToast } from '../components/ui';
import MatchCard from '../components/MatchCard';
import FavButton from '../components/FavButton';
import { fmtDate } from '../lib/format';
import {
  FORMAT_LABELS, STAGE_LABELS, STATUS_LABELS, SYSTEM_LABELS,
  type MatchRow, type ScorerRow, type StandingRow, type Team, type Tournament, type TournamentStatus,
} from '../lib/types';

type Tab = 'overview' | 'teams' | 'fixtures' | 'standings' | 'scorers' | 'bracket' | 'referees';

interface TT { id: string; team_id: string; group_name: string | null; seed: number | null; teams: { name: string; logo_url: string | null } | null }

export default function TournamentDetail() {
  const { id } = useParams<{ id: string }>();
  const { profile, isAdmin } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [t, setT] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TT[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [scorers, setScorers] = useState<ScorerRow[]>([]);
  const [referees, setReferees] = useState<{ id: string; full_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [pickTeam, setPickTeam] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [tr, tt, ms, st, sc, refs] = await Promise.all([
      supabase.from('tournaments').select('*').eq('id', id).maybeSingle(),
      supabase.from('tournament_teams').select('id,team_id,group_name,seed,teams(name,logo_url)').eq('tournament_id', id),
      supabase.from('v_matches').select('*').eq('tournament_id', id).order('round').order('kickoff_at'),
      supabase.rpc('get_tournament_standings', { p_tournament: id }),
      supabase.rpc('get_tournament_scorers', { p_tournament: id }),
      supabase.from('v_profiles_public').select('id,full_name').eq('role', 'referee'),
    ]);
    setT((tr.data as Tournament) ?? null);
    setTeams((tt.data as unknown as TT[]) ?? []);
    setMatches((ms.data as MatchRow[]) ?? []);
    setStandings((st.data as StandingRow[]) ?? []);
    setScorers((sc.data as ScorerRow[]) ?? []);
    setReferees((refs.data as { id: string; full_name: string }[]) ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const openAdd = async () => {
    const { data } = await supabase.from('teams').select('*').order('name');
    setAllTeams((data as Team[]) ?? []);
    setAddOpen(true);
  };

  if (loading) return <Spinner />;
  if (!t) return <Empty title="البطولة مش موجودة" />;

  const canManage = isAdmin || t.organizer_id === profile?.id;
  const hasFixtures = matches.length > 0;

  const generate = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('fn_generate_fixtures', { p_tournament: t.id, p_start: t.starts_on ? new Date(t.starts_on).toISOString() : null });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push(`تم توليد ${(data as { matches_created: number })?.matches_created ?? 0} مباراة`);
    setTab('fixtures');
    load();
  };

  const advanceGroups = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('fn_advance_from_groups', { p_tournament: t.id });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push(`تم تأهل ${(data as { qualified: number })?.qualified ?? 0} فريق وبناء دور خروج المغلوب`);
    setTab('bracket');
    load();
  };

  const addTeam = async () => {
    if (!pickTeam) { push('اختار فريق', 'error'); return; }
    const { error } = await supabase.from('tournament_teams').insert({ tournament_id: t.id, team_id: pickTeam });
    if (error) { push(error.message, 'error'); return; }
    push('تم إضافة الفريق');
    setAddOpen(false); setPickTeam('');
    load();
  };

  const removeTeam = async (ttId: string) => {
    const { error } = await supabase.from('tournament_teams').delete().eq('id', ttId);
    if (error) { push(error.message, 'error'); return; }
    load();
  };

  const setStatus = async (status: TournamentStatus) => {
    const { error } = await supabase.from('tournaments').update({ status }).eq('id', t.id);
    if (error) { push(error.message, 'error'); return; }
    push('تم تحديث حالة البطولة');
    load();
  };

  const groupNames = Array.from(new Set(standings.map((s) => s.group_name).filter(Boolean))) as string[];
  const knockoutMatches = matches.filter((m) => m.stage !== 'group');
  const rounds = Array.from(new Set(matches.filter((m) => m.stage === 'group').map((m) => m.round))).sort((a, b) => a - b);

  const standingsTable = (rows: StandingRow[]) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th><th className="team-cell">الفريق</th><th>لعب</th><th>فوز</th><th>تعادل</th><th>خسارة</th>
            <th>له</th><th>عليه</th><th>+/-</th><th>نقاط</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.group_name ?? ''}-${r.team_id}`}>
              <td>{r.pos}</td>
              <td className="team-cell">
                <span className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
                  <TeamLogo name={r.team_name} url={r.team_logo} />
                  <span style={{ fontWeight: 700 }}>{r.team_name}</span>
                </span>
              </td>
              <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td>
              <td>{r.goals_for}</td><td>{r.goals_against}</td><td>{r.goal_diff}</td>
              <td style={{ fontWeight: 900 }}>{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <Card>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ marginBottom: 2 }}>{t.name}</h1>
            <small className="muted">{SYSTEM_LABELS[t.system]} · {FORMAT_LABELS[t.format]} · {t.city ?? 'بدون مدينة'}</small>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <FavButton tournamentId={t.id} />
            <Badge kind={t.status === 'live' ? 'live' : t.status === 'finished' ? 'ok' : 'primary'}>{STATUS_LABELS[t.status]}</Badge>
          </div>
        </div>
        <div className="row wrap mt">
          <Badge>{teams.length} فريق</Badge>
          <Badge>{matches.length} مباراة</Badge>
          {t.starts_on ? <Badge>من {fmtDate(t.starts_on)}</Badge> : null}
          {t.ends_on ? <Badge>إلى {fmtDate(t.ends_on)}</Badge> : null}
        </div>
        {canManage ? (
          <div className="row wrap mt">
            <Select value={t.status} onChange={(e) => setStatus(e.target.value as TournamentStatus)} style={{ width: 'auto' }}>
              {(Object.keys(STATUS_LABELS) as TournamentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </Select>
            {!hasFixtures ? <Button size="sm" disabled={busy || teams.length < 2} onClick={generate}>توليد جدول المباريات</Button> : null}
            <Link to={`/tournaments/${t.id}/draw`} className="btn sm soft">القرعة</Link>
            {t.system === 'groups_knockout' && hasFixtures && knockoutMatches.length === 0 ? (
              <Button size="sm" variant="soft" disabled={busy} onClick={advanceGroups}>تأهيل المتصدرين وبناء خروج المغلوب</Button>
            ) : null}
          </div>
        ) : null}
      </Card>

      <div className="mt">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'overview', label: 'نظرة عامة' },
            { key: 'teams', label: `الفرق (${teams.length})` },
            { key: 'fixtures', label: 'المباريات' },
            { key: 'standings', label: 'الترتيب' },
            { key: 'scorers', label: 'الهدافون' },
            ...(knockoutMatches.length ? [{ key: 'bracket' as Tab, label: 'خروج المغلوب' }] : []),
            ...(canManage ? [{ key: 'referees' as Tab, label: 'الحكام' }] : []),
          ]}
        />
      </div>

      {tab === 'overview' && (
        <Card>
          <h3>تفاصيل البطولة</h3>
          <div className="stack">
            <div className="row between"><span className="muted">نظام البطولة</span><span>{SYSTEM_LABELS[t.system]}</span></div>
            <div className="row between"><span className="muted">نوع الكرة</span><span>{FORMAT_LABELS[t.format]}</span></div>
            <div className="row between"><span className="muted">نقاط الفوز / التعادل</span><span>{t.points_win} / {t.points_draw}</span></div>
            {t.groups_count ? <div className="row between"><span className="muted">المجموعات</span><span>{t.groups_count} مجموعات · يتأهل {t.advance_per_group} من كل مجموعة</span></div> : null}
            {t.max_teams ? <div className="row between"><span className="muted">أقصى عدد فرق</span><span>{t.max_teams}</span></div> : null}
            {t.entry_fee ? <div className="row between"><span className="muted">رسوم الاشتراك</span><span>{t.entry_fee} ج.م</span></div> : null}
            {t.rules ? <div><div className="muted small">شروط المشاركة</div><p style={{ margin: 0 }}>{t.rules}</p></div> : null}
          </div>
        </Card>
      )}

      {tab === 'teams' && (
        <Card>
          <div className="card-head">
            <h2>الفرق المشاركة</h2>
            {canManage ? <Button size="sm" onClick={openAdd}>+ إضافة فريق</Button> : null}
          </div>
          {teams.length ? (
            <div className="stack">
              {teams.map((tt) => (
                <div key={tt.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <Link to={`/teams/${tt.team_id}`} className="row" style={{ gap: 10 }}>
                    <TeamLogo name={tt.teams?.name} url={tt.teams?.logo_url} />
                    <span style={{ fontWeight: 700 }}>{tt.teams?.name ?? '—'}</span>
                    {tt.group_name ? <Badge>{tt.group_name}</Badge> : null}
                  </Link>
                  {canManage && !hasFixtures ? <Button variant="ghost" size="sm" onClick={() => removeTeam(tt.id)}>حذف</Button> : null}
                </div>
              ))}
            </div>
          ) : <Empty icon="🛡️" title="مفيش فرق في البطولة" sub={canManage ? 'ضيف الفرق الأول وبعدين ولّد الجدول' : undefined} />}
        </Card>
      )}

      {tab === 'fixtures' && (
        <Card>
          {matches.length ? (
            <div className="stack">
              {rounds.map((r) => (
                <div key={r}>
                  <h3 className="muted small">الجولة {r}</h3>
                  {matches.filter((m) => m.stage === 'group' && m.round === r).map((m) => <MatchCard key={m.id} m={m} showTournament={false} />)}
                </div>
              ))}
            </div>
          ) : <Empty icon="📅" title="الجدول لسه متولّدش" sub={canManage ? 'ضيف الفرق واضغط «توليد جدول المباريات»' : 'المنظم لسه بيجهز الجدول'} />}
        </Card>
      )}

      {tab === 'standings' && (
        <Card>
          {standings.length ? (
            groupNames.length ? (
              <div className="stack">
                {groupNames.map((g) => (
                  <div key={g}>
                    <h3>{g}</h3>
                    {standingsTable(standings.filter((s) => s.group_name === g))}
                  </div>
                ))}
              </div>
            ) : standingsTable(standings)
          ) : <Empty icon="📊" title="الترتيب لسه فاضي" sub="بيتحسب أوتوماتيك بعد اعتماد نتائج المباريات" />}
        </Card>
      )}

      {tab === 'scorers' && (
        <Card>
          {scorers.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th className="team-cell">اللاعب</th><th>الفريق</th><th>أهداف</th><th>صناعة</th><th>صفراء</th><th>حمراء</th><th>مباريات</th></tr></thead>
                <tbody>
                  {scorers.map((s, i) => (
                    <tr key={s.player_id}>
                      <td>{i + 1}</td>
                      <td className="team-cell" style={{ fontWeight: 700 }}>{s.full_name}</td>
                      <td>{s.team_name ?? '—'}</td>
                      <td style={{ fontWeight: 900 }}>{s.goals}</td>
                      <td>{s.assists}</td>
                      <td>{s.yellow_cards}</td>
                      <td>{s.red_cards}</td>
                      <td>{s.matches_played}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty icon="🥅" title="لسه مفيش إحصائيات" sub="بتتحسب من أحداث المباريات المعتمدة" />}
        </Card>
      )}

      {tab === 'bracket' && (
        <Card>
          {knockoutMatches.length ? (
            <div className="stack">
              {Array.from(new Set(knockoutMatches.map((m) => m.round))).sort((a, b) => a - b).map((r) => (
                <div key={r}>
                  <h3>{STAGE_LABELS[knockoutMatches.find((m) => m.round === r)?.stage ?? 'final']}</h3>
                  {knockoutMatches.filter((m) => m.round === r).sort((a, b) => (a.bracket_slot ?? 0) - (b.bracket_slot ?? 0)).map((m) => <MatchCard key={m.id} m={m} showTournament={false} />)}
                </div>
              ))}
            </div>
          ) : <Empty icon="🏆" title="دور خروج المغلوب لسه متبناش" />}
        </Card>
      )}

      {tab === 'referees' && canManage && (
        <Card>
          <div className="card-head"><h2>تعيين الحكام</h2><Badge>{referees.length} حكم متاح</Badge></div>
          {referees.length === 0 ? (
            <Empty icon="🧑‍⚖️" title="مفيش حسابات حكام" sub="ضيف حكم من الإدارة → مستخدم جديد واختار الدور «حكم»" />
          ) : matches.length === 0 ? (
            <Empty icon="📅" title="مفيش مباريات" sub="ولّد الجدول الأول" />
          ) : (
            <div className="stack">
              {matches.map((m) => (
                <div key={m.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span className="small">
                    <span style={{ fontWeight: 700 }}>{m.home_team_name ?? '؟'} × {m.away_team_name ?? '؟'}</span>
                    <span className="muted"> · {fmtDate(m.kickoff_at)}</span>
                  </span>
                  <select
                    style={{ width: 'auto', padding: '6px 8px' }}
                    value={m.referee_id ?? ''}
                    onChange={async (e) => {
                      const { error } = await supabase.from('matches').update({ referee_id: e.target.value || null }).eq('id', m.id);
                      if (error) { push(error.message, 'error'); return; }
                      push('تم تعيين الحكم');
                      load();
                    }}
                  >
                    <option value="">— بدون حكم —</option>
                    {referees.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
                  </select>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة فريق للبطولة">
        <Field label="الفريق">
          <Select value={pickTeam} onChange={(e) => setPickTeam(e.target.value)}>
            <option value="">اختار فريق</option>
            {allTeams.filter((x) => !teams.some((tt) => tt.team_id === x.id)).map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </Select>
        </Field>
        <Button className="block" onClick={addTeam}>إضافة</Button>
      </Modal>

      <div className="mt"><Link to="/tournaments" className="small muted">← كل البطولات</Link></div>
    </div>
  );
}
