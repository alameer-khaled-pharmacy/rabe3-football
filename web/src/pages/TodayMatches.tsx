import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Empty, Spinner, TeamLogo } from '../components/ui';
import { fmtTime, teamPrimary } from '../lib/format';

interface M {
  id: string; competition_id: string; utc_date: string; status: string; matchday: number | null;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}

const DAYS = [
  { key: -1, label: 'أمس' },
  { key: 0, label: 'النهارده' },
  { key: 1, label: 'بكرة' },
];

const dayStart = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

export default function TodayMatches() {
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<M[]>([]);
  const [loading, setLoading] = useState(true);
  const [arTeams, setArTeams] = useState<Record<string, string>>({});
  const [comps, setComps] = useState<Record<string, { ar: string; emblem: string | null }>>({});
  const [compIds, setCompIds] = useState<Set<string> | null>(null);
  const [nextUp, setNextUp] = useState<M[]>([]);
  const [refreshed, setRefreshed] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [t, c] = await Promise.all([
        supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null),
        supabase.from('ext_competitions').select('id,name,name_ar,emblem'),
      ]);
      const tm: Record<string, string> = {};
      for (const r of (t.data ?? []) as { id: string; name_ar: string }[]) tm[r.id] = r.name_ar;
      setArTeams(tm);
      const cm: Record<string, { ar: string; emblem: string | null }> = {};
      for (const r of (c.data ?? []) as { id: string; name: string; name_ar: string | null; emblem: string | null }[]) {
        cm[r.id] = { ar: r.name_ar ?? r.name, emblem: r.emblem };
      }
      setComps(cm);
      setCompIds(new Set(Object.keys(cm)));
      const { data: last } = await supabase.from('ext_matches').select('fetched_at').order('fetched_at', { ascending: false }).limit(1);
      setRefreshed(((last ?? []) as { fetched_at: string }[])[0]?.fetched_at ?? null);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      if (!compIds) return;
      const from = dayStart(offset).toISOString();
      const to = dayStart(offset + 1).toISOString();
      const { data } = await supabase.from('ext_matches').select('*').gte('utc_date', from).lt('utc_date', to).order('utc_date');
      setRows((data as M[]) ?? []);
    })();
  }, [offset, compIds]);

  useEffect(() => {
    (async () => {
      if (!compIds) return;
      const from = new Date().toISOString();
      const { data } = await supabase.from('ext_matches').select('*').gte('utc_date', from).neq('status', 'FINISHED').order('utc_date').limit(6);
      setNextUp((data as M[]) ?? []);
    })();
  }, [compIds]);

  const groups = useMemo(() => {
    const map = new Map<string, M[]>();
    for (const m of rows) {
      const list = map.get(m.competition_id) ?? [];
      list.push(m);
      map.set(m.competition_id, list);
    }
    return [...map.entries()].sort((a, b) => (a[0] === 'EGY1' ? -1 : b[0] === 'EGY1' ? 1 : 0));
  }, [rows]);

  return (
    <div>
      <div className="hero" style={{ marginBottom: 10 }}>
        <h1>المباريات</h1>
        <p>{refreshed ? `آخر تحديث للبيانات: ${new Date(refreshed).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}` : 'لسه مفيش تحديث'}</p>
      </div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        {DAYS.map((d) => (
          <button key={d.key} className={offset === d.key ? 'active' : ''} onClick={() => setOffset(d.key)}>{d.label}</button>
        ))}
      </div>

      {loading ? <Spinner /> : groups.length ? (
        groups.map(([cid, list]) => (
          <div className="card" key={cid} style={{ padding: 0, overflow: 'hidden', marginBottom: 10 }}>
            <Link to={`/competitions/${cid}`} className="row between" style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
              <span className="row" style={{ gap: 8 }}>
                <TeamLogo name={comps[cid]?.ar ?? ''} url={comps[cid]?.emblem ?? null} />
                <strong style={{ fontSize: 13 }}>{comps[cid]?.ar ?? cid}</strong>
              </span>
              <small className="muted">{list.length} مباراة</small>
            </Link>
            {list.map((m) => {
              const done = m.home_score !== null && m.away_score !== null;
              return (
                <div key={m.id} className="ym-row">
                  <Link to={`/team/${m.home_team_id}`} className="ym-team home" style={{ color: 'inherit' }}>
                    <span className="ym-name">{teamPrimary(m.home_team_name, arTeams[m.home_team_id])}</span>
                    <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
                  </Link>
                  <Link to={`/match/${m.id}`} className={`ym-score ${done ? '' : 'pending'}`} style={{ color: 'inherit' }}>
                    {done ? `${m.home_score} - ${m.away_score}` : fmtTime(m.utc_date)}
                  </Link>
                  <Link to={`/team/${m.away_team_id}`} className="ym-team away" style={{ color: 'inherit' }}>
                    <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
                    <span className="ym-name">{teamPrimary(m.away_team_name, arTeams[m.away_team_id])}</span>
                  </Link>
                </div>
              );
            })}
          </div>
        ))
      ) : (
        <>
          <Empty icon="⚽" title="مفيش مباريات في اليوم ده" sub="جرّب يوم تاني من فوق" />
          {nextUp.length ? (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="row between" style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)' }}>
                <strong style={{ fontSize: 13 }}>أقرب المباريات</strong>
                <small className="muted">دوري النيل</small>
              </div>
              {nextUp.map((m) => (
                <Link key={m.id} to={`/match/${m.id}`} className="ym-row" style={{ color: 'inherit' }}>
                  <span className="ym-team home"><span className="ym-name">{teamPrimary(m.home_team_name, arTeams[m.home_team_id])}</span><TeamLogo name={m.home_team_name} url={m.home_team_crest} /></span>
                  <span className="ym-score pending">{fmtTime(m.utc_date)}</span>
                  <span className="ym-team away"><TeamLogo name={m.away_team_name} url={m.away_team_crest} /><span className="ym-name">{teamPrimary(m.away_team_name, arTeams[m.away_team_id])}</span></span>
                </Link>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
