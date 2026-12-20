import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { Button, Card, useToast } from '../components/ui';
import { getNotifyPrefs, notificationsSupported, sendTestNotification, setNotifyPrefs } from '../lib/notify';

export default function Profile() {
  const { profile, signOut } = useAuth();
  const { push } = useToast();
  const [prefs, setPrefs] = useState(getNotifyPrefs());
  const [theme, setTheme] = useState(() => localStorage.getItem('rf-theme') ?? 'dark');

  const toggle = (key: 'kickoff' | 'result' | 'schedule' | 'results') => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setNotifyPrefs(next);
    push('تم الحفظ');
  };

  const switchTheme = (value: 'dark' | 'light') => {
    setTheme(value);
    localStorage.setItem('rf-theme', value);
    document.documentElement.dataset.theme = value;
  };

  return (
    <div>
      <div className="hero">
        <h1>حسابي</h1>
        <p>{profile?.full_name || 'مستخدم'} · {profile?.phone ?? ''}</p>
      </div>

      <Card>
        <div className="card-head"><h2>الإشعارات</h2></div>
        {!notificationsSupported() ? (
          <p className="muted" style={{ fontSize: 13 }}>الإشعارات بتشتغل جوه تطبيق الأندرويد بس.</p>
        ) : (
          <>
            <div className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span>تنبيه قبل المباراة بنص ساعة</span>
              <button className={`chip ${prefs.kickoff ? 'on' : ''}`} onClick={() => toggle('kickoff')}>{prefs.kickoff ? 'مفعّل' : 'مقفول'}</button>
            </div>
            <div className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span>تنبيه بداية المباراة</span>
              <button className={`chip ${prefs.result ? 'on' : ''}`} onClick={() => toggle('result')}>{prefs.result ? 'مفعّل' : 'مقفول'}</button>
            </div>
            <div className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span>تنبيه تغيير موعد المباراة</span>
              <button className={`chip ${prefs.schedule ? 'on' : ''}`} onClick={() => toggle('schedule')}>{prefs.schedule ? 'مفعّل' : 'مقفول'}</button>
            </div>
            <div className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span>تنبيه نتيجة مباريات فرقي</span>
              <button className={`chip ${prefs.results ? 'on' : ''}`} onClick={() => toggle('results')}>{prefs.results ? 'مفعّل' : 'مقفول'}</button>
            </div>
            <p className="muted" style={{ fontSize: 12 }}>تنبيهات الأهداف والكروت والتشكيل مش متاحة من المصدر المجاني، وأخبار الفريق كمان مفيش ليها مصدر.</p>
            <Button variant="ghost" size="sm" className="mt" onClick={async () => {
              const ok = await sendTestNotification();
              push(ok ? 'هيوصل إشعار بعد ٨ ثواني' : 'مقدرتش أجدول الإشعار', ok ? 'ok' : 'error');
            }}>جرّب الإشعار</Button>
          </>
        )}
      </Card>

      <Card>
        <div className="card-head"><h2>المظهر</h2></div>
        <div className="row" style={{ gap: 8 }}>
          <button className={`chip ${theme === 'dark' ? 'on' : ''}`} onClick={() => switchTheme('dark')}>داكن</button>
          <button className={`chip ${theme === 'light' ? 'on' : ''}`} onClick={() => switchTheme('light')}>فاتح</button>
        </div>
      </Card>

      <Card>
        <div className="row between">
          <Link to="/competitions" className="btn ghost sm">دوري النيل</Link>
          <Button variant="danger" size="sm" onClick={async () => { await signOut(); }}>خروج</Button>
        </div>
      </Card>
    </div>
  );
}
