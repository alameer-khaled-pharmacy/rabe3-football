export type Role = 'admin' | 'organizer' | 'coach' | 'player' | 'referee' | 'fan';
export type TeamFormat = 'five' | 'seven' | 'eleven';
export type TournamentSystem = 'single_rr' | 'double_rr' | 'groups' | 'knockout' | 'groups_knockout' | 'cup' | 'full_league';
export type TournamentStatus = 'draft' | 'upcoming' | 'live' | 'finished';
export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'approved' | 'postponed' | 'cancelled';
export type MatchStage = 'group' | 'r32' | 'r16' | 'qf' | 'sf' | 'third_place' | 'final';
export type EventType = 'goal' | 'penalty_goal' | 'own_goal' | 'penalty_miss' | 'assist' | 'yellow_card' | 'red_card' | 'substitution' | 'match_start' | 'half_time' | 'full_time';
export type Position = 'GK' | 'DF' | 'MF' | 'FW';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: Role;
  city: string | null;
}

export interface Team {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  photo_url: string | null;
  coach_name: string | null;
  manager_name: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  founded_on: string | null;
  city: string | null;
  format: TeamFormat;
  owner_id: string | null;
}

export interface Player {
  id: string;
  team_id: string | null;
  user_id: string | null;
  full_name: string;
  photo_url: string | null;
  jersey_number: number | null;
  position: Position | null;
  birth_date?: string | null;
  city: string | null;
  is_captain: boolean;
  status: 'active' | 'injured' | 'left';
}

export interface Tournament {
  id: string;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  organizer_id: string;
  venue: string | null;
  city: string | null;
  starts_on: string | null;
  ends_on: string | null;
  max_teams: number | null;
  format: TeamFormat;
  system: TournamentSystem;
  status: TournamentStatus;
  entry_fee: number;
  rules: string | null;
  points_win: number;
  points_draw: number;
  points_loss: number;
  groups_count: number | null;
  advance_per_group: number | null;
  tiebreakers: string[];
}

export interface MatchRow {
  id: string;
  tournament_id: string;
  tournament_name: string;
  stage: MatchStage;
  group_name: string | null;
  round: number;
  leg: number;
  bracket_slot: number | null;
  home_team_id: string | null;
  home_team_name: string | null;
  home_team_logo: string | null;
  away_team_id: string | null;
  away_team_name: string | null;
  away_team_logo: string | null;
  kickoff_at: string | null;
  venue: string | null;
  referee_id: string | null;
  referee_name: string | null;
  status: MatchStatus;
  home_score: number;
  away_score: number;
  ht_home_score: number | null;
  ht_away_score: number | null;
  penalty_home: number | null;
  penalty_away: number | null;
  approved_at: string | null;
}

export interface MatchEvent {
  id: string;
  match_id: string;
  team_id: string;
  type: EventType;
  minute: number | null;
  half: number | null;
  player_id: string | null;
  assist_player_id: string | null;
  related_player_id: string | null;
  note: string | null;
  is_void: boolean;
  created_at: string;
}

export interface StandingRow {
  pos: number;
  team_id: string;
  team_name: string;
  team_logo: string | null;
  group_name: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_diff: number;
  points: number;
}

export interface ScorerRow {
  player_id: string;
  full_name: string;
  team_id: string | null;
  team_name: string | null;
  photo_url: string | null;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  matches_played: number;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'مدير التطبيق',
  organizer: 'منظم بطولات',
  coach: 'مدرب / مدير فريق',
  player: 'لاعب',
  referee: 'حكم',
  fan: 'جمهور',
};

export const FORMAT_LABELS: Record<TeamFormat, string> = {
  five: 'خماسي',
  seven: 'سباعي',
  eleven: '11 لاعب',
};

export const SYSTEM_LABELS: Record<TournamentSystem, string> = {
  single_rr: 'دوري من دور واحد',
  double_rr: 'دوري من دورين',
  full_league: 'دوري كامل',
  groups: 'مجموعات',
  groups_knockout: 'مجموعات ثم خروج مغلوب',
  knockout: 'خروج مغلوب',
  cup: 'كأس',
};

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: 'مسودة',
  upcoming: 'قادمة',
  live: 'جارية',
  finished: 'منتهية',
};

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: 'لم تبدأ',
  live: 'جارية',
  finished: 'انتهت (بانتظار الاعتماد)',
  approved: 'معتمدة',
  postponed: 'مؤجلة',
  cancelled: 'ملغاة',
};

export const STAGE_LABELS: Record<MatchStage, string> = {
  group: 'دور المجموعات',
  r32: 'دور الـ32',
  r16: 'دور الـ16',
  qf: 'ربع النهائي',
  sf: 'نصف النهائي',
  third_place: 'المركز الثالث',
  final: 'النهائي',
};

export const EVENT_LABELS: Record<EventType, string> = {
  goal: 'هدف',
  penalty_goal: 'هدف من ركلة جزاء',
  own_goal: 'هدف عكسي',
  penalty_miss: 'ركلة جزاء ضائعة',
  assist: 'تمريرة حاسمة',
  yellow_card: 'بطاقة صفراء',
  red_card: 'بطاقة حمراء',
  substitution: 'تبديل',
  match_start: 'بداية المباراة',
  half_time: 'نهاية الشوط الأول',
  full_time: 'نهاية المباراة',
};

export const POSITION_LABELS: Record<Position, string> = {
  GK: 'حارس مرمى',
  DF: 'مدافع',
  MF: 'وسط',
  FW: 'مهاجم',
};
