import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/Auth';
import { Badge, Button, Card, Empty, Field, Input, Spinner, useToast } from '../components/ui';
import MatchCard from '../components/MatchCard';
import { ROLE_LABELS, type MatchRow, type Team, type Tournament } from '../lib/types';

export default function Profile() {
  const { profile, session, signOut, refresh, isAdmin } = useAuth();
  const { push } = useToast();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [myTournaments, setMyTournaments] = useState<Tournament[]>([]);
  const [myMatches, setMyMatches] = useState<MatchRow[]>([]);
  const [form, setForm] = useState({ full_name: '', phone: '', city: '' });
  const [busy, setBusy] = useState(false);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    if (!profile) { setLoading(false); return; }
    setForm({ full_name: profile.full_name, phone: profile.phone ?? '', city: profile.city ?? '' });
    (async () => {
      const [teams, tours, matches] = await Promise.all([
        supabase.from('teams').select('*').eq('owner_id', profile.id),
        supabase.from('tournaments').select('*').eq('organizer_id', profile.id).order('created_at', { ascending: false }),
        supabase.from('v_matches').select('*').eq('referee_id', profile.id).order('kickoff_at', { ascending: false }).limit(20),
      ]);
      setMyTeams((teams.data as Team[]) ?? []);
      setMyTournaments((tours.data as Tournament[]) ?? []);
      setMyMatches((matches.data as MatchRow[]) ?? []);
      setLoading(false);
    })();
  }, [profile]);

  if (!profile) {
    return (
      <Card>
        <Empty icon="👤" title="مش مسجل دخول" sub="سجّل دخول عشان تشوف حسابك" />
        <Link to="/login" className="btn block">دخول</Link>
      </Card>
    );
  }

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from('profiles').update({
      full_name: form.full_name.trim(),
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
    }).eq('id', profile.id);
    setBusy(false);
    if (error) { push(error.message, 'error'); return; }
    await refresh();
    push('تم حفظ البيانات');
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <Card>
        <div className="row between">
          <div>
            <h1 style={{ marginBottom: 2 }}>{profile.full_name}</h1>
            <small className="muted">{session?.user.email}</small>
            <div className="row mt"><Badge kind="primary">{ROLE_LABELS[profile.role]}</Badge></div>
          </div>
          <Button variant="ghost" size="sm" onClick={async () => { await signOut(); nav('/'); }}>خروج</Button>
        </div>
      </Card>

      <Card>
        <h2>بياناتي</h2>
        <Field label="الاسم"><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
        <div className="field-row">
          <Field label="الموبايل"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" /></Field>
          <Field label="المدينة"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
        </div>
        <Button disabled={busy} onClick={save}>حفظ</Button>
      </Card>

      <Card>
        <h2>تغيير الباسورد</h2>
        <p className="small muted">اختار باسورد خاص بيك بدل اللي جالك في الأول.</p>
        <div className="field-row">
          <Field label="الباسورد الجديد"><Input type="password" dir="ltr" value={pw1} onChange={(e) => setPw1(e.target.value)} /></Field>
          <Field label="تأكيد الباسورد"><Input type="password" dir="ltr" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        </div>
        <Button
          variant="soft"
          disabled={pwBusy}
          onClick={async () => {
            if (pw1.length < 8) { push('الباسورد لازم ٨ حروف على الأقل', 'error'); return; }
            if (pw1 !== pw2) { push('الباسوردين مش متطابقين', 'error'); return; }
            setPwBusy(true);
            const { error } = await supabase.auth.updateUser({ password: pw1 });
            setPwBusy(false);
            if (error) { push(error.message, 'error'); return; }
            setPw1(''); setPw2('');
            push('تم تغيير الباسورد');
          }}
        >
          {pwBusy ? 'لحظة…' : 'تغيير الباسورد'}
        </Button>
      </Card>

      <Card>
        <div className="card-head"><h2>فرقي</h2><Link to="/teams" className="small muted">كل الفرق</Link></div>
        {myTeams.length ? myTeams.map((t) => (
          <Link key={t.id} to={`/teams/${t.id}`} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <span style={{ fontWeight: 700 }}>{t.name}</span>
            <span className="small muted">{t.city ?? ''}</span>
          </Link>
        )) : <Empty icon="🛡️" title="مفيش فرق باسمك" sub="اعمل فريق من صفحة الفرق" />}
      </Card>

      <Card>
        <div className="card-head"><h2>بطولاتي</h2><Link to="/tournaments" className="small muted">كل البطولات</Link></div>
        {myTournaments.length ? myTournaments.map((t) => (
          <Link key={t.id} to={`/tournaments/${t.id}`} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <span style={{ fontWeight: 700 }}>{t.name}</span>
            <Badge>{t.status === 'live' ? 'جارية' : t.status === 'finished' ? 'منتهية' : 'قادمة'}</Badge>
          </Link>
        )) : <Empty icon="🏆" title="مفيش بطولات باسمك" />}
      </Card>

      {myMatches.length ? (
        <Card>
          <div className="card-head"><h2>مبارياتي كحكم</h2></div>
          {myMatches.map((m) => <MatchCard key={m.id} m={m} />)}
        </Card>
      ) : null}

      {isAdmin ? <Link to="/admin" className="btn ghost block">لوحة إدارة التطبيق</Link> : null}
    </div>
  );
}
