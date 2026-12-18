import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, Spinner, TeamLogo } from '../components/ui';

interface Comp { id: string; name: string; name_ar: string | null; code: string | null; area_name: string | null; emblem: string | null }

export default function Competitions() {
  const [comps, setComps] = useState<Comp[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [c, m] = await Promise.all([
        supabase.from('ext_competitions').select('id,name,name_ar,code,area_name,emblem').order('name'),
        supabase.from('ext_matches').select('competition_id,status'),
      ]);
      const list = ((c.data as Comp[]) ?? []).slice();
      list.sort((a, b) => {
        const pa = a.id === 'EGY1' ? 0 : 1;
        const pb = b.id === 'EGY1' ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return (a.name_ar ?? a.name).localeCompare(b.name_ar ?? b.name, 'ar');
      });
      setComps(list);
      const map: Record<string, number> = {};
      for (const row of (m.data ?? []) as { competition_id: string; status: string }[]) {
        if (row.status === 'FINISHED') continue;
        map[row.competition_id] = (map[row.competition_id] ?? 0) + 1;
      }
      setCounts(map);
      setLoading(false);
    })();
  }, []);

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="hero">
        <h1>البطولات</h1>
        <p>كل المسابقات اللي بنغطيها، بمبارياتها ونتايجها وترتيبها.</p>
      </div>

      {comps.length ? (
        <Card>
          {comps.map((c) => (
            <Link
              key={c.id}
              to={`/competitions/${c.id}`}
              className="row between"
              style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}
            >
              <span className="row" style={{ gap: 10 }}>
                <TeamLogo name={c.name_ar ?? c.name} url={c.emblem} />
                <span>
                  <span className="team-name">
                    <span className="ar" style={{ fontWeight: 800 }}>{c.name_ar ?? c.name}</span>
                  </span>
                  <small className="muted">{c.area_name ?? ''}</small>
                </span>
              </span>
              <span className="muted">{counts[c.id] ? `${counts[c.id]} مباراة` : '›'}</span>
            </Link>
          ))}
        </Card>
      ) : (
        <Empty icon="🏆" title="لسه مفيش مسابقات" sub="المزامنة بتجيب المسابقات من مزود البيانات" />
      )}

      <Card>
        <div className="row between">
          <div>
            <strong>بطولاتك اللي عملتها</strong>
            <div><small className="muted">لو عايز تعمل بطولة بين أصحابك وتسحب قرعة</small></div>
          </div>
          <Link to="/my-tournaments" className="btn ghost sm">افتح</Link>
        </div>
      </Card>
    </div>
  );
}
