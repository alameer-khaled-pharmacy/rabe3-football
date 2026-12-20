import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Input, ScoreLine, Spinner, TeamLogo, useToast } from '../components/ui';
import { fmtDate, fmtTime } from '../lib/format';
import WorldMatches from '../components/WorldMatches';
import { initNotifications, notificationsSupported, sendTestNotification, syncMatchReminders, syncResultNotifications } from '../lib/notify';

interface ExtTeam { id: string; name: string; name_ar?: string | null; crest: string | null }
interface ExtMatch {
  id: string; competition_id: string; competition_name: string; utc_date: string; status: string;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null; matchday: number | null;
}
interface ExtStanding {
  competition_id: string; position: number; team_id: string; team_name: string; team_crest: string | null;
  played: number; won: number; drawn: number; lost: number; goals_for: number; goals_against: number;
  goal_difference: number; points: number;
}

const LS_KEY = 'rf-favorite-teams';

export default function FanHome() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [favs, setFavs] = useState<{ id: string; name: string }[]>([]);
  const [picking, setPicking] = useState(false);
  const initialQ = new URLSearchParams(window.location.search).get('q')
    ?? new URLSearchParams(useLocation().search).get('q') ?? '';
  const [q, setQ] = useState(initialQ);
  const [teams, setTeams] = useState<ExtTeam[]>([]);
  const [matches, setMatches] = useState<ExtMatch[]>([]);
  const [table, setTable] = useState<ExtStanding[]>([]);
  const [freshness, setFreshness] = useState<{ last_success_at: string | null; status: string | null } | null>(null);

  // load saved choices
  useEffect(() => {
    (async () => {
      let local: { id: string; name: string }[] = [];
      try { local = JSON.parse(localStorage.getItem(LS_KEY) ?? '[]') ?? []; } catch { local = []; }
      if (!Array.isArray(local)) local = [];
      if (profile) {
        const { data } = await supabase.from('user_prefs').select('favorite_team_ids').eq('user_id', profile.id).maybeSingle();
        const ids: string[] = data?.favorite_team_ids ?? [];
        if (ids.length) {
          const { data: rows } = await supabase.from('ext_teams').select('id,name').in('id', ids);
          const byId = new Map((rows ?? []).map((r: { id: string; name: string }) => [r.id, r.name]));
          local = ids.map((id) => ({ id, name: byId.get(id) ?? '' }));
        }
      }
      setFavs(local);
      setPicking(local.length === 0);
      setLoading(false);
    })();
  }, [profile]);

  // team search for the picker: Arabic or English, partial words
  useEffect(() => {
    if (!picking) return;
    const term = q.trim();
    let cancelled = false;
    (async () => {
      if (term.length >= 1) {
        const { data } = await supabase.rpc('fn_search_teams', { p_q: term, p_limit: 40 });
        if (!cancelled) setTeams(((data as ExtTeam[]) ?? []));
        return;
      }
      const [page, egy] = await Promise.all([
        supabase.from('ext_teams').select('id,name,name_ar,crest').limit(400),
        supabase.from('ext_standings').select('team_id').eq('competition_id', 'EGY1'),
      ]);
      const egyIds = new Set(((egy.data ?? []) as { team_id: string }[]).map((r) => r.team_id));
      const all = ((page.data as ExtTeam[]) ?? []).slice();
      const arName = (t: ExtTeam) => t.name_ar ?? t.name;
      const pinRank = (t: ExtTeam) => (t.name === 'Al Ahly' ? 0 : t.name === 'Zamalek' ? 1 : 2);
      const rank = (t: ExtTeam) => (pinRank(t) < 2 ? 0 : egyIds.has(t.id) ? 1 : 2);
      all.sort((a, b) => rank(a) - rank(b) || pinRank(a) - pinRank(b) || arName(a).localeCompare(arName(b), 'ar'));
      const list = all;
      if (!cancelled) setTeams(list);
    })();
    return () => { cancelled = true; };
  }, [q, picking]);

  // data for the followed teams
  useEffect(() => {
    if (!favs.length) return;
    const ids = favs.map((f) => f.id).join(',');
    (async () => {
      const [ms, fresh] = await Promise.all([
        supabase.from('ext_matches').select('*').or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).order('utc_date').limit(120),
        supabase.from('provider_sync').select('last_success_at,status').eq('id', 'football-data:matches').maybeSingle(),
      ]);
      const rows = (ms.data as ExtMatch[]) ?? [];
      setMatches(rows);
      setFreshness((fresh.data as { last_success_at: string | null; status: string | null }) ?? null);
      if (notificationsSupported()) {
        void initNotifications().then(() => syncMatchReminders(rows)).then(() => syncResultNotifications(rows));
      }
    })();
  }, [favs]);

  const compId = useMemo(() => {
    const finished = matches.find((m) => m.status === 'FINISHED' || m.status === 'IN_PLAY');
    return (finished ?? matches[0])?.competition_id ?? null;
  }, [matches]);

  useEffect(() => {
    if (!compId) { setTable([]); return; }
    (async () => {
      const { data } = await supabase.from('ext_standings').select('*').eq('competition_id', compId).order('position').limit(30);
      setTable((data as ExtStanding[]) ?? []);
    })();
  }, [compId]);

  const [compName, setCompName] = useState<string | null>(null);
  const [arMap, setArMap] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null);
      const map: Record<string, string> = {};
      for (const r of (data ?? []) as { id: string; name_ar: string }[]) map[r.id] = r.name_ar;
      setArMap(map);
    })();
  }, []);

  useEffect(() => {
    if (!compId) { setCompName(null); return; }
    (async () => {
      const { data } = await supabase.from('ext_competitions').select('name,name_ar').eq('id', compId).maybeSingle();
      const row = data as { name?: string; name_ar?: string | null } | null;
      setCompName(row?.name_ar ?? row?.name ?? null);
    })();
  }, [compId]);

  const isChosen = (id: string) => favs.some((f) => f.id === id);

  const toggle = (t: ExtTeam) => {
    setFavs((cur) => (cur.some((f) => f.id === t.id)
      ? cur.filter((f) => f.id !== t.id)
      : [...cur, { id: t.id, name: t.name_ar ?? t.name }]));
  };

  const saveChoices = async () => {
    localStorage.setItem(LS_KEY, JSON.stringify(favs));
    setPicking(false);
    if (profile) {
      const { error } = await supabase.from('user_prefs').upsert({
        user_id: profile.id,
        favorite_team_ids: favs.map((f) => f.id),
        favorite_team_id: favs[0]?.id ?? null,
        favorite_team_name: favs[0]?.name ?? null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) push('اتحفظ على الجهاز، بس مش على حسابك', 'error');
    }
  };

  if (loading) return <Spinner />;

  if (picking) {
    return (
      <div>
        <div className="hero">
          <h1>اختار فرقك</h1>
          <p>اختار 4 أو 5 فرق تتابعها، وهنجيب ماتشاتهم ونتايجهم وترتيب بطولاتهم، ونبعتلك تنبيه قبل كل ماتش.</p>
        </div>
        <Card>
          <Input autoFocus placeholder="ابحث بالعربي أو بالإنجليزي" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="row between mt">
            <small className="muted">{favs.length ? `اخترت ${favs.length} فريق` : 'لسه مختارتش حاجة'}</small>
            <Button size="sm" onClick={saveChoices} disabled={!favs.length}>تم</Button>
          </div>
          {favs.length ? (
            <div className="row wrap mt">
              {favs.map((f) => (
                <button key={f.id} className="chip on" onClick={() => setFavs((cur) => cur.filter((x) => x.id !== f.id))}>
                  {f.name || 'فريق'} ✕
                </button>
              ))}
            </div>
          ) : null}
        </Card>
        {teams.length ? (
          <Card>
            {teams.map((t) => (
              <button
                key={t.id}
                onClick={() => toggle(t)}
                className="row between"
                style={{ width: '100%', background: 'transparent', border: 0, borderBottom: '1px solid var(--border)', padding: '10px 0', cursor: 'pointer', color: 'inherit' }}
              >
                <span className="row" style={{ gap: 10 }}>
                  <TeamLogo name={t.name_ar ?? t.name} url={t.crest} />
                  <span style={{ fontWeight: 700 }}>{t.name_ar ?? t.name}</span>
                </span>
                <span style={{ color: isChosen(t.id) ? 'var(--primary)' : 'var(--muted)', fontWeight: 900 }}>{isChosen(t.id) ? '✓' : '+'}</span>
              </button>
            ))}
          </Card>
        ) : (
          <Empty icon="⚽" title="مفيش نتايج للبحث ده" sub="جرّب اسم تاني بالعربي أو بالإنجليزي" />
        )}
        <WorldMatches />
      </div>
    );
  }

  const now = Date.now();
  const upcoming = matches.filter((m) => m.status !== 'FINISHED' && new Date(m.utc_date).getTime() >= now - 3 * 3600 * 1000);
  const results = matches.filter((m) => m.status === 'FINISHED').reverse();
  const nextMatch = upcoming[0];
  const lastResult = results[0];
  const todayMatches = matches.filter((m) => {
    const d = new Date(m.utc_date);
    const t = new Date();
    return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
  });

  const scoreLine = (m: ExtMatch) =>
    m.home_score === null || m.away_score === null ? fmtTime(m.utc_date) : null;

  const matchRow = (m: ExtMatch) => (
    <div key={m.id} className="match-row">
      <div className="team home">
        <span style={{ textAlign: 'right' }}>{arMap[m.home_team_id] ?? m.home_team_name}</span>
        <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
      </div>
      <div style={{ textAlign: 'center' }}>
        <div className={`score-pill ${m.home_score === null ? 'pending' : ''}`}>
          {scoreLine(m) ?? <ScoreLine home={m.home_score} away={m.away_score} />}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{fmtDate(m.utc_date)}</div>
      </div>
      <div className="team away">
        <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
        <span>{arMap[m.away_team_id] ?? m.away_team_name}</span>
      </div>
      <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)' }}>{m.competition_name}{m.matchday ? ` · جولة ${m.matchday}` : ''}</div>
    </div>
  );

  return (
    <div>
      <div className="hero">
        <div className="row between">
          <div>
            <small style={{ color: 'rgba(255,255,255,.75)' }}>فرقك</small>
            <h1 style={{ margin: 0, fontSize: 22 }}>{favs.map((f) => arMap[f.id] ?? f.name).filter(Boolean).join(' · ')}</h1>
          </div>
          <Button variant="ghost" size="sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => { setPicking(true); setQ(''); }}>تغيير</Button>
        </div>
      </div>

      <WorldMatches />

      <Card>
        <div className="card-head"><h2>الماتش الجاي</h2></div>
        {nextMatch ? matchRow(nextMatch) : <Empty icon="📅" title="مفيش ماتشات قادمة في البيانات" />}
      </Card>

      <Card>
        <div className="card-head"><h2>آخر نتيجة</h2></div>
        {lastResult ? matchRow(lastResult) : <Empty icon="📊" title="مفيش نتايج لسه" />}
      </Card>

      {todayMatches.length > 0 && (
        <Card>
          <div className="card-head"><h2>ماتشات النهاردة</h2></div>
          {todayMatches.map(matchRow)}
        </Card>
      )}

      <Card>
        <div className="card-head">
          <h2>ترتيب البطولة</h2>
          {compName ? <Badge>{compName}</Badge> : null}
        </div>
        {table.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>#</th><th className="team-cell">الفريق</th><th>لعب</th><th>ف</th><th>ت</th><th>خ</th><th>+/-</th><th>نقاط</th></tr></thead>
              <tbody>
                {table.map((r) => (
                  <tr key={`${r.competition_id}-${r.team_id}`} style={favs.some((f) => f.id === r.team_id) ? { background: 'color-mix(in srgb, var(--primary) 10%, transparent)', fontWeight: 800 } : undefined}>
                    <td>{r.position}</td>
                    <td className="team-cell">
                      <span className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
                        <TeamLogo name={r.team_name} url={r.team_crest} />
                        <span>{arMap[r.team_id] ?? r.team_name}</span>
                      </span>
                    </td>
                    <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td>
                    <td>{r.goal_difference}</td><td style={{ fontWeight: 900 }}>{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon="📋" title="الترتيب لسه متحملش" sub="بيتم تحديثه من مزود البيانات كل ربع ساعة" />}
      </Card>

      <Card>
        <p className="small muted" style={{ margin: 0 }}>
          {freshness?.last_success_at
            ? `آخر تحديث للبيانات: ${new Date(freshness.last_success_at).toLocaleString('ar-EG')}`
            : 'لسه مفيش تحديث ناجح من مزود البيانات.'}
          {' '}النتايج على الخطة المجانية بتوصل متأخرة، مش لحظية.
        </p>
        {notificationsSupported() ? (
          <div className="row wrap mt">
            <Button size="sm" variant="ghost" onClick={async () => {
              const ok = await sendTestNotification();
              push(ok ? 'هنبعتلك إشعار تجريبي بعد ٨ ثواني' : 'مقدرتش أجدول الإشعار', ok ? 'ok' : 'error');
            }}>جرّب الإشعار</Button>
            <small className="muted">التنبيهات بتوصل على الموبايل حتى لو التطبيق مقفول.</small>
          </div>
        ) : null}
      </Card>

      <div className="row wrap">
        <Link to="/matches" className="btn ghost sm">كل المباريات</Link>
        <Link to="/tournaments" className="btn ghost sm">البطولات المحلية</Link>
        {profile?.role === 'admin' ? <Link to="/manage" className="btn ghost sm">لوحة الإدارة</Link> : null}
      </div>
    </div>
  );
}
