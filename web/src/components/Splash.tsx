import { useEffect, useState } from 'react';
import { CREST_WALL } from '../assets/crestWall';
import sound from '../assets/splash.mp3';
import logo from '../assets/logo.svg';

const SHOWN_KEY = 'rf-splash-shown';
const DURATION = 6000;
const FADE = 500;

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
    audio.volume = 0.45;
    void audio.play().catch(() => undefined);
    const fade = window.setTimeout(() => setLeaving(true), DURATION - FADE);
    const done = window.setTimeout(() => setVisible(false), DURATION);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
      audio.pause();
    };
  }, [visible]);

  if (!visible) return null;

  const skip = () => {
    setLeaving(true);
    window.setTimeout(() => setVisible(false), 180);
  };

  // three passes over the same URLs: the browser fetches each crest once
  const tiles = [...CREST_WALL, ...CREST_WALL, ...CREST_WALL];

  return (
    <div className={`splash ${leaving ? 'splash-out' : ''}`} onClick={skip} role="presentation">
      <div className="splash-wall" aria-hidden="true">
        {tiles.map((u, i) => (
          <span className="splash-tile" key={`${u}-${i}`}>
            <img src={u} alt="" loading="eager" decoding="async" />
          </span>
        ))}
      </div>
      <div className="splash-veil" aria-hidden="true" />
      <div className="splash-logo">
        <span className="splash-glow" aria-hidden="true" />
        <img className="splash-logo-img" src={logo} alt="Rabe3 Football" />
        <span className="splash-tag">كل الكورة في مكان واحد</span>
      </div>
    </div>
  );
}
