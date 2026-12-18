import { useMemo } from 'react';

export interface BracketMatch {
  match_id: string;
  round: number;
  stage: string;
  bracket_slot: number;
  home_team_id: string | null;
  home_name: string | null;
  home_logo: string | null;
  away_team_id: string | null;
  away_name: string | null;
  away_logo: string | null;
  status: string;
  home_score: number | null;
  away_score: number | null;
  winner_team_id: string | null;
}

const W = 1080;
const H = 1620;
const PAD_X = 28;
const TOP = 190;
const BOTTOM = 120;
const BOX_H = 88;
const COL_W = [150, 128, 106];
const GAP = 14;

interface Placed {
  m: BracketMatch;
  x: number;
  y: number;
  w: number;
  side: 'left' | 'right';
  round: number;
}

/** Lay a 2^n bracket out on both sides of a central trophy. */
function layout(matches: BracketMatch[]) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const placed: Placed[] = [];
  if (!rounds.length) return { placed, rounds };

  const first = matches.filter((m) => m.round === rounds[0]).sort((a, b) => (a.bracket_slot ?? 0) - (b.bracket_slot ?? 0));
  const perSide = Math.max(1, Math.floor(first.length / 2));
  const usable = H - TOP - BOTTOM;
  const step = usable / perSide;

  // left half of round 1
  const left = first.slice(0, perSide);
  const right = first.slice(perSide);

  const centerY = (i: number, _count: number, offset: number) => offset + step * (i + 0.5) - BOX_H / 2;

  const placeRound = (list: BracketMatch[], roundIdx: number, side: 'left' | 'right', offset: number) => {
    const count = list.length;
    const w = COL_W[Math.min(roundIdx, COL_W.length - 1)];
    const fromCenter = roundIdx === 0 ? 0 : roundIdx;
    const x = side === 'left'
      ? PAD_X + COL_W.slice(0, roundIdx).reduce((a, b) => a + b + GAP, 0)
      : W - PAD_X - w - COL_W.slice(0, roundIdx).reduce((a, b) => a + b + GAP, 0);
    list.forEach((m, i) => {
      const y = roundIdx === 0
        ? centerY(i, count, offset)
        : (centerY(i * 2, count * 2, offset) + centerY(i * 2 + 1, count * 2, offset)) / 2;
      placed.push({ m, x, y, w, side, round: roundIdx });
      void fromCenter;
    });
  };

  // group matches by round for each side
  rounds.forEach((r, idx) => {
    const inRound = matches.filter((m) => m.round === r).sort((a, b) => (a.bracket_slot ?? 0) - (b.bracket_slot ?? 0));
    if (idx === 0) {
      placeRound(left, 0, 'left', TOP);
      placeRound(right, 0, 'right', TOP);
    } else {
      const half = Math.ceil(inRound.length / 2);
      placeRound(inRound.slice(0, half), idx, 'left', TOP);
      placeRound(inRound.slice(half), idx, 'right', TOP);
    }
  });

  return { placed, rounds };
}

function TeamRow({ name, logo, winner, placeholder }: { name: string | null; logo: string | null; winner: boolean; placeholder: boolean }) {
  if (!name) {
    return (
      <div className="bp-row bp-empty">
        <span className="bp-avatar bp-avatar-empty">?</span>
        <span className="bp-name">{placeholder ? 'قرعة' : '—'}</span>
      </div>
    );
  }
  const initials = name.trim().slice(0, 2);
  return (
    <div className={`bp-row ${winner ? 'bp-winner' : ''}`}>
      {logo ? <img className="bp-avatar" src={logo} alt="" /> : <span className="bp-avatar">{initials}</span>}
      <span className="bp-name">{name}</span>
    </div>
  );
}

export default function BracketPoster({
  title,
  subtitle,
  matches,
  crestUrl,
  trophyLabel = 'البطل',
  champion,
}: {
  title: string;
  subtitle?: string;
  matches: BracketMatch[];
  crestUrl?: string | null;
  trophyLabel?: string;
  champion?: string | null;
}) {
  const { placed } = useMemo(() => layout(matches), [matches]);

  const byKey = useMemo(() => {
    const map = new Map<string, Placed>();
    placed.forEach((p) => map.set(`${p.round}:${p.m.bracket_slot}`, p));
    return map;
  }, [placed]);

  // connector paths from each match to the next round
  const connectors = useMemo(() => {
    const paths: string[] = [];
    placed.forEach((p) => {
      if (p.round === 0) return;
      const target = p;
      const a = byKey.get(`${p.round - 1}:${(p.m.bracket_slot ?? 1) * 2 - 1}`);
      const b = byKey.get(`${p.round - 1}:${(p.m.bracket_slot ?? 1) * 2}`);
      if (!a || !b) return;
      const ax = target.side === 'left' ? a.x + a.w : a.x;
      const bx = target.side === 'left' ? b.x + b.w : b.x;
      const tx = target.side === 'left' ? target.x : target.x + target.w;
      const midX = target.side === 'left' ? (ax + tx) / 2 : (ax + tx) / 2;
      const ay = a.y + BOX_H / 2;
      const by = b.y + BOX_H / 2;
      const ty = target.y + BOX_H / 2;
      paths.push(`M ${ax} ${ay} H ${midX} V ${by} H ${bx}`);
      paths.push(`M ${midX} ${ty} H ${tx}`);
      paths.push(`M ${midX} ${ay} V ${by}`);
    });
    return paths;
  }, [placed, byKey]);


  return (
    <div
      className="bracket-poster"
      style={{ width: W, height: H }}
      id="bracket-poster"
    >
      <div className="bp-glow bp-glow-a" />
      <div className="bp-glow bp-glow-b" />

      <header className="bp-head">
        {crestUrl ? <img className="bp-crest" src={crestUrl} alt="" /> : <span className="bp-crest bp-crest-fallback">R3</span>}
        <div>
          <div className="bp-title">{title}</div>
          {subtitle ? <div className="bp-sub">{subtitle}</div> : null}
        </div>
      </header>

      <svg className="bp-lines" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {connectors.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="rgba(216,243,107,0.55)" strokeWidth={2} />
        ))}
      </svg>

      {placed.map((p) => (
        <div
          key={p.m.match_id}
          className={`bp-box ${p.side}`}
          style={{ left: p.x, top: p.y, width: p.w, height: BOX_H }}
        >
          <TeamRow
            name={p.m.home_name}
            logo={p.m.home_logo}
            winner={!!p.m.winner_team_id && p.m.winner_team_id === p.m.home_team_id}
            placeholder={p.round > 0}
          />
          <div className="bp-sep" />
          <TeamRow
            name={p.m.away_name}
            logo={p.m.away_logo}
            winner={!!p.m.winner_team_id && p.m.winner_team_id === p.m.away_team_id}
            placeholder={p.round > 0}
          />
          {p.m.status === 'approved' ? <span className="bp-score">{p.m.home_score} - {p.m.away_score}</span> : null}
        </div>
      ))}

      <div className="bp-trophy">
        <svg viewBox="0 0 120 150" width="150" height="188">
          <defs>
            <linearGradient id="cup" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f6f7f2" />
              <stop offset="55%" stopColor="#cfd6c9" />
              <stop offset="100%" stopColor="#8d9a89" />
            </linearGradient>
          </defs>
          <path d="M28 18 h64 v26 a32 32 0 0 1 -64 0 z" fill="url(#cup)" />
          <path d="M28 22 c-16 0 -16 30 4 34" fill="none" stroke="url(#cup)" strokeWidth="7" />
          <path d="M92 22 c16 0 16 30 -4 34" fill="none" stroke="url(#cup)" strokeWidth="7" />
          <rect x="52" y="76" width="16" height="18" fill="#b9c4b4" />
          <rect x="36" y="94" width="48" height="10" rx="3" fill="#a9b6a4" />
          <rect x="30" y="104" width="60" height="14" rx="4" fill="#1d3a2a" stroke="rgba(216,243,107,.5)" />
        </svg>
        <div className="bp-trophy-label">{champion ?? trophyLabel}</div>
      </div>

      <footer className="bp-foot">
        <span className="bp-brand">
          <span className="bp-brand-mark">R3</span>
          <span className="bp-brand-text">Rabe3 Football</span>
        </span>
      </footer>
    </div>
  );
}
