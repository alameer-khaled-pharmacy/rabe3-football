import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Badge, Card, Empty, Spinner, TeamLogo } from '../components/ui';
import { POSITION_LABELS, type Player, type Team } from '../lib/types';

interface StatRow {
  matches_played: number;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
}

export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const [player, setPlayer] = useState<Player | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [stats, setStats] = useState<StatRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: p } = await supabase.from('players').select('id,team_id,user_id,full_name,photo_url,jersey_number,position,city,is_captain,status,created_at,updated_at').eq('id', id).maybeSingle();
      const row = (p as Player) ?? null;
      setPlayer(row);
      if (row) {
        const [t, s] = await Promise.all([
          row.team_id ? supabase.from('teams').select('id,name,short_name,logo_url,photo_url,coach_name,manager_name,founded_on,city,format,owner_id,created_at,updated_at').eq('id', row.team_id).maybeSingle() : Promise.resolve({ data: null }),
          supabase.from('v_player_stats').select('matches_played,goals,assists,yellow_cards,red_cards').eq('player_id', id).maybeSingle(),
        ]);
        setTeam((t.data as Team) ?? null);
        setStats((s.data as StatRow) ?? null);
      }
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <Spinner />;
  if (!player) return <Empty icon="👤" title="اللاعب مش موجود" />;

  return (
    <div>
      <Card>
        <div className="row" style={{ gap: 14 }}>
          <TeamLogo name={player.full_name} url={player.photo_url} size="lg" />
          <div style={{ flex: 1 }}>
            <h1 style={{ marginBottom: 2 }}>{player.full_name}</h1>
            <small className="muted">
              {player.position ? POSITION_LABELS[player.position] : 'مركز غير محدد'}
              {player.jersey_number ? ` · رقم ${player.jersey_number}` : ''}
            </small>
            <div className="row wrap mt">
              {player.is_captain ? <Badge kind="primary">كابتن الفريق</Badge> : null}
              {team ? <Link to={`/teams/${team.id}`}><Badge>{team.name}</Badge></Link> : <Badge>بدون فريق</Badge>}
              {player.city ? <Badge>{player.city}</Badge> : null}
              {player.status === 'injured' ? <Badge kind="warn">مصاب</Badge> : null}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid cols-3 mt">
        <div className="stat"><div className="n">{stats?.matches_played ?? 0}</div><div className="l">مباريات</div></div>
        <div className="stat"><div className="n">{stats?.goals ?? 0}</div><div className="l">أهداف</div></div>
        <div className="stat"><div className="n">{stats?.assists ?? 0}</div><div className="l">صناعة أهداف</div></div>
        <div className="stat"><div className="n">{stats?.yellow_cards ?? 0}</div><div className="l">بطاقات صفراء</div></div>
        <div className="stat"><div className="n">{stats?.red_cards ?? 0}</div><div className="l">بطاقات حمراء</div></div>
      </div>

      <Card>
        <p className="small muted" style={{ margin: 0 }}>
          الإحصائيات بتتحسب أوتوماتيك من أحداث المباريات المعتمدة، مش إدخال يدوي.
        </p>
      </Card>

      <div className="mt"><Link to="/teams" className="small muted">← الفرق</Link></div>
    </div>
  );
}
