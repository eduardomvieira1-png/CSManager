export const MAP_POOL = ['Ancient', 'Anubis', 'Dust2', 'Inferno', 'Mirage', 'Nuke', 'Train'] as const;
export type MapName = (typeof MAP_POOL)[number];

export type Side = 'T' | 'CT';
export type Site = 'A' | 'B';
export type Role = 'awp' | 'entry' | 'rifler' | 'lurker' | 'support';

/** Atributos na escala 1–20 (estilo jogos de gestão). */
export interface Attributes {
  aim: number;
  reflexes: number;
  spray: number;
  awp: number;
  positioning: number;
  utility: number;
  gameSense: number;
  communication: number;
  leadership: number;
  clutch: number;
  teamwork: number;
  /** Ocultos */
  consistency: number;
  composure: number;
}

export interface Player {
  id: string;
  nick: string;
  country: string;
  age: number;
  role: Role;
  isIgl: boolean;
  attrs: Attributes;
  potential: number;
}

export type TStyle = 'default' | 'execute' | 'rush' | 'fake';
export type CTStyle = 'standard' | 'stack' | 'aggressive' | 'retake';
export type EconomyStyle = 'conservative' | 'balanced' | 'aggressive';

export interface MapTactics {
  t: Record<TStyle, number>;
  ct: Record<CTStyle, number>;
}

export interface Tactics {
  economy: EconomyStyle;
  /** 0 = passivo, 1 = muito agressivo */
  aggression: number;
  base: MapTactics;
  perMap?: Partial<Record<MapName, MapTactics>>;
}

export interface Team {
  id: string;
  name: string;
  tag: string;
  country: string;
  players: Player[];
  /** Proficiência do time em cada mapa (1–20). */
  mapSkill: Record<MapName, number>;
  tactics: Tactics;
}

export type RoundPhase = 'early' | 'site' | 'retake';
export type CtPos = 'A' | 'B' | 'mid';
export type BuyType = 'pistol' | 'eco' | 'force' | 'full';
export type RoundEndReason = 'elimination' | 'bomb' | 'defuse' | 'time';

export type RoundEvent =
  | { kind: 'kill'; killer: string; victim: string; weapon: string; headshot: boolean; trade: boolean; assister?: string; phase: RoundPhase }
  | { kind: 'plant'; player: string; site: Site }
  | { kind: 'defuse'; player: string }
  | { kind: 'save'; side: Side }
  | { kind: 'info'; text: string };

export interface PlayerMapStats {
  playerId: string;
  nick: string;
  teamId: string;
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  firstKills: number;
  firstDeaths: number;
  clutchesWon: number;
  clutchesPlayed: number;
  kastRounds: number;
  /** multiKills[n] = rounds com exatamente n kills (n = 1..5) */
  multiKills: number[];
}

export interface RoundSummary {
  number: number;
  winnerTeamId: string;
  winnerSide: Side;
  reason: RoundEndReason;
  buyT: BuyType;
  buyCT: BuyType;
  tTeamId: string;
  tStyle: TStyle;
  ctStyle: CTStyle;
  site: Site;
  planted: boolean;
  /** Posição inicial de cada CT (nick → posição), para o replay 2D. */
  ctPos: Record<string, CtPos>;
  /** Nick → lado neste round. */
  sides: Record<string, Side>;
  events: RoundEvent[];
  scoreAfter: [number, number];
}

export interface MapResult {
  map: MapName;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  winnerId: string;
  startSideA: Side;
  rounds: RoundSummary[];
  stats: PlayerMapStats[];
  overtimes: number;
}

export interface VetoStep {
  teamId: string | null;
  action: 'ban' | 'pick' | 'decider';
  map: MapName;
}

export interface SeriesResult {
  teamA: string;
  teamB: string;
  bestOf: 1 | 3 | 5;
  veto: VetoStep[];
  maps: MapResult[];
  mapsA: number;
  mapsB: number;
  winnerId: string;
}
