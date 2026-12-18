import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, ScoreLine, Spinner, TeamLogo, useToast } from '../components/ui';
import { fmtDate, fmtTime, teamPrimary, teamSecondary } from '../lib/format';

interface M {
  id: string; competition_id: string; competition_name: string; utc_date: string; status: string;
  matchday: number | null; stage: string | null; group_name: string | null;
  home_team_id: string; home_team_name: string; home_team_crest: string | null;
  away_team_id: string; away_team_name: string; away_team_crest: string | null;
  home_score: number | null; away_score: number | null;
}
interface Comment { id: string; author_name: string; body: string; created_at: string; user_id: string }

const TABS = [
  { key: 'details', label: 'تفاصيل' },
  { key: 'events', label: 'أحداث' },
  { key: 'fans', label: 'الجمهور' },
] as const;

export default function WorldMatch() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { push } = useToast();
  const [m, setM] = useState<M | null>(null);
  const [ar, setAr] = useState<Record<string, string>>({});
  const [compAr, setCompAr] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('details');
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadComments = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from('match_comments')
      .select('id,author_name,body,created_at,user_id')
      .eq('match_id', id)
      .order('created_at', { ascending: false })
      .limit(100);
    setComments((data as Comment[]) ?? []);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase.from('ext_matches').select('*').eq('id', id).maybeSingle();
      const match = (data as M) ?? null;
      setM(match);
      if (match) {
        const [t, c] = await Promise.all([
          supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null),
          supabase.from('ext_competitions').select('name_ar').eq('id', match.competition_id).maybeSingle(),
        ]);
        const map: Record<string, string> = {};
        for (const row of (t.data ?? []) as { id: string; name_ar: string }[]) map[row.id] = row.name_ar;
        setAr(map);
        setCompAr((c.data as { name_ar: string | null } | null)?.name_ar ?? null);
      }
      setLoading(false);
      void loadComments();
    })();
  }, [id, loadComments]);

  const send = async () => {
    const text = body.trim();
    if (!text || !id) return;
    if (!profile) { push('سجّل دخول عشان تعلّق', 'error'); return; }
    setBusy(true);
    const { error } = await supabase.from('match_comments').insert({
      match_id: id,
      user_id: profile.id,
      author_name: profile.full_name?.trim() || 'مشجع',
      body: text.slice(0, 600),
    });
    setBusy(false);
    if (error) { push('التعليق م اتبعتش، جرّب تاني', 'error'); return; }
    setBody('');
    void loadComments();
  };

  if (loading) return <Spinner />;
  if (!m) return <Empty icon="⚽" title="المباراة مش موجودة" sub="يمكن المزامنة لسه ماجابتش الماتش ده" />;

  const home = teamPrimary(m.home_team_name, ar[m.home_team_id]);
  const away = teamPrimary(m.away_team_name, ar[m.away_team_id]);
  const finished = m.status === 'FINISHED';

  return (
    <div>
      <div className="hero">
        <div className="row between">
          <div>
            <small style={{ color: 'rgba(255,255,255,.75)' }}>{compAr ?? m.competition_name}</small>
            <h1 style={{ margin: 0, fontSize: 20 }}>{home} × {away}</h1>
          </div>
          <Badge kind="primary">{finished ? 'انتهت' : m.status === 'IN_PLAY' ? 'جارية' : 'لم تبدأ'}</Badge>
        </div>
        <div className="row" style={{ gap: 18, marginTop: 14, alignItems: 'center', justifyContent: 'center' }}>
          <div className="team home" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <TeamLogo name={m.home_team_name} url={m.home_team_crest} />
            <span className="team-name" style={{ alignItems: 'flex-end' }}>
              <span className="ar" style={{ color: '#fff' }}>{home}</span>
              {teamSecondary(m.home_team_name, ar[m.home_team_id]) ? <span className="en" style={{ color: 'rgba(255,255,255,.65)' }}>{teamSecondary(m.home_team_name, ar[m.home_team_id])}</span> : null}
            </span>
          </div>
          <div style={{ fontSize: 30, fontWeight: 900, color: '#fff' }}>
            {m.home_score === null ? fmtTime(m.utc_date) : <ScoreLine home={m.home_score} away={m.away_score} />}
          </div>
          <div className="team away" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <TeamLogo name={m.away_team_name} url={m.away_team_crest} />
            <span className="team-name">
              <span className="ar" style={{ color: '#fff' }}>{away}</span>
              {teamSecondary(m.away_team_name, ar[m.away_team_id]) ? <span className="en" style={{ color: 'rgba(255,255,255,.65)' }}>{teamSecondary(m.away_team_name, ar[m.away_team_id])}</span> : null}
            </span>
          </div>
        </div>
      </div>

      <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
        {TABS.map((t) => (
          <button key={t.key} className={`chip ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      {tab === 'details' ? (
        <Card>
          <table>
            <tbody>
              <tr><th style={{ textAlign: 'right', width: 130 }}>البطولة</th><td>{compAr ?? m.competition_name}</td></tr>
              {m.matchday ? <tr><th style={{ textAlign: 'right' }}>الجولة</th><td>{m.matchday}</td></tr> : null}
              <tr><th style={{ textAlign: 'right' }}>التاريخ</th><td>{fmtDate(m.utc_date)}</td></tr>
              <tr><th style={{ textAlign: 'right' }}>الوقت</th><td>{fmtTime(m.utc_date)} بتوقيت القاهرة</td></tr>
              <tr><th style={{ textAlign: 'right' }}>الحالة</th><td>{finished ? 'انتهت' : m.status === 'IN_PLAY' ? 'جارية' : 'لم تبدأ'}</td></tr>
              <tr><th style={{ textAlign: 'right' }}>الملعب</th><td className="muted">مش متاح من المصدر المجاني</td></tr>
              <tr><th style={{ textAlign: 'right' }}>الحكم</th><td className="muted">مش متاح من المصدر المجاني</td></tr>
              <tr><th style={{ textAlign: 'right' }}>النقل</th><td className="muted">مش متاح من المصدر المجاني</td></tr>
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === 'events' ? (
        <Card>
          <Empty
            icon="⏱"
            title="المصدر مابيبعتش أحداث الماتش ده"
            sub="الخطة المجانية بتوفر النتيجة النهائية بس، مفيش دقايق ولا هدافين. مش هنحط أحداث من عندنا."
          />
        </Card>
      ) : null}

      {tab === 'fans' ? (
        <Card>
          {profile ? (
            <>
              <textarea
                className="input"
                rows={3}
                placeholder="اكتب تعليقك على الماتش"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                style={{ width: '100%', resize: 'vertical' }}
              />
              <div className="row between mt">
                <small className="muted">{body.length}/600</small>
                <Button size="sm" disabled={busy || !body.trim()} onClick={send}>انشر</Button>
              </div>
            </>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              <Link to="/login">سجّل دخول</Link> عشان تكتب تعليق. التعليقات بتظهر للكل.
            </p>
          )}
          <div className="mt">
            {comments.length ? comments.map((c) => (
              <div key={c.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
                <div className="row between">
                  <strong style={{ fontSize: 13 }}>{c.author_name}</strong>
                  <small className="muted">{fmtDate(c.created_at)} · {fmtTime(c.created_at)}</small>
                </div>
                <div style={{ marginTop: 4 }}>{c.body}</div>
              </div>
            )) : <Empty icon="💬" title="مفيش تعليقات لسه" sub="كن أول واحد يعلّق على الماتش" />}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
