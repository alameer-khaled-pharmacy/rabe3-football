import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { useToast } from './ui';

export default function FavButton({ teamId, tournamentId, playerId }: { teamId?: string; tournamentId?: string; playerId?: string }) {
  const { profile } = useAuth();
  const { push } = useToast();
  const [rowId, setRowId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    let query = supabase.from('favorites').select('id').eq('user_id', profile.id);
    if (teamId) query = query.eq('team_id', teamId);
    if (tournamentId) query = query.eq('tournament_id', tournamentId);
    if (playerId) query = query.eq('player_id', playerId);
    query.maybeSingle().then(({ data }) => setRowId((data as { id: string } | null)?.id ?? null));
  }, [profile, teamId, tournamentId, playerId]);

  if (!profile) return null;

  const toggle = async () => {
    setBusy(true);
    if (rowId) {
      const { error } = await supabase.from('favorites').delete().eq('id', rowId);
      if (!error) { setRowId(null); push('اتشال من المفضلة'); }
    } else {
      const { data, error } = await supabase.from('favorites')
        .insert({ user_id: profile.id, team_id: teamId ?? null, tournament_id: tournamentId ?? null, player_id: playerId ?? null })
        .select('id').single();
      if (error) push(error.message, 'error');
      else { setRowId((data as { id: string }).id); push('اتضاف للمفضلة'); }
    }
    setBusy(false);
  };

  return (
    <button className="icon-btn" onClick={toggle} disabled={busy} title={rowId ? 'إزالة من المفضلة' : 'إضافة للمفضلة'} aria-label="مفضلة">
      {rowId ? '★' : '☆'}
    </button>
  );
}
