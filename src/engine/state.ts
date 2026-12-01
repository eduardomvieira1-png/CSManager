import { defaultPistol } from './equipment';
import type { Player, PlayerMapStats, Side, Team } from './types';

/** Estado de um jogador durante um mapa. */
export interface PState {
  p: Player;
  teamId: string;
  money: number;
  weapon: string;
  /** 0 = sem colete, 1 = colete, 2 = colete + capacete */
  armor: 0 | 1 | 2;
  nades: number;
  kit: boolean;
  alive: boolean;
  hp: number;
  /** Forma do dia (varia por mapa, depende de consistência). */
  form: number;
  stats: PlayerMapStats;
  // Estado do round atual
  rKills: number;
  rAssist: boolean;
  rTraded: boolean;
  dmgFrom: Map<string, number>;
}

export interface TeamState {
  team: Team;
  side: Side;
  ps: PState[];
  /** Contador de bônus de derrota (CS2: começa em 1). */
  lossCount: number;
  score: number;
  /** Rounds vencidos em sequência (momento). */
  streak: number;
  lastRoundWon: boolean;
}

export function newStats(p: Player, teamId: string): PlayerMapStats {
  return {
    playerId: p.id,
    nick: p.nick,
    teamId,
    rounds: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    damage: 0,
    headshots: 0,
    firstKills: 0,
    firstDeaths: 0,
    clutchesWon: 0,
    clutchesPlayed: 0,
    kastRounds: 0,
    multiKills: [0, 0, 0, 0, 0, 0],
  };
}

export function newTeamState(team: Team, side: Side, form: (p: Player) => number): TeamState {
  return {
    team,
    side,
    lossCount: 1,
    score: 0,
    streak: 0,
    lastRoundWon: false,
    ps: team.players.slice(0, 5).map((p) => ({
      p,
      teamId: team.id,
      money: 800,
      weapon: defaultPistol(side),
      armor: 0,
      nades: 0,
      kit: false,
      alive: true,
      hp: 100,
      form: form(p),
      stats: newStats(p, team.id),
      rKills: 0,
      rAssist: false,
      rTraded: false,
      dmgFrom: new Map(),
    })),
  };
}

/** Reinicia o equipamento (início de metade/prorrogação). */
export function resetHalf(ts: TeamState, side: Side, money: number) {
  ts.side = side;
  ts.lossCount = 1;
  ts.streak = 0;
  ts.lastRoundWon = false;
  for (const s of ts.ps) {
    s.money = money;
    s.weapon = defaultPistol(side);
    s.armor = 0;
    s.nades = 0;
    s.kit = false;
  }
}

export const alive = (ts: TeamState) => ts.ps.filter((s) => s.alive);
