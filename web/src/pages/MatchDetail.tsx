import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Spinner, TeamLogo, useToast } from '../components/ui';
import { fmtDate, fmtTime, toLocalInput } from '../lib/format';
import {
  EVENT_LABELS, MATCH_STATUS_LABELS, STAGE_LABELS,
  type EventType, type MatchEvent, type MatchRow, type Player, type Profile, type Tournament,
} from '../lib/types';

const SCORING: EventType[] = ['goal', 'penalty_goal', 'own_goal'];

export default function MatchDetail() {
  const { id } = useParams<{ id: string }>();
  const { profile, isAdmin } = useAuth();
  const { push } = useToast();
  const [m, setM] = useState<MatchRow | null>(null);
  const [t, setT] = useState<Tournament | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [referees, setReferees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ kickoff_at: '', venue: '', referee_id: '', ht_home: '', ht_away: '', pen_home: '', pen_away: '' });
  const [ev, setEv] = useState<{ type: EventType; team: 'home' | 'away'; player_id: string; assist_player_id: string; minute: string }>({
    type: 'goal', team: 'home', player_id: '', assist_player_id: '', minute: '',
  });

  const load = useCallback(async () => {
    if (!id) return;
    const { data: match } = await supabase.from('v_matches').select('*').eq('id', id).maybeSingle();
    const row = (match as MatchRow) ?? null;
    setM(row);
    if (row) {
      const [tour, evs, pls, refs] = await Promise.all([
        supabase.from('tournaments').select('*').eq('id', row.tournament_id).maybeSingle(),
        supabase.from('match_events').select('*').eq('match_id', id).order('minute', { nullsFirst: true }).order('created_at'),
        supabase.from('players').select('*').in('team_id', [row.home_team_id ?? '', row.away_team_id ?? '']).order('jersey_number'),
        supabase.from('v_profiles_public').select('id,full_name,role,avatar_url,city').eq('role', 'referee'),
      ]);
      setT((tour.data as Tournament) ?? null);
      setEvents((evs.data as MatchEvent[]) ?? []);
      setPlayers((pls.data as Player[]) ?? []);
      setReferees((refs.data as unknown as Profile[]) ?? []);
      setEditForm({
        kickoff_at: toLocalInput(row.kickoff_at),
        venue: row.venue ?? '',
        referee_id: row.referee_id ?? '',
        ht_home: row.ht_home_score?.toString() ?? '',
        ht_away: row.ht_away_score?.toString() ?? '',
        pen_home: row.penalty_home?.toString() ?? '',
        pen_away: row.penalty_away?.toString() ?? '',
      });
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const playerName = useMemo(() => {
    const map = new Map(players.map((p) => [p.id, p]));
    return (pid?: string | null) => (pid ? map.get(pid)?.full_name ?? '—' : '—');
  }, [players]);

  if (loading) return <Spinner />;
  if (!m) return <Empty title="المباراة مش موجودة" />;

  const canRecord = !!profile && (isAdmin || t?.organizer_id === profile.id || m.referee_id === profile.id);
  const isKnockout = m.stage !== 'group';
  const locked = m.status === 'approved' && !canRecord;

  const addEvent = async () => {
    if (!canRecord) { push('مش مسموح لك تسجل أحداث في المباراة دي', 'error'); return; }
    const teamId = ev.team === 'home' ? m.home_team_id : m.away_team_id;
    if (!teamId) { push('الفريق لسه متحددش', 'error'); return; }
    setBusy(true);
    const { error } = await supabase.from('match_events').insert({
      match_id: m.id,
      team_id: teamId,
      type: ev.type,
      minute: ev.minute ? Number(ev.minute) : null,
      player_id: ev.player_id || null,
      assist_player_id: ev.assist_player_id || null,
    });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    setEv({ ...ev, player_id: '', assist_player_id: '', minute: '' });
    load();
  };

  const voidEvent = async (eventId: string) => {
    const { error } = await supabase.from('match_events').update({ is_void: true }).eq('id', eventId);
    if (error) { push(error.message, 'error'); return; }
    load();
  };

  const approve = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('fn_approve_match', { p_match: m.id });
    if (!error) {
      const { data, error: e2 } = await supabase.rpc('fn_advance_winner', { p_match: m.id });
      if (e2) push(e2.message, 'error');
      else if (data) push('تم اعتماد النتيجة وتأهل الفريق');
      else push('تم اعتماد النتيجة');
    } else {
      push(error.message, 'error');
    }
    setBusy(false);
    load();
  };

  const setStatus = async (status: MatchRow['status']) => {
    const { error } = await supabase.from('matches').update({ status }).eq('id', m.id);
    if (error) { push(error.message, 'error'); return; }
    push('تم تحديث حالة المباراة');
    load();
  };

  const saveMatch = async () => {
    const { error } = await supabase.from('matches').update({
      kickoff_at: editForm.kickoff_at ? new Date(editForm.kickoff_at).toISOString() : null,
      venue: editForm.venue.trim() || null,
      referee_id: editForm.referee_id || null,
      ht_home_score: editForm.ht_home ? Number(editForm.ht_home) : null,
      ht_away_score: editForm.ht_away ? Number(editForm.ht_away) : null,
      penalty_home: editForm.pen_home ? Number(editForm.pen_home) : null,
      penalty_away: editForm.pen_away ? Number(editForm.pen_away) : null,
    }).eq('id', m.id);
    if (error) { push(error.message, 'error'); return; }
    push('تم حفظ بيانات المباراة');
    setEditOpen(false);
    load();
  };

  const teamPlayers = (side: 'home' | 'away') => players.filter((p) => p.team_id === (side === 'home' ? m.home_team_id : m.away_team_id));

  return (
    <div>
      <Card>
        <div className="row between">
          <div>
            <small className="muted">{m.tournament_name} · {m.group_name ?? STAGE_LABELS[m.stage]}{m.round ? ` · جولة ${m.round}` : ''}</small>
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <Badge kind={m.status === 'approved' ? 'ok' : m.status === 'live' ? 'live' : m.status === 'finished' ? 'warn' : 'primary'}>{MATCH_STATUS_LABELS[m.status]}</Badge>
              {isKnockout ? <Badge>خروج مغلوب</Badge> : null}
            </div>
          </div>
          {canRecord ? <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>تعديل المباراة</Button> : null}
        </div>

        <div className="row between" style={{ margin: '18px 0 6px' }}>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <TeamLogo name={m.home_team_name} url={m.home_team_logo} size="lg" />
            <div style={{ fontWeight: 900, marginTop: 6 }}>{m.home_team_name ?? 'يُحدد لاحقاً'}</div>
          </div>
          <div style={{ textAlign: 'center', minWidth: 120 }}>
            <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 2 }}>{m.home_score} - {m.away_score}</div>
            {m.penalty_home != null && m.penalty_away != null ? <small className="muted">ركلات ترجيح {m.penalty_home} - {m.penalty_away}</small> : null}
            <div className="small muted">{fmtDate(m.kickoff_at)} · {fmtTime(m.kickoff_at)}</div>
            {m.ht_home_score != null ? <div className="small muted">الشوط الأول {m.ht_home_score} - {m.ht_away_score}</div> : null}
          </div>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <TeamLogo name={m.away_team_name} url={m.away_team_logo} size="lg" />
            <div style={{ fontWeight: 900, marginTop: 6 }}>{m.away_team_name ?? 'يُحدد لاحقاً'}</div>
          </div>
        </div>

        <div className="row wrap" style={{ justifyContent: 'center' }}>
          {m.venue ? <Badge>📍 {m.venue}</Badge> : null}
          {m.referee_name ? <Badge>🧑‍⚖️ {m.referee_name}</Badge> : null}
        </div>

        {canRecord ? (
          <div className="row wrap mt" style={{ justifyContent: 'center' }}>
            {m.status !== 'live' && m.status !== 'approved' ? <Button size="sm" variant="soft" onClick={() => setStatus('live')}>بداية المباراة</Button> : null}
            {m.status === 'live' ? <Button size="sm" variant="soft" onClick={() => setStatus('finished')}>نهاية المباراة</Button> : null}
            {m.status !== 'approved' ? <Button size="sm" disabled={busy} onClick={approve}>اعتماد النتيجة</Button> : null}
            {m.status === 'approved' ? <Badge kind="ok">النتيجة معتمدة</Badge> : null}
          </div>
        ) : null}
      </Card>

      <Card>
        <div className="card-head"><h2>أحداث المباراة</h2><Badge>{events.filter((e) => !e.is_void).length} حدث</Badge></div>
        {events.length ? (
          <div>
            {events.map((e) => (
              <div key={e.id} className="event-row" style={{ opacity: e.is_void ? 0.45 : 1 }}>
                <span className="minute">{e.minute ? `${e.minute}'` : '—'}</span>
                <span style={{ flex: 1 }}>
                  <span style={{ fontWeight: 700 }}>{EVENT_LABELS[e.type]}</span>
                  {e.player_id ? <span className="muted"> — {playerName(e.player_id)}</span> : null}
                  {e.assist_player_id ? <small className="muted"> (صناعة: {playerName(e.assist_player_id)})</small> : null}
                  <small className="muted"> · {e.team_id === m.home_team_id ? m.home_team_name : m.away_team_name}</small>
                </span>
                {e.is_void ? <Badge>ملغي</Badge> : canRecord ? <Button variant="ghost" size="sm" onClick={() => voidEvent(e.id)}>إلغاء</Button> : null}
              </div>
            ))}
          </div>
        ) : <Empty icon="📋" title="مفيش أحداث مسجلة" sub={canRecord ? 'سجّل أول هدف من تحت' : 'الحكم أو المنظم هيسجل الأحداث'} />}
      </Card>

      {canRecord && !locked ? (
        <Card>
          <h2>تسجيل حدث</h2>
          <div className="field-row">
            <Field label="نوع الحدث">
              <Select value={ev.type} onChange={(e) => setEv({ ...ev, type: e.target.value as EventType })}>
                {(['goal', 'penalty_goal', 'own_goal', 'penalty_miss', 'yellow_card', 'red_card', 'substitution'] as EventType[]).map((x) => (
                  <option key={x} value={x}>{EVENT_LABELS[x]}</option>
                ))}
              </Select>
            </Field>
            <Field label="الفريق">
              <Select value={ev.team} onChange={(e) => setEv({ ...ev, team: e.target.value as 'home' | 'away', player_id: '', assist_player_id: '' })}>
                <option value="home">{m.home_team_name}</option>
                <option value="away">{m.away_team_name}</option>
              </Select>
            </Field>
          </div>
          <div className="field-row">
            <Field label="اللاعب">
              <Select value={ev.player_id} onChange={(e) => setEv({ ...ev, player_id: e.target.value })}>
                <option value="">— بدون لاعب —</option>
                {teamPlayers(ev.team).map((p) => (
                  <option key={p.id} value={p.id}>{p.jersey_number ? `${p.jersey_number} - ` : ''}{p.full_name}</option>
                ))}
              </Select>
            </Field>
            <Field label="الدقيقة">
              <Input type="number" min={0} max={130} value={ev.minute} onChange={(e) => setEv({ ...ev, minute: e.target.value })} placeholder="45" />
            </Field>
          </div>
          {SCORING.includes(ev.type) ? (
            <Field label="صاحب التمريرة الحاسمة (اختياري)">
              <Select value={ev.assist_player_id} onChange={(e) => setEv({ ...ev, assist_player_id: e.target.value })}>
                <option value="">—</option>
                {teamPlayers(ev.team).filter((p) => p.id !== ev.player_id).map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Button className="block" disabled={busy} onClick={addEvent}>إضافة الحدث</Button>
          <small className="muted">النتيجة بتتحدث لوحدها من الأحداث — مفيش إدخال يدوي للنتيجة.</small>
        </Card>
      ) : null}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="تعديل المباراة">
        <Field label="موعد المباراة"><Input type="datetime-local" value={editForm.kickoff_at} onChange={(e) => setEditForm({ ...editForm, kickoff_at: e.target.value })} /></Field>
        <Field label="الملعب"><Input value={editForm.venue} onChange={(e) => setEditForm({ ...editForm, venue: e.target.value })} /></Field>
        <Field label="الحكم">
          <Select value={editForm.referee_id} onChange={(e) => setEditForm({ ...editForm, referee_id: e.target.value })}>
            <option value="">— بدون حكم —</option>
            {referees.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
          </Select>
        </Field>
        <div className="field-row">
          <Field label="نتيجة الشوط الأول (له)"><Input type="number" min={0} value={editForm.ht_home} onChange={(e) => setEditForm({ ...editForm, ht_home: e.target.value })} /></Field>
          <Field label="نتيجة الشوط الأول (عليه)"><Input type="number" min={0} value={editForm.ht_away} onChange={(e) => setEditForm({ ...editForm, ht_away: e.target.value })} /></Field>
        </div>
        {isKnockout ? (
          <div className="field-row">
            <Field label="ترجيح (صاحب الأرض)"><Input type="number" min={0} value={editForm.pen_home} onChange={(e) => setEditForm({ ...editForm, pen_home: e.target.value })} /></Field>
            <Field label="ترجيح (الضيف)"><Input type="number" min={0} value={editForm.pen_away} onChange={(e) => setEditForm({ ...editForm, pen_away: e.target.value })} /></Field>
          </div>
        ) : null}
        <Button className="block" onClick={saveMatch}>حفظ</Button>
      </Modal>

      <div className="mt"><Link to="/matches" className="small muted">← كل المباريات</Link></div>
    </div>
  );
}
