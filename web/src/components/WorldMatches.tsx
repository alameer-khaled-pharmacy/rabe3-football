import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, TeamLogo } from './ui';
import { fmtTime } from '../lib/format';

interface M {
  id: string; competition_id: string; competition_name: string; utc_date: string; status: string;
  home_team_name: string; home_team_crest: string | null;
  away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export default function WorldMatches() {
  const [today, setToday] = useState<M[]>([]);
  const [next, setNext] = useState<M[]>([]);

  useEffect(() => {
    (async () => {
      const from = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const to = new Date(Date.now() + 8 * 24 * 3600 * 1000).toISOString();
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
    <Link key={m.id} to={`/competitions/${m.competition_id}`} className="match-row" style={{ color: 'inherit' }}>
      <div className="team home">
        <span style={{ textAlign: 'right' }}>{m.home_team_name}</span>
        <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
      </div>
      <div style={{ textAlign: 'center' }}>
        <div className={`score-pill ${m.home_score === null ? 'pending' : ''}`}>
          {m.home_score === null ? fmtTime(m.utc_date) : `${m.home_score} - ${m.away_score}`}
        </div>
      </div>
      <div className="team away">
        <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
        <span>{m.away_team_name}</span>
      </div>
      <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)' }}>{m.competition_name}</div>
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
