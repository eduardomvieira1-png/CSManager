import type { Attributes, MapName, Player, SeriesResult, Tactics } from '../engine/types';

export interface Contract {
  /** Salário mensal em US$ */
  wage: number;
  /** Último ano de contrato (expira em 31/12 desse ano) */
  until: number;
  /** Multa rescisória em US$ */
  buyout: number;
}

export interface CareerStats {
  maps: number;
  rounds: number;
  kills: number;
  deaths: number;
  damage: number;
  ratingSum: number;
}

export interface PlayerRec extends Player {
  teamId: string | null;
  contract: Contract | null;
  /** 1–20 */
  morale: number;
  /** 0–100 (cansaço) */
  fatigue: number;
  /** Forma recente: últimos ratings */
  recent: number[];
  season: CareerStats;
  career: CareerStats;
  retired?: boolean;
  /** Atributos do início da temporada, para mostrar evolução */
  prevAttrs?: Attributes;
}

export type TrainingFocus = 'balanced' | 'aim' | 'tactics' | 'maps' | 'rest';

export interface TeamRec {
  id: string;
  name: string;
  tag: string;
  country: string;
  /** IDs dos jogadores; os 5 primeiros são titulares */
  roster: string[];
  mapSkill: Record<MapName, number>;
  tactics: Tactics;
  budget: number;
  /** 1–100 */
  reputation: number;
  training: TrainingFocus;
  color: string;
}

export interface MatchSummaryMap {
  map: MapName;
  scoreA: number;
  scoreB: number;
}

export interface Match {
  id: string;
  tournamentId: string;
  day: number;
  stage: string;
  teamA: string;
  teamB: string;
  bestOf: 1 | 3 | 5;
  result?: {
    winnerId: string;
    mapsA: number;
    mapsB: number;
    maps: MatchSummaryMap[];
    mvp?: string;
  };
}

export type TournamentFormat = 'swiss' | 'elim8';
export type TournamentTier = 'major' | 'S' | 'A';

export interface Tournament {
  id: string;
  name: string;
  tier: TournamentTier;
  format: TournamentFormat;
  startDay: number;
  teams: string[];
  /** Prêmio por colocação (índice 0 = campeão) */
  prizes: number[];
  status: 'upcoming' | 'running' | 'done';
  /** Swiss: [vitórias, derrotas] */
  records: Record<string, [number, number]>;
  matches: Match[];
  /** Fase atual */
  phase: 'swiss' | 'qf' | 'sf' | 'final' | 'done';
  nextDay: number;
  /** teamId → colocação (1 = campeão; 3 = semifinal etc.) */
  placements: Record<string, number>;
}

export interface NewsItem {
  id: number;
  day: number;
  title: string;
  body: string;
  kind: 'result' | 'transfer' | 'board' | 'finance' | 'player' | 'tournament' | 'scout';
  read?: boolean;
}

export interface RankingPoint {
  day: number;
  points: number;
}

export interface Offer {
  id: number;
  playerId: string;
  fromTeam: string;
  fee: number;
  day: number;
}

export interface GameState {
  version: number;
  seed: number;
  rngCounter: number;
  day: number;
  season: number;
  userTeamId: string;
  managerName: string;
  players: Record<string, PlayerRec>;
  teams: Record<string, TeamRec>;
  tournaments: Tournament[];
  news: NewsItem[];
  nextNewsId: number;
  ranking: Record<string, RankingPoint[]>;
  /** IDs de jogadores observados (atributos exatos visíveis) */
  scouted: Record<string, number>;
  /** Jogadores em observação: id → dia em que o relatório fica pronto */
  scouting: Record<string, number>;
  finances: { day: number; label: string; amount: number }[];
  board: { objective: number; confidence: number };
  offers: Offer[];
  /** Resultado completo da última partida do usuário (para replay) */
  lastSeries?: { matchId: string; series: SeriesResult };
  pendingMatchId?: string;
  history: { season: number; tournament: string; winner: string; userPlace?: number }[];
  fired?: boolean;
}
