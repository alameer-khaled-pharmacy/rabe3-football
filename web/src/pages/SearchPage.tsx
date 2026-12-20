import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useNameMaps } from '../lib/names';
import { teamPrimary } from '../lib/format';
import { Card, Empty, Input, Spinner, TeamLogo } from '../components/ui';

interface Team { id: string; name: string; name_ar: string | null; crest: string | null }
interface Comp { id: string; name: string; name_ar: string | null; emblem: string | null; area_name: string | null }
interface MRow { id: string; home_team_id: string; away_team_id: string; home_team_name: string; away_team_name: string; utc_date: string }
interface Player { id: string; name: string; name_ar: string | null; photo: string | null; nationality: string | null; nationality_ar: string | null; position: string | null; position_ar: string | null }

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [comps, setComps] = useState<Comp[]>([]);
  const [games, setGames] = useState<MRow[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [playersNote, setPlayersNote] = useState<string | null>(null);
  const { teams: arTeams, comps: arComps } = useNameMaps();
  const [compOf, setCompOf] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ids = teams.map((t) => t.id);
    if (!ids.length) { setCompOf({}); return; }
    let alive = true;
    (async () => {
      const { data } = await supabase.from('ext_standings').select('team_id,competition_id').in('team_id', ids);
      if (!alive) return;
      const map: Record<string, string> = {};
      for (const r of (data ?? []) as { team_id: string; competition_id: string }[]) {
        if (!map[r.team_id]) map[r.team_id] = arComps[r.competition_id] ?? '';
      }
      const missing = ids.filter((id) => !map[id]);
      if (missing.length) {
        const list = missing.join(',');
        const { data: ms } = await supabase
          .from('ext_matches')
          .select('home_team_id,away_team_id,competition_id,utc_date')
          .or(`home_team_id.in.(${list}),away_team_id.in.(${list})`)
          .order('utc_date', { ascending: false })
          .limit(400);
        for (const m of (ms ?? []) as { home_team_id: string; away_team_id: string; competition_id: string }[]) {
          for (const tid of [m.home_team_id, m.away_team_id]) {
            if (missing.includes(tid) && !map[tid]) map[tid] = arComps[m.competition_id] ?? '';
          }
        }
      }
      if (!alive) return;
      setCompOf(map);
    })();
    return () => { alive = false; };
  }, [teams, arComps]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 1) { setTeams([]); setComps([]); setGames([]); setPlayers([]); setPlayersNote(null); return; }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [a, b, c] = await Promise.all([
        supabase.from('ext_teams').select('id,name,name_ar,crest').or(`name.ilike.${like},name_ar.ilike.${like}`).limit(30),
        supabase.from('ext_competitions').select('id,name,name_ar,emblem,area_name').or(`name.ilike.${like},name_ar.ilike.${like},area_name.ilike.${like}`).limit(12),
        supabase.from('ext_matches').select('id,home_team_id,away_team_id,home_team_name,away_team_name,utc_date').or(`home_team_name.ilike.${like},away_team_name.ilike.${like}`).order('utc_date', { ascending: false }).limit(10),
      ]);
      if (cancelled) return;
      setTeams((a.data as Team[]) ?? []);
      setComps((b.data as Comp[]) ?? []);
      setGames((c.data as MRow[]) ?? []);
      if (term.length >= 3) {
        try {
          const { data: pl } = await supabase.functions.invoke('search-players', { body: { q: term } });
          const res = pl as { players?: Player[]; note?: string } | null;
          setPlayers(res?.players ?? []);
          setPlayersNote(res?.note ?? null);
        } catch {
          setPlayersNote('بحث اللاعبين مش متاح دلوقتي');
        }
      } else {
        setPlayers([]);
        setPlayersNote(null);
      }
      setLoading(false);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  return (
    <div>
      <div className="hero">
        <h1>البحث</h1>
        <p>اكتب اسم فريق أو دوري أو دولة، بالعربي أو الإنجليزي.</p>
      </div>
      <Card>
        <Input autoFocus placeholder="اسم الفريق أو الدوري" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>

      {loading ? <Spinner /> : null}

      {comps.length ? (
        <Card>
          <div className="card-head"><h2>الدوريات</h2></div>
          {comps.map((c) => (
            <Link key={c.id} to={`/competitions/${c.id}`} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
              <span className="row" style={{ gap: 10 }}>
                <TeamLogo name={c.name_ar ?? '…'} url={c.emblem} />
                <strong>{c.name_ar ?? '…'}</strong>
              </span>
              <span className="muted">›</span>
            </Link>
          ))}
        </Card>
      ) : null}

      {teams.length ? (
        <Card>
          <div className="card-head"><h2>الفرق</h2></div>
          {teams.map((t) => (
            <Link key={t.id} to={`/team/${t.id}`} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
              <span className="row" style={{ gap: 10 }}>
                <TeamLogo name={t.name_ar ?? '…'} url={t.crest} />
                <span>
                  <strong>{t.name_ar ?? '…'}</strong>
                  {compOf[t.id] ? <><br /><small className="muted">{compOf[t.id]}</small></> : null}
                </span>
              </span>
              <span className="muted">›</span>
            </Link>
          ))}
        </Card>
      ) : null}

      {players.length ? (
        <Card>
          <div className="card-head"><h2>لاعبون</h2></div>
          {players.map((p) => (
            <div key={p.id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span className="row" style={{ gap: 10 }}>
                <TeamLogo name={p.name_ar ?? p.name} url={p.photo} />
                <span>
                  <strong>{p.name_ar ?? p.name}</strong>
                  <br />
                  <small className="muted">{[p.position_ar ?? p.position, p.nationality_ar ?? p.nationality].filter(Boolean).join(' · ')}</small>
                </span>
              </span>
            </div>
          ))}
        </Card>
      ) : null}

      {games.length ? (
        <Card>
          <div className="card-head"><h2>مباريات</h2></div>
          {games.map((m) => (
            <Link key={m.id} to={`/match/${m.id}`} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
              <span>{teamPrimary(m.home_team_name, arTeams[m.home_team_id])} - {teamPrimary(m.away_team_name, arTeams[m.away_team_id])}</span>
              <small className="muted">{new Date(m.utc_date).toLocaleDateString('ar-EG')}</small>
            </Link>
          ))}
        </Card>
      ) : null}

      {q.trim().length > 0 ? (
        <p className="muted" style={{ fontSize: 12 }}>
          البحث بيغطي الفرق والمسابقات والدول والمباريات، واللاعبين بيتجابوا من المصدر وقت البحث.
          {playersNote && !teams.length && !comps.length && !games.length ? ` ${playersNote}` : ''}
        </p>
      ) : null}

      {!loading && q.trim() && !teams.length && !comps.length && !games.length && !players.length ? (
        <Empty icon="🔎" title="مفيش نتايج" sub="جرّب اسم تاني" />
      ) : null}
    </div>
  );
}
