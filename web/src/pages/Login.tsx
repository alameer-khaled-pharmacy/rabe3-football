import brandLogo from '../assets/logo.svg';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { Button, Card, Field, Input, Select, useToast } from '../components/ui';
import { ROLE_LABELS, type Role } from '../lib/types';

const SIGNUP_OPEN = false;

export default function Login() {
  const { signIn, signUp } = useAuth();
  const nav = useNavigate();
  const { push } = useToast();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [role, setRole] = useState<Role>('organizer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    if (mode === 'in') {
      const r = await signIn(email.trim(), password);
      setBusy(false);
      if (r.error) { setError('بيانات الدخول غير صحيحة. راجع الإيميل والباسورد.'); return; }
      nav('/');
    } else {
      if (password.length < 6) { setBusy(false); setError('الباسورد لازم ٦ حروف على الأقل.'); return; }
      const r = await signUp({ email: email.trim(), password, fullName: fullName.trim(), role, phone: phone.trim() || undefined, city: city.trim() || undefined });
      setBusy(false);
      if (r.error) { setError(r.error); return; }
      if (r.needsConfirm) { push('اتعمل الحساب — محتاج تأكيد الإيميل قبل الدخول'); setMode('in'); return; }
      push('أهلاً بيك في Rabe3 Football');
      nav('/');
    }
  };

  return (
    <div className="center-page">
      <Card className="auth-card">
        <div className="row" style={{ marginBottom: 14 }}>
          <img src={brandLogo} alt="Rabe3 Football" style={{ height: 52, width: 'auto' }} />
          <div>
            <h1 style={{ margin: 0 }}>Rabe3 Football</h1>
            <small>إدارة الفرق والبطولات والمباريات</small>
          </div>
        </div>

        <div className="tabs">
          <button className={mode === 'in' ? 'active' : ''} onClick={() => { setMode('in'); setError(''); }}>دخول</button>
          <button className={mode === 'up' ? 'active' : ''} onClick={() => { setMode('up'); setError(''); }}>حساب جديد</button>
        </div>

        {mode === 'up' && !SIGNUP_OPEN ? (
          <div>
            <p style={{ fontWeight: 800 }}>التسجيل مقفول دلوقتي</p>
            <p className="muted small">
              الحسابات بتتعمل بدعوة من إدارة التطبيق. لو معاك حساب، سجّل دخولك من تبويب «دخول».
            </p>
            <Button className="block" onClick={() => setMode('in')}>رجوع لتسجيل الدخول</Button>
          </div>
        ) : (
        <form onSubmit={submit}>
          {mode === 'up' && (
            <>
              <Field label="الاسم بالكامل">
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="مثال: محمد سمير" />
              </Field>
              <Field label="نوع الحساب">
                <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {(Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== 'admin').map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </Select>
              </Field>
              <div className="field-row">
                <Field label="رقم الموبايل (اختياري)">
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" inputMode="tel" />
                </Field>
                <Field label="المدينة (اختياري)">
                  <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="الإسكندرية" />
                </Field>
              </div>
            </>
          )}
          <Field label="الإيميل">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" placeholder="you@example.com" />
          </Field>
          <Field label="الباسورد">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" placeholder="••••••" />
          </Field>
          {error ? <p style={{ color: 'var(--danger)', fontWeight: 700, fontSize: 13 }}>{error}</p> : null}
          <Button className="block" disabled={busy} type="submit">{busy ? 'لحظة…' : mode === 'in' ? 'دخول' : 'إنشاء الحساب'}</Button>
        </form>
        )}
      </Card>
    </div>
  );
}
