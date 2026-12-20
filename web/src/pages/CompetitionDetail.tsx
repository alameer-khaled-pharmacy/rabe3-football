import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, ScoreLine, Spinner, TeamLogo } from '../components/ui';
import { fmtDate, fmtTime, teamPrimary } from '../lib/format';

interface Match {
  id: string; utc_date: string; status: string; matchday: number | null;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}
interface Standing {
  position: number; team_id: string; team_name: string; team_crest: string | null;
  played: number; won: number; drawn: number; lost: number; goal_difference: number; points: number;
}
interface Comp { name: string; name_ar: string | null; emblem: string | null; area_name: string | null; kind: string | null }

export default function CompetitionDetail() {
  const { id } = useParams<{ id: string }>();
  const [comp, setComp] = useState<Comp | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [table, setTable] = useState<Standing[]>([]);
  const [loading, setLoading] = useState(true);
  const [ar, setAr] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'table' | 'fixtures' | 'results'>('table');

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [c, m, s, t] = await Promise.all([
        supabase.from('ext_competitions').select('name,name_ar,emblem,area_name,kind').eq('id', id).maybeSingle(),
        supabase.from('ext_matches').select('*').eq('competition_id', id).order('utc_date').limit(120),
        supabase.from('ext_standings').select('*').eq('competition_id', id).order('position').limit(40),
        supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null),
      ]);
      const map: Record<string, string> = {};
      for (const row of (t.data ?? []) as { id: string; name_ar: string }[]) map[row.id] = row.name_ar;
      setAr(map);
      setComp((c.data as Comp) ?? null);
      setMatches((m.data as Match[]) ?? []);
      const rows = (s.data as Standing[]) ?? [];
      setTable(rows);
      const finished = ((m.data as Match[]) ?? []).filter((x) => x.status === 'FINISHED').length;
      if (!rows.length || finished < 10) setTab('fixtures');
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <Spinner />;

  const now = Date.now();
  const finishedCount = matches.filter((m) => m.status === 'FINISHED').length;
  const showTable = table.length > 0 && finishedCount >= 10;
  const lastRefresh = matches.reduce<string | null>((acc, m) => {
    const f = (m as unknown as { fetched_at?: string }).fetched_at ?? null;
    return f && (!acc || f > acc) ? f : acc;
  }, null);
  const upcoming = matches.filter((m) => m.status !== 'FINISHED' && new Date(m.utc_date).getTime() >= now - 3 * 3600 * 1000);
  const results = matches.filter((m) => m.status === 'FINISHED').reverse();

  const row = (m: Match) => (
    <Link key={m.id} to={`/match/${m.id}`} className="match-row" style={{ color: 'inherit' }}>
      <div className="team home">
        <span className="team-name" style={{ alignItems: 'flex-end' }}>
          <span className="ar">{teamPrimary(m.home_team_name, ar[m.home_team_id])}</span>
        </span>
        <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
      </div>
      <div style={{ textAlign: 'center' }}>
        <div className={`score-pill ${m.home_score === null ? 'pending' : ''}`}>
          {m.home_score === null ? fmtTime(m.utc_date) : <ScoreLine home={m.home_score} away={m.away_score} />}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{fmtDate(m.utc_date)}</div>
      </div>
      <div className="team away">
        <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
        <span className="team-name">
          <span className="ar">{teamPrimary(m.away_team_name, ar[m.away_team_id])}</span>
        </span>
      </div>
      {m.matchday ? <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)' }}>{comp?.kind === 'cup' ? 'دور' : 'جولة'} {m.matchday}</div> : null}
    </Link>
  );

  return (
    <div>
      <div className="hero">
        <div className="row" style={{ gap: 12 }}>
          {comp?.emblem ? <TeamLogo name={comp.name} url={comp.emblem} /> : null}
          <div>
            <h1 style={{ margin: 0 }}>{comp?.name_ar ?? comp?.name ?? 'البطولة'}</h1>
            <small style={{ color: 'rgba(255,255,255,.75)' }}>
              {comp?.area_name ?? ''}
              {lastRefresh ? ` · آخر تحديث ${new Date(lastRefresh).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
            </small>
          </div>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 12 }}>
        {showTable ? <button className={tab === 'table' ? 'active' : ''} onClick={() => setTab('table')}>الجدول</button> : null}
        <button className={tab === 'fixtures' ? 'active' : ''} onClick={() => setTab('fixtures')}>المباريات</button>
        <button className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}>النتايج</button>
      </div>

      {tab === 'fixtures' ? (
        <Card>
          <div className="card-head"><h2>المباريات الجاية</h2></div>
          {upcoming.length ? upcoming.slice(0, 20).map(row) : <Empty icon="📅" title="مفيش مباريات جاية في البيانات" />}
        </Card>
      ) : null}

      {tab === 'results' ? (
        <Card>
          <div className="card-head"><h2>آخر النتايج</h2></div>
          {results.length ? results.slice(0, 20).map(row) : <Empty icon="📊" title="مفيش نتايج لسه" />}
        </Card>
      ) : null}

      {tab === 'table' ? (
        <Card>
          <div className="card-head"><h2>الترتيب</h2><small className="muted">محسوب من النتائج</small></div>
          {table.length ? (
            <div className="table-wrap">
              <table className="st-table">
                <colgroup><col style={{ width: 26 }} /><col /><col style={{ width: 30 }} /><col style={{ width: 22 }} /><col style={{ width: 22 }} /><col style={{ width: 22 }} /><col style={{ width: 34 }} /><col style={{ width: 40 }} /></colgroup>
                <thead><tr><th>#</th><th className="team-cell">الفريق</th><th>لعب</th><th>ف</th><th>ت</th><th>خ</th><th>+/-</th><th>نقاط</th></tr></thead>
                <tbody>
                  {table.map((r) => (
                    <tr key={r.team_id}>
                      <td>{r.position}</td>
                      <td className="team-cell"><Link to={`/team/${r.team_id}`} style={{ color: 'inherit' }}><span className="row" style={{ gap: 8 }}><TeamLogo name={r.team_name} url={r.team_crest} /><span className="team-name"><span className="ar">{teamPrimary(r.team_name, ar[r.team_id])}</span></span></span></Link></td>
                      <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td>
                      <td>{r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}</td>
                      <td style={{ fontWeight: 900 }}>{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty icon="📋" title="الترتيب لسه متحملش" sub="بيتم تحديثه من مزود البيانات" />}
        </Card>
      ) : null}
    </div>
  );
}
