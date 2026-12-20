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
interface CompMeta { ar: string; emblem: string | null; region: string | null; area: string | null; kind: string }

const LS_FAVS = 'rf-favorite-teams';
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayDate = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

const STATUS_GROUPS = [
  { key: 'upcoming', label: 'لم تبدأ' },
  { key: 'finished', label: 'انتهت' },
  { key: 'postponed', label: 'مؤجلة' },
];

export default function TodayMatches() {
  const [date, setDate] = useState(isoDay(dayDate(0)));
  const [rows, setRows] = useState<M[]>([]);
  const [loading, setLoading] = useState(true);
  const [arTeams, setArTeams] = useState<Record<string, string>>({});
  const [comps, setComps] = useState<Record<string, CompMeta>>({});
  const [ready, setReady] = useState(false);
  const [nextUp, setNextUp] = useState<M[]>([]);
  const [refreshed, setRefreshed] = useState<string | null>(null);
  const [scope, setScope] = useState<'all' | 'country' | 'continent' | 'league' | 'cup' | 'fav'>('all');
  const [pick, setPick] = useState<string>('');
  const [favs, setFavs] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    try {
      setFavs(JSON.parse(localStorage.getItem(LS_FAVS) ?? '[]') ?? []);
    } catch { setFavs([]); }
    (async () => {
      const [t, c] = await Promise.all([
        supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null),
        supabase.from('ext_competitions').select('id,name,name_ar,emblem,region,area_name,kind'),
      ]);
      const tm: Record<string, string> = {};
      for (const r of (t.data ?? []) as { id: string; name_ar: string }[]) tm[r.id] = r.name_ar;
      setArTeams(tm);
      const cm: Record<string, CompMeta> = {};
      for (const r of (c.data ?? []) as { id: string; name: string; name_ar: string | null; emblem: string | null; region: string | null; area_name: string | null; kind: string }[]) {
        cm[r.id] = { ar: r.name_ar ?? r.name, emblem: r.emblem, region: r.region, area: r.area_name, kind: r.kind };
      }
      setComps(cm);
      const { data: last } = await supabase.from('ext_matches').select('fetched_at').order('fetched_at', { ascending: false }).limit(1);
      setRefreshed(((last ?? []) as { fetched_at: string }[])[0]?.fetched_at ?? null);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      if (!ready) return;
      setLoading(true);
      const from = new Date(`${date}T00:00:00`).toISOString();
      const to = new Date(new Date(`${date}T00:00:00`).getTime() + 86400000).toISOString();
      const { data } = await supabase.from('ext_matches').select('*').gte('utc_date', from).lt('utc_date', to).order('utc_date');
      setRows((data as M[]) ?? []);
      setLoading(false);
    })();
  }, [date, ready]);

  useEffect(() => {
    (async () => {
      if (!ready) return;
      const from = new Date().toISOString();
      const { data } = await supabase.from('ext_matches').select('*').gte('utc_date', from).neq('status', 'FINISHED').order('utc_date').limit(8);
      setNextUp((data as M[]) ?? []);
    })();
  }, [ready]);

  const countries = useMemo(() => [...new Set(Object.values(comps).map((c) => c.area).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'ar')), [comps]);
  const regions = useMemo(() => [...new Set(Object.values(comps).map((c) => c.region).filter(Boolean) as string[])], [comps]);
  const leagues = useMemo(() => Object.entries(comps).filter(([, c]) => c.kind === 'league').map(([id, c]) => ({ id, ar: c.ar })).sort((a, b) => a.ar.localeCompare(b.ar, 'ar')), [comps]);
  const cups = useMemo(() => Object.entries(comps).filter(([, c]) => c.kind === 'cup').map(([id, c]) => ({ id, ar: c.ar })).sort((a, b) => a.ar.localeCompare(b.ar, 'ar')), [comps]);

  const filtered = useMemo(() => {
    if (scope === 'all' || !pick) return rows;
    if (scope === 'country') return rows.filter((m) => comps[m.competition_id]?.area === pick);
    if (scope === 'continent') return rows.filter((m) => comps[m.competition_id]?.region === pick);
    if (scope === 'league' || scope === 'cup') return rows.filter((m) => m.competition_id === pick);
    if (scope === 'fav') return rows.filter((m) => favs.some((f) => f.id === m.home_team_id || f.id === m.away_team_id));
    return rows;
  }, [rows, scope, pick, comps, favs]);

  const grouped = useMemo(() => {
    const map = new Map<string, M[]>();
    for (const m of filtered) {
      const key = m.status === 'FINISHED' ? 'finished' : (m.status === 'POSTPONED' || m.status === 'CANCELLED' ? 'postponed' : 'upcoming');
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return STATUS_GROUPS.filter((g) => map.get(g.key)?.length).map((g) => ({ ...g, list: map.get(g.key) as M[] }));
  }, [filtered]);

  const row = (m: M) => {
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
  };

  const options = scope === 'country' ? countries.map((c) => ({ id: c, ar: c }))
    : scope === 'continent' ? regions.map((r) => ({ id: r, ar: r }))
      : scope === 'league' ? leagues
        : scope === 'cup' ? cups
          : scope === 'fav' ? favs.map((f) => ({ id: f.id, ar: f.name }))
            : [];

  return (
    <div>
      <div className="hero" style={{ marginBottom: 10 }}>
        <h1>المباريات</h1>
        <p>{refreshed ? `آخر تحديث للبيانات: ${new Date(refreshed).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}` : 'لسه مفيش تحديث'}</p>
      </div>

      <div className="tabs" style={{ marginBottom: 8 }}>
        {[-1, 0, 1].map((o) => {
          const d = isoDay(dayDate(o));
          const label = o === -1 ? 'أمس' : o === 0 ? 'النهارده' : 'بكرة';
          return <button key={o} className={date === d ? 'active' : ''} onClick={() => setDate(d)}>{label}</button>;
        })}
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || date)} style={{ marginInlineStart: 6 }} />
      </div>

      <div className="tabs" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
        {([['all', 'كل المباريات'], ['country', 'الدولة'], ['continent', 'القارة'], ['league', 'الدوري'], ['cup', 'البطولة'], ['fav', 'فرقي']] as const).map(([k, label]) => (
          <button key={k} className={scope === k ? 'active' : ''} onClick={() => { setScope(k); setPick(''); }}>{label}</button>
        ))}
      </div>

      {options.length ? (
        <div style={{ marginBottom: 10 }}>
          <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ width: '100%', padding: 8 }}>
            <option value="">اختار</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.ar}</option>)}
          </select>
        </div>
      ) : null}

      {loading ? <Spinner /> : grouped.length ? (
        grouped.map((g) => (
          <div className="card" key={g.key} style={{ padding: 0, overflow: 'hidden', marginBottom: 10 }}>
            <div className="row between" style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)' }}>
              <strong style={{ fontSize: 13 }}>{g.label}</strong>
              <small className="muted">{g.list.length} مباراة</small>
            </div>
            {g.list.map((m) => (
              <div key={m.id}>
                <Link to={`/competitions/${m.competition_id}`} style={{ display: 'block', padding: '6px 12px 0', fontSize: 11, color: 'var(--muted)' }}>
                  {comps[m.competition_id]?.ar ?? m.competition_id}
                </Link>
                {row(m)}
              </div>
            ))}
          </div>
        ))
      ) : (
        <>
          <Empty icon="⚽" title="مفيش مباريات في اليوم ده" sub="جرّب يوم تاني أو غيّر الفلتر" />
          {nextUp.length ? (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="row between" style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)' }}>
                <strong style={{ fontSize: 13 }}>أقرب المباريات</strong>
              </div>
              {nextUp.map((m) => row(m))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
