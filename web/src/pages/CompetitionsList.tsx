import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, Empty, Spinner, TeamLogo } from '../components/ui';

interface Comp {
  id: string; name: string; name_ar: string | null; area_name: string | null;
  emblem: string | null; region: string | null; kind: string; source_has_fixtures: boolean | null; last_sync_result: string | null;
}
interface Count { competition_id: string; matches: number; upcoming: number; next_match: string | null }

const REGIONS = ['عربي', 'أفريقي', 'أوروبي', 'قاري', 'سيدات', 'شباب'] as const;

export default function CompetitionsList({ kind }: { kind: 'league' | 'cup' }) {
  const [comps, setComps] = useState<Comp[]>([]);
  const [counts, setCounts] = useState<Record<string, Count>>({});
  const [region, setRegion] = useState<string>('عربي');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [c, n] = await Promise.all([
        supabase.from('ext_competitions').select('id,name,name_ar,area_name,emblem,region,kind,source_has_fixtures,last_sync_result').eq('kind', kind),
        supabase.from('v_competition_counts').select('competition_id,matches,upcoming,next_match'),
      ]);
      if (c.error) setError(c.error.message);
      const list = ((c.data as Comp[]) ?? []).slice();
      const map: Record<string, Count> = {};
      for (const row of (n.data ?? []) as Count[]) map[row.competition_id] = row;
      setComps(list);
      setCounts(map);
      setLoading(false);
    })();
  }, [kind]);

  const inRegion = useMemo(() => {
    const list = comps.filter((c) => (c.region ?? 'عربي') === region);
    list.sort((a, b) => {
      const ca = counts[a.id]?.matches ?? 0;
      const cb = counts[b.id]?.matches ?? 0;
      if (!!ca !== !!cb) return cb - ca;
      return (a.name_ar ?? a.name).localeCompare(b.name_ar ?? b.name, 'ar');
    });
    return list;
  }, [comps, counts, region]);

  const withData = comps.filter((c) => (counts[c.id]?.matches ?? 0) > 0).length;

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="hero">
        <h1>{kind === 'league' ? 'الدوريات' : 'البطولات'}</h1>
        <p>
          {kind === 'league'
            ? 'دوريات عربية وأفريقية وأوروبية: الجدول والمباريات والنتايج.'
            : 'الكؤوس والبطولات القصيرة: الأدوار والمباريات والنتايج.'}
        </p>
        <small style={{ color: 'rgba(255,255,255,.7)' }}>
          متاح بيانات {withData} من {comps.length}
        </small>
      </div>

      <div className="tabs" style={{ marginBottom: 12 }}>
        {REGIONS.map((r) => (
          <button key={r} className={region === r ? 'active' : ''} onClick={() => setRegion(r)}>{r}</button>
        ))}
      </div>

      {error ? <Card><Empty icon="⚠️" title="مش قادر أحمّل القائمة" sub={error} /></Card> : null}

      {region === 'قاري' ? (
        <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
          المسابقات القارية المتاحة من المصدر هي اللي تحت، وكل واحدة مكتوب آخر نسخة اتلعبت. كأس الخليج وكأس العالم للأندية وكرة الصالات والشاطئية مش موجودة في المصدر المجاني خالص، فمش معروضة بدل ما تظهر فاضية. وبطولات زي كأس الأمم الأفريقية وكأس آسيا ودوري الأمم بتظهر بآخر نسخة لعبت لأنها مش مقامة دلوقتي.
        </p>
      ) : null}

      {inRegion.length ? (
        <Card>
          {inRegion.map((c) => {
            const n = counts[c.id];
            const hasData = (n?.matches ?? 0) > 0;
            return (
              <Link key={c.id} to={`/competitions/${c.id}`} className="row between"
                style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', color: 'inherit' }}>
                <span className="row" style={{ gap: 10 }}>
                  <TeamLogo name={c.name_ar ?? c.name} url={c.emblem} />
                  <span>
                    <span className="team-name"><span className="ar" style={{ fontWeight: 800 }}>{c.name_ar ?? c.name}</span></span>
                    <small className="muted">{hasData ? `${n.upcoming ? `${n.upcoming} جاية · ` : ''}${n.matches} مباراة${!n.upcoming && n.matches && c.kind === 'cup' ? ' · مش مقامة دلوقتي' : ''}` : (c.last_sync_result === 'ok_empty' ? 'مش متاح من المصدر' : 'لسه ما اتزامنش')}</small>
                  </span>
                </span>
                <span className="muted">{hasData ? '›' : ''}</span>
              </Link>
            );
          })}
        </Card>
      ) : (
        <Empty icon="🏆" title="مفيش مسابقات في القسم ده" sub="القائمة بتيجي من مزود البيانات" />
      )}
    </div>
  );
}
