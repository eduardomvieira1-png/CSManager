import { TEAMS, makePlayer } from '../data/teams';
import { Rng } from '../engine/rng';
import type { Player, Role } from '../engine/types';
import { createSeasonCalendar } from './calendar';
import type { GameState, PlayerRec, TeamRec } from './types';
import { COUNTRIES, START_YEAR, blankCareer, expectedWage, ovr, randomNick, value } from './util';

const COLORS: Record<string, string> = {
  vitality: '#f2d21b', spirit: '#c9ced6', mouz: '#e0283c', mongolz: '#d63a2f', faze: '#e5383b', navi: '#f6d32d',
  g2: '#e8e8e8', falcons: '#1fb47a', aurora: '#7b61ff', liquid: '#2c7be5', furia: '#bdbdbd', pain: '#ff2d3d',
  mibr: '#4a90d9', legacy: '#d9a441', '3dmax': '#2ec4c4', vp: '#f07c1a',
};

/** Agentes livres reais na base inicial (situação aproximada; editável). */
const REAL_FREE: [string, string, number, Role, number, boolean?][] = [
  ['s1mple', 'UA', 29, 'awp', 16], ['device', 'DK', 31, 'awp', 14], ['coldzera', 'BR', 32, 'rifler', 12],
  ['fer', 'BR', 35, 'entry', 11], ['Jame', 'RU', 27, 'awp', 13, true], ['jL', 'LT', 26, 'rifler', 14],
  ['Ax1Le', 'RU', 26, 'rifler', 14], ['HObbit', 'KZ', 32, 'rifler', 12, true], ['cadiaN', 'DK', 30, 'awp', 12, true],
  ['blameF', 'DK', 28, 'rifler', 13], ['jks', 'AU', 30, 'rifler', 13], ['hen1', 'BR', 30, 'awp', 12],
  ['VINI', 'BR', 27, 'rifler', 12], ['arT', 'BR', 31, 'entry', 11, true], ['drop', 'BR', 24, 'rifler', 13],
  ['chelo', 'BR', 29, 'entry', 12], ['magixx', 'RU', 22, 'rifler', 14], ['Snax', 'PL', 32, 'rifler', 11, true],
];

const ROLES: Role[] = ['awp', 'entry', 'rifler', 'rifler', 'lurker', 'support'];

export function toRec(p: Player, teamId: string | null, year: number, rng: Rng): PlayerRec {
  const rec: PlayerRec = {
    ...p,
    teamId,
    contract: null,
    morale: 14,
    fatigue: 10,
    recent: [],
    season: blankCareer(),
    career: blankCareer(),
    prevAttrs: { ...p.attrs },
  };
  if (teamId) {
    const wage = expectedWage(rec);
    rec.contract = { wage, until: year + rng.int(0, 2), buyout: Math.round(value(rec) * 1.3 / 5000) * 5000 };
  }
  return rec;
}

export function generateProspect(rng: Rng, taken: Set<string>, year: number, opts: { minOvr?: number; maxOvr?: number } = {}): PlayerRec {
  const nick = randomNick(rng, taken);
  const role = rng.pick(ROLES);
  const age = rng.int(16, 20);
  const o = rng.int(opts.minOvr ?? 8, opts.maxOvr ?? 12);
  const igl = role === 'support' && rng.chance(0.3);
  const p = makePlayer('gen', [nick, rng.pick(COUNTRIES), age, role, o, igl]);
  p.id = `gen${year}:${nick.toLowerCase()}`;
  p.potential = Math.min(20, Math.max(o + 1, Math.round(o + rng.int(1, 8) + rng.normal())));
  return toRec(p, null, year, rng);
}

export function newGame(userTeamId: string, managerName: string, seed = Date.now() % 1e9): GameState {
  const rng = new Rng(seed);
  const players: Record<string, PlayerRec> = {};
  const teams: Record<string, TeamRec> = {};
  const taken = new Set<string>();

  TEAMS.forEach((t) => {
    const roster: string[] = [];
    for (const p of t.players) {
      const rec = toRec(structuredClone(p), t.id, START_YEAR, rng);
      players[rec.id] = rec;
      roster.push(rec.id);
      taken.add(p.nick.toLowerCase());
    }
    const strength = roster.reduce((a, id) => a + ovr(players[id]), 0) / roster.length;
    const reputation = Math.round(Math.max(20, Math.min(95, (strength - 10) * 12)));
    teams[t.id] = {
      id: t.id, name: t.name, tag: t.tag, country: t.country, roster,
      mapSkill: { ...t.mapSkill }, tactics: structuredClone(t.tactics),
      budget: Math.round((400000 + reputation * reputation * 250) / 10000) * 10000,
      reputation, training: 'balanced', color: COLORS[t.id] ?? '#f07c1a',
    };
  });

  for (const f of REAL_FREE) {
    const p = makePlayer('fa', [f[0], f[1], f[2], f[3], f[4], f[5] ?? false]);
    taken.add(f[0].toLowerCase());
    const rec = toRec(p, null, START_YEAR, rng);
    players[rec.id] = rec;
  }
  for (let i = 0; i < 30; i++) {
    const rec = generateProspect(rng, taken, START_YEAR);
    players[rec.id] = rec;
  }

  const state: GameState = {
    version: 1,
    seed,
    rngCounter: 0,
    day: 0,
    season: START_YEAR,
    userTeamId,
    managerName,
    players,
    teams,
    tournaments: [],
    news: [],
    nextNewsId: 1,
    ranking: {},
    scouted: {},
    scouting: {},
    finances: [],
    board: { objective: 8, confidence: 60 },
    offers: [],
    history: [],
  };
  for (const id of Object.keys(teams)) state.ranking[id] = [{ day: -1, points: Math.round(teams[id].reputation * 10) }];
  state.tournaments = createSeasonCalendar(state, START_YEAR);
  const user = teams[userTeamId];
  state.board.objective = boardObjective(state);
  pushNews(state, 'Bem-vindo ao comando', `${managerName}, você assumiu o ${user.name}. A diretoria espera terminar a temporada no top ${state.board.objective} do ranking. Orçamento disponível: $${(user.budget / 1000).toFixed(0)}k.`, 'board');
  return state;
}

export function boardObjective(s: GameState): number {
  const sorted = Object.values(s.teams).sort((a, b) => b.reputation - a.reputation);
  const pos = sorted.findIndex((t) => t.id === s.userTeamId) + 1;
  return Math.max(1, Math.min(16, pos + 1));
}

export function pushNews(s: GameState, title: string, body: string, kind: GameState['news'][number]['kind']) {
  s.news.unshift({ id: s.nextNewsId++, day: s.day, title, body, kind });
  if (s.news.length > 300) s.news.length = 300;
}
