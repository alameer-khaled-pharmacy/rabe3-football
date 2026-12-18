import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import BracketPoster, { type BracketMatch } from '../components/BracketPoster';
import { Badge, Button, Card, Empty, Spinner, useToast } from '../components/ui';
import { STAGE_LABELS, SYSTEM_LABELS, type Tournament } from '../lib/types';

const POSTER_W = 1080;

export default function DrawPage() {
  const { id } = useParams<{ id: string }>();
  const { profile, isAdmin } = useAuth();
  const { push } = useToast();
  const [t, setT] = useState<Tournament | null>(null);
  const [rows, setRows] = useState<BracketMatch[]>([]);
  const [teamCount, setTeamCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(0.5);
  const wrapRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [tr, br, tt] = await Promise.all([
      supabase.from('tournaments').select('*').eq('id', id).maybeSingle(),
      supabase.from('v_bracket').select('*').eq('tournament_id', id).order('round').order('bracket_slot'),
      supabase.from('tournament_teams').select('id').eq('tournament_id', id),
    ]);
    setT((tr.data as Tournament) ?? null);
    setRows((br.data as BracketMatch[]) ?? []);
    setTeamCount((tt.data ?? []).length);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const compute = () => {
      const w = wrapRef.current?.clientWidth ?? POSTER_W;
      setScale(Math.min(1, w / POSTER_W));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, [loading]);

  if (loading) return <Spinner />;
  if (!t) return <Empty title="البطولة مش موجودة" />;

  const canManage = isAdmin || t.organizer_id === profile?.id;
  const hasBracket = rows.length > 0;

  const draw = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('fn_draw_knockout', { p_tournament: t.id, p_shuffle: true });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push(`القرعة اتسحبت: ${(data as { matches_created: number })?.matches_created ?? 0} ماتش`);
    load();
  };

  const drawGroups = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('fn_draw_groups', { p_tournament: t.id, p_shuffle: true });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push('القرعة وزّعت الفرق على المجموعات');
    load();
  };

  const reset = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('fn_reset_draw', { p_tournament: t.id });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push('اتمسحت القرعة — تقدر تسحبها من جديد');
    load();
  };

  const exportPng = async () => {
    const node = posterRef.current?.querySelector('.bracket-poster') as HTMLElement | null;
    if (!node) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true, backgroundColor: '#05130d' });
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], 'rabe3-draw.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: t.name });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'rabe3-draw.png';
        a.click();
        URL.revokeObjectURL(url);
      }
      push('الصورة جاهزة');
    } catch (err) {
      push(String(err).slice(0, 120), 'error');
    }
    setBusy(false);
  };

  const finalRound = rows.length ? Math.max(...rows.map((r) => r.round)) : 0;
  const finalMatch = rows.find((r) => r.round === finalRound);
  const champion = finalMatch?.winner_team_id
    ? (finalMatch.winner_team_id === finalMatch.home_team_id ? finalMatch.home_name : finalMatch.away_name)
    : null;

  const stageLabel = (() => {
    const first = rows.find((r) => r.round === 1);
    if (!first) return 'القرعة';
    return STAGE_LABELS[first.stage as keyof typeof STAGE_LABELS] ?? 'القرعة';
  })();

  return (
    <div>
      <Card>
        <div className="row between">
          <div>
            <h1 style={{ marginBottom: 2 }}>قرعة {t.name}</h1>
            <small className="muted">{SYSTEM_LABELS[t.system]} · {teamCount} فريق</small>
          </div>
          <Badge kind="primary">{hasBracket ? stageLabel : 'لسه متسحبتش'}</Badge>
        </div>

        {canManage ? (
          <div className="row wrap mt">
            {!hasBracket ? (
              <>
                <Button size="sm" disabled={busy || teamCount < 2} onClick={draw}>إجراء القرعة</Button>
                {(t.system === 'groups' || t.system === 'groups_knockout') ? (
                  <Button size="sm" variant="soft" disabled={busy || teamCount < 4} onClick={drawGroups}>توزيع المجموعات</Button>
                ) : null}
              </>
            ) : (
              <Button size="sm" variant="ghost" disabled={busy} onClick={reset}>إعادة القرعة</Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy || !hasBracket} onClick={exportPng}>تحميل الصورة</Button>
          </div>
        ) : null}
      </Card>

      {hasBracket ? (
        <div className="poster-wrap mt" ref={wrapRef}>
          <div className="poster-scale" style={{ transform: `scale(${scale})`, width: POSTER_W, height: 1620 * scale }}>
            <div ref={posterRef}>
              <BracketPoster
                title={`قرعة ${t.name}`}
                subtitle={`${stageLabel} · ${teamCount} فريق`}
                matches={rows}
                crestUrl={t.logo_url}
                champion={champion}
              />
            </div>
          </div>
        </div>
      ) : (
        <Card>
          <Empty
            icon="🎲"
            title="القرعة لسه متسحبتش"
            sub={canManage ? 'ضيف الفرق من صفحة البطولة وبعدين اضغط «إجراء القرعة»' : 'المنظم هيسحب القرعة قريب'}
          />
        </Card>
      )}

      <div className="mt"><Link to={`/tournaments/${t.id}`} className="small muted">← البطولة</Link></div>
    </div>
  );
}
