import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Badge, Card, Empty, Input, Spinner, TeamLogo } from '../components/ui';
import { FORMAT_LABELS, POSITION_LABELS, STATUS_LABELS, SYSTEM_LABELS, type Player, type Team, type Tournament } from '../lib/types';

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<(Player & { team_name?: string | null })[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setTeams([]); setPlayers([]); setTournaments([]); setTouched(false); return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [tt, pl, tr] = await Promise.all([
        supabase.from('teams').select('id,name,short_name,logo_url,photo_url,coach_name,manager_name,founded_on,city,format,owner_id,created_at,updated_at').ilike('name', like).limit(10),
        supabase.from('players').select('id,team_id,user_id,full_name,photo_url,jersey_number,position,city,is_captain,status,created_at,updated_at').ilike('full_name', like).limit(10),
        supabase.from('tournaments').select('*').ilike('name', like).limit(10),
      ]);
      setTeams((tt.data as Team[]) ?? []);
      setPlayers((pl.data as Player[]) ?? []);
      setTournaments((tr.data as Tournament[]) ?? []);
      setLoading(false);
      setTouched(true);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const total = teams.length + players.length + tournaments.length;

  return (
    <div>
      <h1>البحث</h1>
      <Card>
        <Input autoFocus placeholder="ابحث عن فريق، لاعب، أو بطولة" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>

      {loading ? <Spinner /> : !touched ? (
        <Empty icon="🔎" title="اكتب حرفين على الأقل" sub="البحث في الفرق واللاعبين والبطولات" />
      ) : total === 0 ? (
        <Empty icon="🔎" title="مفيش نتايج" sub={`مفيش حاجة اسمها «${q}»`} />
      ) : (
        <>
          {teams.length > 0 && (
            <Card>
              <div className="card-head"><h2>فرق</h2><Badge>{teams.length}</Badge></div>
              {teams.map((t) => (
                <Link key={t.id} to={`/teams/${t.id}`} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span className="row" style={{ gap: 10 }}>
                    <TeamLogo name={t.name} url={t.logo_url} />
                    <span style={{ fontWeight: 700 }}>{t.name}</span>
                  </span>
                  <small className="muted">{FORMAT_LABELS[t.format]}</small>
                </Link>
              ))}
            </Card>
          )}
          {players.length > 0 && (
            <Card>
              <div className="card-head"><h2>لاعبين</h2><Badge>{players.length}</Badge></div>
              {players.map((p) => (
                <Link key={p.id} to={`/players/${p.id}`} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 700 }}>{p.full_name}</span>
                  <small className="muted">{p.position ? POSITION_LABELS[p.position] : ''}{p.jersey_number ? ` · ${p.jersey_number}` : ''}</small>
                </Link>
              ))}
            </Card>
          )}
          {tournaments.length > 0 && (
            <Card>
              <div className="card-head"><h2>بطولات</h2><Badge>{tournaments.length}</Badge></div>
              {tournaments.map((t) => (
                <Link key={t.id} to={`/tournaments/${t.id}`} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 700 }}>{t.name}</span>
                  <small className="muted">{SYSTEM_LABELS[t.system]} · {STATUS_LABELS[t.status]}</small>
                </Link>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
