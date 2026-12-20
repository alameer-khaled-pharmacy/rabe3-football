import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, ScoreLine, Spinner, TeamLogo } from '../components/ui';
import { fmtDate, fmtTime, teamPrimary } from '../lib/format';

interface Team { id: string; name: string; name_ar: string | null; crest: string | null }
interface M {
  id: string; competition_id: string; utc_date: string; status: string; matchday: number | null;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}
interface St { competition_id: string; position: number; played: number; points: number; goal_difference: number }

export default function WorldTeam() {
  const { id } = useParams<{ id: string }>();
  const [team, setTeam] = useState<Team | null>(null);
  const [matches, setMatches] = useState<M[]>([]);
  const [standing, setStanding] = useState<St | null>(null);
  const [comp, setComp] = useState<{ name_ar: string | null; name: string } | null>(null);
  const [ar, setAr] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'all' | 'prev' | 'next'>('all');
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState('2026-2027');
  const [seasonBusy, setSeasonBusy] = useState(false);
  const [seasonNote, setSeasonNote] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [t, m, s] = await Promise.all([
        supabase.from('ext_teams').select('id,name,name_ar,crest').eq('id', id).maybeSingle(),
        supabase.from('ext_matches').select('*').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).eq('season_start', 2026).order('utc_date').limit(80),
        supabase.from('ext_standings').select('competition_id,position,played,points,goal_difference').eq('team_id', id).order('position').limit(1),
      ]);
      setTeam((t.data as Team) ?? null);
      const { data: arRows } = await supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null);
      const map: Record<string, string> = {};
      for (const r of (arRows ?? []) as { id: string; name_ar: string }[]) map[r.id] = r.name_ar;
      setAr(map);
      setMatches((m.data as M[]) ?? []);
      const st = ((s.data as St[]) ?? [])[0] ?? null;
      setStanding(st);
      if (st) {
        const { data } = await supabase.from('ext_competitions').select('name,name_ar').eq('id', st.competition_id).maybeSingle();
        setComp((data as { name_ar: string | null; name: string }) ?? null);
      }
      setLoading(false);
    })();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase.from('ext_matches').select('season_start').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).not('season_start', 'is', null).order('season_start', { ascending: false }).limit(1);
      const row = ((data ?? []) as { season_start: number }[])[0];
      if (row?.season_start && row.season_start !== 2026) {
        const target = `${row.season_start}-${row.season_start + 1}`;
        setSeason(target);
        const { data: rows2 } = await supabase.from('ext_matches').select('*').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).eq('season_start', row.season_start).order('utc_date').limit(80);
        setMatches((rows2 as M[]) ?? []);
      }
    })();
  }, [id]);

  const loadSeason = async (s: string) => {
    if (!id || seasonBusy) return;
    setSeason(s);
    setSeasonNote(null);
    const start = Number(s.slice(0, 4));
    if (start === 2026) {
      const { data } = await supabase.from('ext_matches').select('*').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).eq('season_start', 2026).order('utc_date').limit(80);
      setMatches((data as M[]) ?? []);
      return;
    }
    setSeasonBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('team-season', { body: { teamId: id, season: s, leagueId: (standing?.competition_id ?? matches[0]?.competition_id ?? '') } });
      if (error) throw error;
      const res = data as { matches?: number; note?: string; message?: string; error?: string };
      if (res?.error) { setSeasonNote(res.message ?? 'المصدر مشغول، جرّب تاني'); setSeasonBusy(false); return; }
      const { data: rows } = await supabase.from('ext_matches').select('*').or(`home_team_id.eq.${id},away_team_id.eq.${id}`).eq('season_start', start).order('utc_date').limit(80);
      const list = (rows as M[]) ?? [];
      setMatches(list);
      if (!list.length) {
        const compKey = (standing?.competition_id ?? matches[0]?.competition_id ?? '');
        const providerKey = compKey === 'EGY1' ? '4829' : compKey;
        const { data: st } = await supabase.from('v_history_status').select('pending').eq('competition_id', providerKey).eq('season', s).maybeSingle();
        const pending = (st as { pending?: number } | null)?.pending ?? 0;
        setSeasonNote(pending > 0
          ? 'مباريات الموسم ده لسه بتتنزل من المصدر، مش موجودة عندنا دلوقتي'
          : 'المصدر مابيرجعش مباريات للفريق ده في الموسم ده');
      }
    } catch {
      setSeasonNote('مقدرتش أجيب الموسم ده، جرّب تاني');
    }
    setSeasonBusy(false);
  };

  if (loading) return <Spinner />;
  if (!team) return <Empty icon="🔎" title="الفريق مش موجود" />;

  const now = Date.now();
  const next = matches.filter((m) => m.status !== 'FINISHED' && new Date(m.utc_date).getTime() >= now - 3 * 3600 * 1000).slice(0, 10);
  const last = matches.filter((m) => m.status === 'FINISHED').slice(-10).reverse();

  const row = (m: M) => (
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
      {m.matchday ? <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)' }}>جولة {m.matchday}</div> : null}
    </Link>
  );

  return (
    <div>
      <div className="hero">
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <TeamLogo name={team.name} url={team.crest} size={64} />
          <div>
            <h1 style={{ margin: 0 }}>{teamPrimary(team.name, team.name_ar)}</h1>
            {standing && comp ? (
              <div style={{ marginTop: 6, fontSize: 13 }}>
                {comp.name_ar ?? comp.name} · المركز {standing.position} · {standing.points} نقطة
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {standing ? (
        <Card>
          <div className="row between">
            <Link to={`/competitions/${standing.competition_id}`} className="btn ghost sm">جدول {comp?.name_ar ?? comp?.name ?? 'الدوري'}</Link>
            <small className="muted">{standing.played} مباراة</small>
          </div>
        </Card>
      ) : null}

      <div className="tabs" style={{ marginBottom: 8 }}>
        {['2026-2027', '2025-2026', '2024-2025', '2023-2024'].map((s) => (
          <button key={s} className={season === s ? 'active' : ''} onClick={() => loadSeason(s)} disabled={seasonBusy}>
            {seasonBusy && season === s ? '...' : s}
          </button>
        ))}
      </div>
      {seasonNote ? <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>{seasonNote}</p> : null}
      <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>التشكيل والمدرب والأخبار مش متاحين من المصدر المجاني.</p>
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>كل المباريات</button>
        <button className={tab === 'prev' ? 'active' : ''} onClick={() => setTab('prev')}>السابقة</button>
        <button className={tab === 'next' ? 'active' : ''} onClick={() => setTab('next')}>القادمة</button>
      </div>

      <Card>
        <div className="card-head"><h2>{tab === 'all' ? 'كل مباريات الموسم' : tab === 'prev' ? 'المباريات السابقة' : 'المباريات القادمة'}</h2></div>
        {(() => {
          const list = tab === 'all' ? [...matches].reverse() : tab === 'prev' ? last : next;
          if (!list.length) return <Empty icon="⚽" title={tab === 'next' ? 'مفيش مباريات قادمة في البيانات' : 'مفيش مباريات'} />;
          return list.map(row);
        })()}
      </Card>
    </div>
  );
}
