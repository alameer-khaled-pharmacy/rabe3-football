import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Button, Card, Empty, Field, Input, Modal, Select, Spinner, TeamLogo, useToast } from '../components/ui';
import { FORMAT_LABELS, type Team, type TeamFormat } from '../lib/types';

export default function Teams() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', city: '', format: 'eleven' as TeamFormat, coach_name: '', manager_name: '', contact_phone: '', founded_on: '', logo_url: '' });

  const load = async () => {
    const { data } = await supabase.from('teams').select('*').order('created_at', { ascending: false });
    setTeams((data as Team[]) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!profile) { push('سجّل دخول الأول', 'error'); return; }
    if (!form.name.trim()) { push('اكتب اسم الفريق', 'error'); return; }
    setBusy(true);
    const { error } = await supabase.from('teams').insert({
      name: form.name.trim(),
      city: form.city.trim() || null,
      format: form.format,
      coach_name: form.coach_name.trim() || null,
      manager_name: form.manager_name.trim() || null,
      contact_phone: form.contact_phone.trim() || null,
      founded_on: form.founded_on || null,
      logo_url: form.logo_url.trim() || null,
      owner_id: profile.id,
    });
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    push('تم إنشاء الفريق');
    setOpen(false);
    setForm({ name: '', city: '', format: 'eleven', coach_name: '', manager_name: '', contact_phone: '', founded_on: '', logo_url: '' });
    load();
  };

  const filtered = teams.filter((t) => !q || t.name.includes(q) || (t.city ?? '').includes(q));

  return (
    <div>
      <div className="row between mb">
        <h1>الفرق</h1>
        <Button onClick={() => setOpen(true)}>+ فريق جديد</Button>
      </div>
      <Card>
        <Input placeholder="ابحث باسم الفريق أو المدينة" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>
      {loading ? <Spinner /> : filtered.length ? (
        <div className="grid cols-2 mt">
          {filtered.map((t) => (
            <Link key={t.id} to={`/teams/${t.id}`} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <TeamLogo name={t.name} url={t.logo_url} size="lg" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 900, fontSize: 16 }}>{t.name}</div>
                <small className="muted">{t.city ?? 'بدون مدينة'} · {FORMAT_LABELS[t.format]}</small>
                {t.coach_name ? <div className="small muted">المدرب: {t.coach_name}</div> : null}
              </div>
            </Link>
          ))}
        </div>
      ) : <Empty icon="🛡️" title="مفيش فرق لسه" sub="اضغط «فريق جديد» وابدأ" />}

      <Modal open={open} onClose={() => setOpen(false)} title="فريق جديد">
        <Field label="اسم الفريق *"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: نادي الاتحاد" /></Field>
        <div className="field-row">
          <Field label="المدينة"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label="نوع الفريق">
            <Select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value as TeamFormat })}>
              {(Object.keys(FORMAT_LABELS) as TeamFormat[]).map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
            </Select>
          </Field>
        </div>
        <div className="field-row">
          <Field label="المدرب"><Input value={form.coach_name} onChange={(e) => setForm({ ...form, coach_name: e.target.value })} /></Field>
          <Field label="مدير الفريق"><Input value={form.manager_name} onChange={(e) => setForm({ ...form, manager_name: e.target.value })} /></Field>
        </div>
        <div className="field-row">
          <Field label="رقم التواصل"><Input value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} inputMode="tel" /></Field>
          <Field label="تاريخ التأسيس"><Input type="date" value={form.founded_on} onChange={(e) => setForm({ ...form, founded_on: e.target.value })} /></Field>
        </div>
        <Field label="لينك الشعار (اختياري)" hint="حط رابط صورة الشعار"><Input value={form.logo_url} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} dir="ltr" /></Field>
        <Button className="block" disabled={busy} onClick={create}>{busy ? 'جاري الحفظ…' : 'إنشاء الفريق'}</Button>
      </Modal>
    </div>
  );
}
