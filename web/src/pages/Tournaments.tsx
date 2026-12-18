import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Empty, Field, Input, Modal, Select, Spinner, Textarea, useToast } from '../components/ui';
import { fmtDateShort } from '../lib/format';
import { FORMAT_LABELS, STATUS_LABELS, SYSTEM_LABELS, type TeamFormat, type Tournament, type TournamentStatus, type TournamentSystem } from '../lib/types';

const initial = {
  name: '', city: '', venue: '', starts_on: '', ends_on: '', format: 'eleven' as TeamFormat,
  system: 'single_rr' as TournamentSystem, status: 'upcoming' as TournamentStatus, max_teams: '', entry_fee: '',
  rules: '', groups_count: '2', advance_per_group: '2', points_win: '3', points_draw: '1', points_loss: '0',
  logo_url: '',
};

export default function Tournaments() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [items, setItems] = useState<Tournament[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(initial);
  const [filter, setFilter] = useState<'all' | TournamentStatus>('all');

  const load = async () => {
    const { data } = await supabase.from('tournaments').select('*').order('created_at', { ascending: false });
    const list = (data as Tournament[]) ?? [];
    setItems(list);
    if (list.length) {
      const { data: tt } = await supabase.from('tournament_teams').select('tournament_id');
      const c: Record<string, number> = {};
      (tt ?? []).forEach((r: { tournament_id: string }) => { c[r.tournament_id] = (c[r.tournament_id] ?? 0) + 1; });
      setCounts(c);
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!profile) { push('سجّل دخول الأول', 'error'); return; }
    if (!form.name.trim()) { push('اكتب اسم البطولة', 'error'); return; }
    setBusy(true);
    const needsGroups = form.system === 'groups' || form.system === 'groups_knockout';
    const { error } = await supabase.from('tournaments').insert({
      name: form.name.trim(),
      city: form.city.trim() || null,
      venue: form.venue.trim() || null,
      starts_on: form.starts_on || null,
      ends_on: form.ends_on || null,
      format: form.format,
      system: form.system,
      status: form.status,
      max_teams: form.max_teams ? Number(form.max_teams) : null,
      entry_fee: form.entry_fee ? Number(form.entry_fee) : 0,
      rules: form.rules.trim() || null,
      logo_url: form.logo_url.trim() || null,
      groups_count: needsGroups ? Number(form.groups_count) : null,
      advance_per_group: needsGroups ? Number(form.advance_per_group) : null,
      points_win: Number(form.points_win),
      points_draw: Number(form.points_draw),
      points_loss: Number(form.points_loss),
      organizer_id: profile.id,
    });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push('تم إنشاء البطولة — ضيف الفرق بعدين ولّد الجدول');
    setOpen(false);
    setForm(initial);
    load();
  };

  const visible = items.filter((t) => filter === 'all' || t.status === filter);

  return (
    <div>
      <div className="row between mb">
        <h1>البطولات</h1>
        <Button onClick={() => setOpen(true)}>+ بطولة جديدة</Button>
      </div>

      <div className="tabs">
        {(['all', 'live', 'upcoming', 'draft', 'finished'] as const).map((f) => (
          <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'الكل' : STATUS_LABELS[f]}
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : visible.length ? (
        <div className="grid cols-2">
          {visible.map((t) => (
            <Link key={t.id} to={`/tournaments/${t.id}`} className="card">
              <div className="row between">
                <div style={{ fontWeight: 900, fontSize: 16 }}>{t.name}</div>
                <Badge kind={t.status === 'live' ? 'live' : t.status === 'finished' ? 'ok' : 'primary'}>{STATUS_LABELS[t.status]}</Badge>
              </div>
              <small className="muted">{SYSTEM_LABELS[t.system]} · {FORMAT_LABELS[t.format]}</small>
              <div className="row wrap mt">
                <Badge>{counts[t.id] ?? 0} فريق</Badge>
                {t.city ? <Badge>{t.city}</Badge> : null}
                {t.starts_on ? <Badge>تبدأ {fmtDateShort(t.starts_on)}</Badge> : null}
              </div>
            </Link>
          ))}
        </div>
      ) : <Empty icon="🏆" title="مفيش بطولات" sub="اعمل أول بطولة واختار نظامها" />}

      <Modal open={open} onClose={() => setOpen(false)} title="بطولة جديدة">
        <Field label="اسم البطولة *"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: دوري رمضان" /></Field>
        <div className="field-row">
          <Field label="المدينة"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label="الملعب / المكان"><Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} /></Field>
        </div>
        <div className="field-row">
          <Field label="تاريخ البداية"><Input type="date" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} /></Field>
          <Field label="تاريخ النهاية"><Input type="date" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} /></Field>
        </div>
        <div className="field-row">
          <Field label="نظام البطولة">
            <Select value={form.system} onChange={(e) => setForm({ ...form, system: e.target.value as TournamentSystem })}>
              {(Object.keys(SYSTEM_LABELS) as TournamentSystem[]).map((s) => <option key={s} value={s}>{SYSTEM_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="نوع الكرة">
            <Select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value as TeamFormat })}>
              {(Object.keys(FORMAT_LABELS) as TeamFormat[]).map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
            </Select>
          </Field>
        </div>
        {(form.system === 'groups' || form.system === 'groups_knockout') && (
          <div className="field-row">
            <Field label="عدد المجموعات"><Input type="number" min={2} max={16} value={form.groups_count} onChange={(e) => setForm({ ...form, groups_count: e.target.value })} /></Field>
            <Field label="المتأهل من كل مجموعة"><Input type="number" min={1} max={4} value={form.advance_per_group} onChange={(e) => setForm({ ...form, advance_per_group: e.target.value })} /></Field>
          </div>
        )}
        <div className="field-row">
          <Field label="أقصى عدد فرق"><Input type="number" min={2} value={form.max_teams} onChange={(e) => setForm({ ...form, max_teams: e.target.value })} placeholder="اختياري" /></Field>
          <Field label="حالة البطولة">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TournamentStatus })}>
              {(Object.keys(STATUS_LABELS) as TournamentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
        </div>
        <div className="field-row">
          <Field label="نقاط الفوز"><Input type="number" value={form.points_win} onChange={(e) => setForm({ ...form, points_win: e.target.value })} /></Field>
          <Field label="نقاط التعادل"><Input type="number" value={form.points_draw} onChange={(e) => setForm({ ...form, points_draw: e.target.value })} /></Field>
        </div>
        <Field label="شروط المشاركة / ملاحظات"><Textarea rows={3} value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} /></Field>
        <Button className="block" disabled={busy} onClick={create}>{busy ? 'جاري الحفظ…' : 'إنشاء البطولة'}</Button>
      </Modal>
    </div>
  );
}
