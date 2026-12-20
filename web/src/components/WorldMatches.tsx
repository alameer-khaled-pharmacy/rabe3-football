import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, TeamLogo } from './ui';
import { dayKey, fmtTime, teamPrimary } from '../lib/format';

interface M {
  id: string; competition_id: string; competition_name: string; utc_date: string; status: string;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}

const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);

export default function WorldMatches() {
  const [today, setToday] = useState<M[]>([]);
  const [next, setNext] = useState<M[]>([]);
  const [arTeams, setArTeams] = useState<Record<string, string>>({});
  const [arComps, setArComps] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const from = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const to = new Date(Date.now() + 8 * 24 * 3600 * 1000).toISOString();
      const [teamsRes, compsRes] = await Promise.all([
        supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null),
        supabase.from('ext_competitions').select('id,name_ar').eq('visible', true).not('name_ar', 'is', null),
      ]);
      const tmap: Record<string, string> = {};
      for (const t of (teamsRes.data ?? []) as { id: string; name_ar: string }[]) tmap[t.id] = t.name_ar;
      setArTeams(tmap);
      const cmap: Record<string, string> = {};
      for (const c of (compsRes.data ?? []) as { id: string; name_ar: string }[]) cmap[c.id] = c.name_ar;
      setArComps(cmap);
      const { data } = await supabase
        .from('ext_matches')
        .select('*')
        .gte('utc_date', from)
        .lte('utc_date', to)
        .order('utc_date')
        .limit(400);
      const rows = (data as M[]) ?? [];
      const now = new Date();
      setToday(rows.filter((m) => sameDay(new Date(m.utc_date), now)));
      setNext(rows.filter((m) => new Date(m.utc_date).getTime() > Date.now() + 12 * 3600 * 1000).slice(0, 12));
    })();
  }, []);

  const row = (m: M) => (
    <Link key={m.id} to={`/match/${m.id}`} className="ym-row" style={{ color: 'inherit' }}>
      <span className="ym-team home">
        <span className="ym-name">{teamPrimary(m.home_team_name, arTeams[m.home_team_id])}</span>
        <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
      </span>
      <span className={`ym-score ${m.home_score === null ? 'pending' : ''}`}>
        <span style={{ display: 'block' }}>{m.home_score === null ? fmtTime(m.utc_date) : `${m.home_score} - ${m.away_score}`}</span>
        <small style={{ display: 'block', fontSize: 9, fontWeight: 700, color: 'var(--muted)' }}>{arComps[m.competition_id] ?? ''}</small>
      </span>
      <span className="ym-team away">
        <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
        <span className="ym-name">{teamPrimary(m.away_team_name, arTeams[m.away_team_id])}</span>
      </span>
    </Link>
  );

  return (
    <>
      <Card>
        <div className="card-head">
          <h2>ماتشات النهاردة</h2>
          <Link to="/competitions" className="btn ghost sm">كل البطولات</Link>
        </div>
        {today.length ? today.slice(0, 14).map(row) : <Empty icon="⚽" title="مفيش ماتشات النهاردة في المسابقات المتاحة" />}
      </Card>
      {next.length ? (
        <Card>
          <div className="card-head"><h2>ماتشات جاية</h2></div>
          {next.map(row)}
        </Card>
      ) : null}
    </>
  );
}
