import { useEffect, useState } from 'react';
import bg from '../assets/splash-bg.svg';
import sound from '../assets/splash.mp3';

const SHOWN_KEY = 'rf-splash-shown';

export default function Splash() {
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem(SHOWN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SHOWN_KEY, '1');
    } catch {
      /* ignore */
    }
    const audio = new Audio(sound);
    audio.volume = 0.5;
    void audio.play().catch(() => undefined);
    const fade = window.setTimeout(() => setLeaving(true), 2600);
    const done = window.setTimeout(() => setVisible(false), 3100);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
      audio.pause();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className={`splash ${leaving ? 'splash-out' : ''}`} aria-hidden="true">
      <img className="splash-bg" src={bg} alt="" />
      <div className="splash-veil" />
      <div className="splash-logo">
        <span className="splash-mark">R3</span>
        <span className="splash-word">Rabe3 Football</span>
      </div>
    </div>
  );
}
