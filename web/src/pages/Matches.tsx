import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import MatchCard from '../components/MatchCard';
import { Card, Empty, Input, Spinner } from '../components/ui';
import type { MatchRow, MatchStatus } from '../lib/types';

const FILTERS: { key: MatchStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'scheduled', label: 'قادمة' },
  { key: 'live', label: 'مباشر' },
  { key: 'finished', label: 'بانتظار الاعتماد' },
  { key: 'approved', label: 'معتمدة' },
];

export default function Matches() {
  const [rows, setRows] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<MatchStatus | 'all'>('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('v_matches').select('*').not('home_team_id', 'is', null).order('kickoff_at', { ascending: false }).limit(200);
      setRows((data as MatchRow[]) ?? []);
      setLoading(false);
    })();
  }, []);

  const visible = rows.filter((m) => (filter === 'all' || m.status === filter)
    && (!q || (m.home_team_name ?? '').includes(q) || (m.away_team_name ?? '').includes(q) || m.tournament_name.includes(q)));

  return (
    <div>
      <h1>المباريات</h1>
      <Card>
        <Input placeholder="ابحث بفريق أو بطولة" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tabs mt" style={{ marginBottom: 0 }}>
          {FILTERS.map((f) => (
            <button key={f.key} className={filter === f.key ? 'active' : ''} onClick={() => setFilter(f.key)}>{f.label}</button>
          ))}
        </div>
      </Card>
      {loading ? <Spinner /> : visible.length ? (
        <Card>
          {visible.map((m) => <MatchCard key={m.id} m={m} />)}
        </Card>
      ) : <Empty icon="⚽" title="مفيش مباريات مطابقة" />}
    </div>
  );
}
