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
const PAD_X = 24;
const TOP = 190;
const BOTTOM = 120;
const BOX_H = 88;
const COL_W = [146, 124, 104];
const GAP = 10;

interface Placed {
  m: BracketMatch;
  x: number;
  y: number;
  w: number;
  side: 'left' | 'right';
  round: number;
}

const FINAL_Y = 1000;

/**
 * Lay a 2^n bracket out on both sides of a central trophy.
 * Round 0 sits at evenly spaced slots, every later round is centred on the
 * midpoint of the two ties that feed it, and a single final sits centred
 * below the trophy.
 */
function layout(matches: BracketMatch[]) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const placed: Placed[] = [];
  if (!rounds.length) return { placed, rounds };

  const bySlot = (list: BracketMatch[]) =>
    [...list].sort((a, b) => (a.bracket_slot ?? 0) - (b.bracket_slot ?? 0));

  const first = bySlot(matches.filter((m) => m.round === rounds[0]));
  const perSide = Math.max(1, Math.floor(first.length / 2));
  const usable = H - TOP - BOTTOM;
  const step = usable / perSide;

  const lastRound = rounds[rounds.length - 1];
  const lastList = bySlot(matches.filter((m) => m.round === lastRound));
  const soloFinal = rounds.length > 1 && lastList.length === 1;
  const sideRounds = soloFinal ? rounds.slice(0, -1) : rounds;

  const sides: Array<{ side: 'left' | 'right'; list: BracketMatch[] }> = [
    { side: 'left', list: first.slice(0, perSide) },
    { side: 'right', list: first.slice(perSide) },
  ];

  sides.forEach(({ side, list: firstList }) => {
    let prevYs: number[] = [];
    sideRounds.forEach((r, roundIdx) => {
      const w = COL_W[Math.min(roundIdx, COL_W.length - 1)];
      const used = COL_W.slice(0, roundIdx).reduce((a, b) => a + b + GAP, 0);
      const x = side === 'left' ? PAD_X + used : W - PAD_X - w - used;

      let list: BracketMatch[];
      if (roundIdx === 0) {
        list = firstList;
      } else {
        const inRound = bySlot(matches.filter((m) => m.round === r));
        const half = Math.ceil(inRound.length / 2);
        list = side === 'left' ? inRound.slice(0, half) : inRound.slice(half);
      }
      if (!list.length) return;

      const ys = list.map((_, i) =>
        roundIdx === 0
          ? TOP + step * (i + 0.5) - BOX_H / 2
          : ((prevYs[2 * i] ?? 0) + (prevYs[2 * i + 1] ?? 0)) / 2,
      );

      list.forEach((m, i) => placed.push({ m, x, y: ys[i], w, side, round: roundIdx }));
      prevYs = ys;
    });
  });

  if (soloFinal) {
    const w = COL_W[Math.min(rounds.length - 1, COL_W.length - 1)];
    placed.push({ m: lastList[0], x: (W - w) / 2, y: FINAL_Y, w, side: 'left', round: rounds.length - 1 });
  }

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

  // elbow connectors: each feeder joins the nearest edge of the next tie
  const connectors = useMemo(() => {
    const paths: string[] = [];
    placed.forEach((p) => {
      if (p.round === 0) return;
      const slot = p.m.bracket_slot ?? 1;
      const feeders = [
        byKey.get(`${p.round - 1}:${slot * 2 - 1}`),
        byKey.get(`${p.round - 1}:${slot * 2}`),
      ].filter(Boolean) as Placed[];
      if (feeders.length < 2) return;
      const ty = p.y + BOX_H / 2;
      feeders.forEach((f) => {
        const fromLeft = f.x + f.w / 2 < p.x + p.w / 2;
        const ax = fromLeft ? f.x + f.w : f.x;
        const ay = f.y + BOX_H / 2;
        const tx = fromLeft ? p.x : p.x + p.w;
        const midX = (ax + tx) / 2;
        paths.push(`M ${ax} ${ay} H ${midX} V ${ty} H ${tx}`);
      });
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
        <svg viewBox="0 0 120 150" width="128" height="160">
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
