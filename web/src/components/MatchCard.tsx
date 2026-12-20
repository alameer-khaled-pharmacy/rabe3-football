import { Link } from 'react-router-dom';
import { TeamLogo } from './ui';
import { fmtDateShort, fmtTime } from '../lib/format';
import type { MatchRow } from '../lib/types';

const STATUS: Record<string, { label: string; kind: '' | 'live' | 'ok' | 'warn' | 'primary' }> = {
  scheduled: { label: 'لم تبدأ', kind: '' },
  live: { label: 'جارية', kind: 'live' },
  finished: { label: 'بانتظار الاعتماد', kind: 'warn' },
  approved: { label: 'معتمدة', kind: 'ok' },
  postponed: { label: 'مؤجلة', kind: 'warn' },
  cancelled: { label: 'ملغاة', kind: '' },
};

export default function MatchCard({ m, showTournament = true }: { m: MatchRow; showTournament?: boolean }) {
  const st = STATUS[m.status] ?? STATUS.scheduled;
  const played = m.status === 'approved' || m.status === 'finished' || m.status === 'live';
  return (
    <Link to={`/matches/${m.id}`} className="match-row" style={{ color: 'inherit' }}>
      <div className="team home">
        <span style={{ textAlign: 'right' }}>{m.home_team_name ?? 'يُحدد لاحقاً'}</span>
        <TeamLogo name={m.home_team_name} url={m.home_team_logo} />
      </div>
      <div style={{ textAlign: 'center' }}>
        {played ? (
          <div className="score-pill">{m.home_score} - {m.away_score}</div>
        ) : (
          <div className="score-pill pending">{fmtTime(m.kickoff_at) || '—'}</div>
        )}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
          {fmtDateShort(m.kickoff_at)} · <span style={{ color: st.kind === 'live' ? 'var(--danger)' : 'inherit', fontWeight: 700 }}>{st.label}</span>
        </div>
      </div>
      <div className="team away">
        <TeamLogo name={m.away_team_name} url={m.away_team_logo} />
        <span>{m.away_team_name ?? 'يُحدد لاحقاً'}</span>
      </div>
      {showTournament ? (
        <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{m.tournament_name}</div>
      ) : null}
    </Link>
  );
}
