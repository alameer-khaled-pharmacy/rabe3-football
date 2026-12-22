import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { Button, Card, useToast } from '../components/ui';
import {
  getNotifyPrefs, initNotifications, notifStatus, notificationsSupported, openExactAlarmSettings,
  requestNotifPermission, sendTestNotification, setNotifyPrefs, type NotifStatus,
} from '../lib/notify';
import { APP_VERSION, FD_ATTRIBUTION } from '../lib/about';

export default function Profile() {
  const { profile, signOut } = useAuth();
  const { push } = useToast();
  const [prefs, setPrefs] = useState(getNotifyPrefs());
  const [nstat, setNstat] = useState<NotifStatus | null>(null);
  useEffect(() => {
    if (!notificationsSupported()) return;
    void notifStatus().then(setNstat);
  }, []);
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
            <div style={{ marginTop: 10, padding: '10px 0', borderTop: '1px solid var(--border)' }}>
              <div className="row between" style={{ padding: '4px 0' }}>
                <span>إذن الإشعارات</span>
                <small style={{ fontWeight: 800, color: nstat?.display === 'granted' ? 'var(--primary)' : '#c0392b' }}>
                  {nstat?.display === 'granted' ? 'مفعّل' : nstat?.display === 'denied' ? 'مرفوض' : nstat?.display === 'prompt' ? 'لسه ما اتطلبش' : '—'}
                </small>
              </div>
              <div className="row between" style={{ padding: '4px 0' }}>
                <span>تنبيهات في الوقت بالظبط</span>
                <small style={{ fontWeight: 800, color: nstat?.exact === 'granted' ? 'var(--primary)' : '#c0392b' }}>
                  {nstat?.exact === 'granted' ? 'مسموح' : nstat?.exact === 'denied' ? 'مقفول' : '—'}
                </small>
              </div>
              <div className="row between" style={{ padding: '4px 0' }}>
                <span>تنبيهات مجدولة على الموبايل</span>
                <small className="muted">{nstat?.pending ?? 0}</small>
              </div>
              {nstat?.error ? <p className="muted" style={{ fontSize: 11 }}>خطأ: {nstat.error}</p> : null}
              <div className="row wrap mt" style={{ gap: 8 }}>
                {nstat?.display !== 'granted' ? (
                  <Button size="sm" onClick={async () => {
                    const r = await requestNotifPermission();
                    setNstat(await notifStatus());
                    push(r === 'granted' ? 'الإشعارات اتفعّلت' : 'الإشعارات لسه مقفولة من إعدادات الموبايل', r === 'granted' ? 'ok' : 'error');
                  }}>فعّل الإشعارات</Button>
                ) : null}
                {nstat?.exact === 'denied' ? (
                  <Button size="sm" variant="ghost" onClick={async () => { await openExactAlarmSettings(); }}>اسمح بالمنبهات الدقيقة</Button>
                ) : null}
                <Button size="sm" variant="ghost" onClick={async () => {
                  await initNotifications();
                  const ok = await sendTestNotification(15);
                  push(ok ? 'هيوصل إشعار بعد ١٥ ثانية — اقفل الشاشة واستنى' : 'مقدرتش أجدول الإشعار', ok ? 'ok' : 'error');
                }}>جرّب الإشعار</Button>
              </div>
              <p className="muted" style={{ fontSize: 11, marginTop: 6 }}>
                لو الإشعارات مفعّلة ومش بتوصل: من إعدادات الموبايل خلي رابعة «بدون قيود» في استهلاك البطارية، واسمح له بالإشعارات والمنبهات.
              </p>
            </div>
            <p className="muted" style={{ fontSize: 12 }}>تنبيهات الأهداف والكروت والتشكيل مش متاحة من المصدر المجاني، وأخبار الفريق كمان مفيش ليها مصدر.</p>
          </>
        )}
      </Card>

      <Card>
        <div className="card-head"><h2>إيه اللي مش متاح وليه</h2></div>
        <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, lineHeight: 1.9 }} className="muted">
          <li>تفاصيل الماتش: الهدافين والبطاقات والتشكيل والحكم والإحصائيات مش موجودة في المصدر المجاني، فمش بنعرضها بدل ما نألفها.</li>
          <li>الدقيقة اللحظية: مفيش، والنتايج بتوصل متأخرة. بنكتب آخر وقت تحديث في كل شاشة.</li>
          <li>أخبار الفريق: مفيش مصدر إخباري متاح.</li>
          <li>كأس الخليج وكأس العالم للأندية وكرة الصالات والكرة الشاطئية: مش في المصدر خالص.</li>
          <li>دوري روسيا، ودوري الدرجة التانية في مصر وتونس والعراق والأردن: مش في المصدر.</li>
          <li>مجموعات البطولات: المصدر بيرجّع الأدوار بس، من غير تقسيم مجموعات.</li>
        </ul>
      </Card>

      <Card>
        <div className="card-head"><h2>المظهر</h2></div>
        <div className="row" style={{ gap: 8 }}>
          <button className={`chip ${theme === 'dark' ? 'on' : ''}`} onClick={() => switchTheme('dark')}>داكن</button>
          <button className={`chip ${theme === 'light' ? 'on' : ''}`} onClick={() => switchTheme('light')}>فاتح</button>
        </div>
      </Card>

      <Card>
        <div className="card-head"><h2>عن التطبيق</h2></div>
        <div className="row between" style={{ padding: '4px 0' }}>
          <span>رابـع فوتـبول</span>
          <small className="muted">الإصدار {APP_VERSION}</small>
        </div>
        <p dir="ltr" className="muted" style={{ fontSize: 11, margin: '6px 0 0', textAlign: 'left' }}>{FD_ATTRIBUTION}</p>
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
