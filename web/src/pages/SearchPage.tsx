import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, Input, Spinner, TeamLogo } from '../components/ui';

interface Team { id: string; name: string; name_ar: string | null; crest: string | null }
interface Comp { id: string; name: string; name_ar: string | null; emblem: string | null }

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [comps, setComps] = useState<Comp[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 1) { setTeams([]); setComps([]); return; }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [a, b] = await Promise.all([
        supabase.from('ext_teams').select('id,name,name_ar,crest').or(`name.ilike.${like},name_ar.ilike.${like}`).limit(30),
        supabase.from('ext_competitions').select('id,name,name_ar,emblem').or(`name.ilike.${like},name_ar.ilike.${like}`).limit(10),
      ]);
      if (cancelled) return;
      setTeams((a.data as Team[]) ?? []);
      setComps((b.data as Comp[]) ?? []);
      setLoading(false);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  return (
    <div>
      <div className="hero">
        <h1>البحث</h1>
        <p>اكتب اسم فريق أو دوري، بالعربي أو الإنجليزي.</p>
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
                <TeamLogo name={c.name_ar ?? c.name} url={c.emblem} />
                <strong>{c.name_ar ?? c.name}</strong>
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
                <TeamLogo name={t.name_ar ?? t.name} url={t.crest} />
                <span>
                  <strong>{t.name_ar ?? t.name}</strong>
                  {t.name_ar && t.name_ar !== t.name ? <><br /><small className="muted">{t.name}</small></> : null}
                </span>
              </span>
              <span className="muted">›</span>
            </Link>
          ))}
        </Card>
      ) : null}

      {!loading && q.trim() && !teams.length && !comps.length ? (
        <Empty icon="🔎" title="مفيش نتايج" sub="جرّب اسم تاني" />
      ) : null}
    </div>
  );
}
