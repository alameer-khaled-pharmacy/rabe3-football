import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, ScoreLine, Spinner, TeamLogo } from '../components/ui';
import { fmtDate, fmtTime, teamPrimary } from '../lib/format';
import { FD_ATTRIBUTION } from '../lib/about';
import { areaName } from '../lib/names';

interface Match {
  id: string; utc_date: string; status: string; matchday: number | null;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}
interface Standing {
  position: number; team_id: string; team_name: string; team_crest: string | null;
  played: number; won: number; drawn: number; lost: number; goal_difference: number; points: number;
  provider: string | null;
}
interface Comp { name: string; name_ar: string | null; emblem: string | null; area_name: string | null; kind: string | null }

export default function CompetitionDetail() {
  const { id } = useParams<{ id: string }>();
  const [comp, setComp] = useState<Comp | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [table, setTable] = useState<Standing[]>([]);
  const [loading, setLoading] = useState(true);
  const [ar, setAr] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'table' | 'fixtures' | 'results' | 'rounds'>('table');

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [c, m, s, t] = await Promise.all([
        supabase.from('ext_competitions').select('name,name_ar,emblem,area_name,kind').eq('id', id).maybeSingle(),
        supabase.from('ext_matches').select('*').eq('competition_id', id).eq('season_start', 2026).order('utc_date').limit(120),
        supabase.from('ext_standings').select('*').eq('competition_id', id).eq('season_start', 2026).order('position').limit(40),
        supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null).limit(5000),
      ]);
      const map: Record<string, string> = {};
      for (const row of (t.data ?? []) as { id: string; name_ar: string }[]) map[row.id] = row.name_ar;
      setAr(map);
      setComp((c.data as Comp) ?? null);
      setMatches((m.data as Match[]) ?? []);
      const rows = (s.data as Standing[]) ?? [];
      setTable(rows);
      const all = (m.data as Match[]) ?? [];
      const finished = all.filter((x) => x.status === 'FINISHED').length;
      const nowMs = Date.now();
      const upcomingCount = all.filter((x) => x.status !== 'FINISHED' && new Date(x.utc_date).getTime() >= nowMs - 3 * 3600 * 1000).length;
      const official = rows.length > 0 && rows[0]?.provider === 'football-data';
      if (!rows.length || (!official && finished < 10)) setTab(!upcomingCount && finished > 0 ? 'results' : 'fixtures');
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <Spinner />;

  const now = Date.now();
  const finishedCount = matches.filter((m) => m.status === 'FINISHED').length;
  const officialTable = table.length > 0 && table[0]?.provider === 'football-data';
  const showTable = officialTable || (table.length > 0 && finishedCount >= 10);
  const lastRefresh = matches.reduce<string | null>((acc, m) => {
    const f = (m as unknown as { fetched_at?: string }).fetched_at ?? null;
    return f && (!acc || f > acc) ? f : acc;
  }, null);
  const upcoming = matches.filter((m) => m.status !== 'FINISHED' && new Date(m.utc_date).getTime() >= now - 3 * 3600 * 1000);
  const results = matches.filter((m) => m.status === 'FINISHED').reverse();

  const row = (m: Match) => (
    <Link key={m.id} to={`/match/${m.id}`} className="match-row" style={{ color: 'inherit' }}>
      <div className="team home">
        <Link to={`/team/${m.home_team_id}`} className="team-name" style={{ alignItems: 'flex-end', color: 'inherit' }}>
          <span className="ar">{teamPrimary(m.home_team_name, ar[m.home_team_id])}</span>
        </Link>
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
        <Link to={`/team/${m.away_team_id}`} className="team-name" style={{ color: 'inherit' }}>
          <span className="ar">{teamPrimary(m.away_team_name, ar[m.away_team_id])}</span>
        </Link>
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
              {areaName(comp?.area_name)}
              {lastRefresh ? ` · آخر تحديث ${new Date(lastRefresh).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
            </small>
          </div>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 12 }}>
        {showTable ? <button className={tab === 'table' ? 'active' : ''} onClick={() => setTab('table')}>الجدول</button> : null}
        {comp?.kind === 'cup' ? <button className={tab === 'rounds' ? 'active' : ''} onClick={() => setTab('rounds')}>الأدوار</button> : null}
        <button className={tab === 'fixtures' ? 'active' : ''} onClick={() => setTab('fixtures')}>المباريات</button>
        <button className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}>النتايج</button>
      </div>

      {tab === 'fixtures' ? (
        <Card>
          <div className="card-head"><h2>المباريات الجاية</h2></div>
          {upcoming.length ? upcoming.slice(0, 20).map(row) : <Empty icon="📅" title="مفيش مباريات جاية في البيانات" />}
        </Card>
      ) : null}

      {tab === 'rounds' && comp?.kind === 'cup' ? (
        (() => {
          const byRound = new Map<number, Match[]>();
          for (const m of matches) {
            const r = m.matchday ?? 0;
            const list = byRound.get(r) ?? [];
            list.push(m);
            byRound.set(r, list);
          }
          const rounds = [...byRound.entries()].sort((a, b) => a[0] - b[0]);
          return rounds.length ? rounds.map(([r, list]) => (
            <Card key={r}>
              <div className="card-head"><h2>{r ? `دور ${r}` : 'بدون دور'}</h2><small className="muted">{list.length} مباراة</small></div>
              {list.map(row)}
            </Card>
          )) : <Card><Empty icon="🏆" title="مفيش أدوار في البيانات" sub="المصدر بيرجع المباريات من غير تقسيم أدوار" /></Card>;
        })()
      ) : null}

      {tab === 'results' ? (
        <Card>
          <div className="card-head"><h2>آخر النتايج</h2></div>
          {results.length ? results.slice(0, 20).map(row) : <Empty icon="📊" title="مفيش نتايج لسه" />}
        </Card>
      ) : null}

      {tab === 'table' ? (
        <Card>
          <div className="card-head"><h2>الترتيب</h2><small className="muted">{officialTable ? 'جدول رسمي من المصدر' : 'محسوب من النتائج'}</small></div>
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
          {officialTable ? (
            <p dir="ltr" className="muted" style={{ fontSize: 11, margin: '8px 0 0' }}>{FD_ATTRIBUTION}</p>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
