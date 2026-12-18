import { useEffect, useState } from 'react';
import { Button } from './ui';
import { canInstallApk, checkForUpdate, downloadAndInstall, openInstallSettings, updaterSupported } from '../lib/updater';

export default function UpdateBanner() {
  const [info, setInfo] = useState<{ url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!updaterSupported()) return;
    let alive = true;
    (async () => {
      const res = await checkForUpdate();
      if (alive && res?.updateAvailable && res.downloadUrl) setInfo({ url: res.downloadUrl });
    })();
    return () => { alive = false; };
  }, []);

  if (!info) return null;

  const start = async () => {
    setBusy(true);
    setNote('');
    const allowed = await canInstallApk();
    if (!allowed) {
      await openInstallSettings();
      setNote('اسمح للتطبيق إنه يثبّت تحديثات، وبعدها ارجع واضغط «حدّث» تاني.');
      setBusy(false);
      return;
    }
    try {
      await downloadAndInstall(info.url);
      setNote('التنزيل بدأ، ولما يخلص هيسألك أندرويد تأكيد التثبيت.');
    } catch {
      setNote('التنزيل مافيش نجح، جرّب تاني بعد شوية.');
    }
    setBusy(false);
  };

  return (
    <div className="update-bar">
      <div className="row between" style={{ gap: 10 }}>
        <span style={{ fontWeight: 800, fontSize: 13 }}>فيه نسخة جديدة من التطبيق</span>
        <Button size="sm" disabled={busy} onClick={start}>{busy ? '...' : 'حدّث'}</Button>
      </div>
      {note ? <div className="small" style={{ marginTop: 6, opacity: .85 }}>{note}</div> : null}
    </div>
  );
}
