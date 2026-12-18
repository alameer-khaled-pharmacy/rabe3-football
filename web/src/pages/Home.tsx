import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { dayRange } from '../lib/format';
import MatchCard from '../components/MatchCard';
import { Card, Empty, Spinner } from '../components/ui';
import { useAuth } from '../context/Auth';
import type { MatchRow } from '../lib/types';

interface Stats { teams: number; tournaments: number; players: number; matches: number }

export default function Home() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState<MatchRow[]>([]);
  const [upcoming, setUpcoming] = useState<MatchRow[]>([]);
  const [recent, setRecent] = useState<MatchRow[]>([]);
  const [liveT, setLiveT] = useState<{ id: string; name: string; city: string | null; format: string }[]>([]);
  const [scorers, setScorers] = useState<{ player_id: string; full_name: string; team_name: string | null; goals: number }[]>([]);
  const [stats, setStats] = useState<Stats>({ teams: 0, tournaments: 0, players: 0, matches: 0 });

  useEffect(() => {
    (async () => {
      const { start, end } = dayRange(0);
      const [t, u, r, lt, sc, teams, tours, players, matches] = await Promise.all([
        supabase.from('v_matches').select('*').gte('kickoff_at', start).lt('kickoff_at', end).not('home_team_id', 'is', null).order('kickoff_at'),
        supabase.from('v_matches').select('*').eq('status', 'scheduled').gte('kickoff_at', new Date().toISOString()).not('home_team_id', 'is', null).order('kickoff_at').limit(5),
        supabase.from('v_matches').select('*').eq('status', 'approved').order('approved_at', { ascending: false }).limit(5),
        supabase.from('tournaments').select('id,name,city,format').eq('status', 'live').limit(4),
        supabase.from('v_player_stats').select('player_id,full_name,team_name,goals').gt('goals', 0).order('goals', { ascending: false }).limit(5),
        supabase.from('teams').select('id', { count: 'exact', head: true }),
        supabase.from('tournaments').select('id', { count: 'exact', head: true }),
        supabase.from('players').select('id', { count: 'exact', head: true }),
        supabase.from('matches').select('id', { count: 'exact', head: true }),
      ]);
      setToday((t.data as MatchRow[]) ?? []);
      setUpcoming((u.data as MatchRow[]) ?? []);
      setRecent((r.data as MatchRow[]) ?? []);
      setLiveT(lt.data ?? []);
      setScorers(sc.data ?? []);
      setStats({ teams: teams.count ?? 0, tournaments: tours.count ?? 0, players: players.count ?? 0, matches: matches.count ?? 0 });
      setLoading(false);
    })();
  }, []);

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="hero">
        <h1>Rabe3 Football</h1>
        <p>{profile ? `أهلاً ${profile.full_name}` : 'منصة إدارة كرة القدم — الفرق، البطولات، المباريات والإحصائيات'}</p>
        {!profile && (
          <Link to="/login" className="btn" style={{ marginTop: 12, background: '#fff', color: '#0b3d2c' }}>ابدأ دلوقتي</Link>
        )}
      </div>

      <div className="grid cols-3 mb">
        <div className="stat"><div className="n">{stats.teams}</div><div className="l">فريق</div></div>
        <div className="stat"><div className="n">{stats.tournaments}</div><div className="l">بطولة</div></div>
        <div className="stat"><div className="n">{stats.players}</div><div className="l">لاعب</div></div>
        <div className="stat"><div className="n">{stats.matches}</div><div className="l">مباراة</div></div>
      </div>

      <Card>
        <div className="card-head"><h2>مباريات النهاردة</h2><Link to="/matches" className="small muted">كل المباريات</Link></div>
        {today.length ? today.map((m) => <MatchCard key={m.id} m={m} />) : <Empty icon="📅" title="مفيش مباريات النهاردة" sub="المباريات القادمة تحت" />}
      </Card>

      {liveT.length > 0 && (
        <Card>
          <div className="card-head"><h2>بطولات جارية</h2><Link to="/tournaments" className="small muted">كل البطولات</Link></div>
          <div className="grid cols-2">
            {liveT.map((t) => (
              <Link key={t.id} to={`/tournaments/${t.id}`} className="row between" style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 12 }}>
                <span style={{ fontWeight: 800 }}>{t.name}</span>
                <span className="badge live">جارية</span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="card-head"><h2>المباريات القادمة</h2></div>
        {upcoming.length ? upcoming.map((m) => <MatchCard key={m.id} m={m} />) : <Empty icon="⏭️" title="مفيش مباريات مجدولة" />}
      </Card>

      <Card>
        <div className="card-head"><h2>آخر النتائج</h2></div>
        {recent.length ? recent.map((m) => <MatchCard key={m.id} m={m} />) : <Empty icon="📊" title="لسه مفيش نتائج معتمدة" />}
      </Card>

      <Card>
        <div className="card-head"><h2>ترتيب الهدافين</h2></div>
        {scorers.length ? (
          <div className="stack">
            {scorers.map((s, i) => (
              <div key={s.player_id} className="row between">
                <span className="row" style={{ gap: 10 }}>
                  <span className="badge primary">{i + 1}</span>
                  <span style={{ fontWeight: 700 }}>{s.full_name}</span>
                  <small className="muted">{s.team_name ?? ''}</small>
                </span>
                <span className="badge">{s.goals} هدف</span>
              </div>
            ))}
          </div>
        ) : <Empty icon="🥅" title="لسه مفيش أهداف مسجلة" sub="الأهداف بتتحسب أوتوماتيك من أحداث المباريات المعتمدة" />}
      </Card>
    </div>
  );
}
