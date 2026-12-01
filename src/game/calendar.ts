import type { Rng } from '../engine/rng';
import type { GameState, Match, Tournament, TournamentFormat, TournamentTier } from './types';
import { dayOfYear, gameRng } from './util';

interface EventDef {
  month: number;
  date: number;
  name: string;
  tier: TournamentTier;
  format: TournamentFormat;
  pool: number;
}

/** Calendário anual (nomes fictícios). */
const EVENTS: EventDef[] = [
  { month: 0, date: 25, name: 'Copa de Inverno', tier: 'A', format: 'elim8', pool: 250000 },
  { month: 1, date: 20, name: 'Liga Continental', tier: 'S', format: 'swiss', pool: 1000000 },
  { month: 2, date: 28, name: 'Major de Primavera', tier: 'major', format: 'swiss', pool: 1250000 },
  { month: 4, date: 6, name: 'Desafio das Américas', tier: 'A', format: 'elim8', pool: 300000 },
  { month: 5, date: 8, name: 'Masters de Verão', tier: 'S', format: 'swiss', pool: 1000000 },
  { month: 6, date: 22, name: 'Copa Elite', tier: 'S', format: 'elim8', pool: 500000 },
  { month: 8, date: 7, name: 'Liga Mundial', tier: 'S', format: 'swiss', pool: 1000000 },
  { month: 9, date: 16, name: 'Clássico de Outono', tier: 'A', format: 'elim8', pool: 300000 },
  { month: 10, date: 22, name: 'Major de Inverno', tier: 'major', format: 'swiss', pool: 1250000 },
];

const SWISS_SPLIT = [0.36, 0.16, 0.08, 0.08, 0.045, 0.045, 0.045, 0.045, 0.02, 0.02, 0.02, 0.0175, 0.0175, 0.0175, 0.0175, 0.0175];
const ELIM_SPLIT = [0.45, 0.2, 0.1, 0.1, 0.0375, 0.0375, 0.0375, 0.0375];

export function createSeasonCalendar(s: GameState, year: number): Tournament[] {
  return EVENTS.map((e, i) => {
    const split = e.format === 'swiss' ? SWISS_SPLIT : ELIM_SPLIT;
    return {
      id: `${year}-${i}`,
      name: `${e.name} ${year}`,
      tier: e.tier,
      format: e.format,
      startDay: dayOfYear(year, e.month, e.date),
      teams: [],
      prizes: split.map((x) => Math.round((e.pool * x) / 1000) * 1000),
      status: 'upcoming',
      records: {},
      matches: [],
      phase: e.format === 'swiss' ? 'swiss' : 'qf',
      nextDay: dayOfYear(year, e.month, e.date),
      placements: {},
    };
  });
}

// ---------------- Ranking ----------------

const TIER_POINTS: Record<TournamentTier, number> = { major: 1000, S: 700, A: 400 };
const PLACE_FACTOR: Record<number, number> = { 1: 1, 2: 0.65, 3: 0.45, 5: 0.28, 9: 0.15, 12: 0.1, 15: 0.06 };

export function addRankingPoints(s: GameState, t: Tournament) {
  for (const [teamId, place] of Object.entries(t.placements)) {
    const pts = Math.round(TIER_POINTS[t.tier] * (PLACE_FACTOR[place] ?? 0.05));
    (s.ranking[teamId] ??= []).push({ day: s.day, points: pts });
  }
}

/** Pontos com decaimento: valem 100% por 6 meses e somem até 1 ano. */
export function rankingPoints(s: GameState, teamId: string): number {
  return Math.round((s.ranking[teamId] ?? []).reduce((a, e) => {
    const age = s.day - e.day;
    const f = age <= 182 ? 1 : Math.max(0, 1 - (age - 182) / 183);
    return a + e.points * f;
  }, 0));
}

export function currentRanking(s: GameState): { teamId: string; points: number }[] {
  return Object.keys(s.teams)
    .map((teamId) => ({ teamId, points: rankingPoints(s, teamId) }))
    .sort((a, b) => b.points - a.points);
}

export function rankOf(s: GameState, teamId: string): number {
  return currentRanking(s).findIndex((r) => r.teamId === teamId) + 1;
}

// ---------------- Progressão do campeonato ----------------

let matchSeq = 0;
function mkMatch(t: Tournament, day: number, stage: string, a: string, b: string, bo: 1 | 3 | 5): Match {
  return { id: `${t.id}-${day}-${matchSeq++}-${a}-${b}`, tournamentId: t.id, day, stage, teamA: a, teamB: b, bestOf: bo };
}

export function startTournament(s: GameState, t: Tournament) {
  const ranking = currentRanking(s).map((r) => r.teamId);
  t.teams = t.format === 'swiss' ? ranking.slice(0, 16) : ranking.slice(0, 8);
  t.status = 'running';
  if (t.format === 'swiss') {
    for (const id of t.teams) t.records[id] = [0, 0];
    swissRound(t, s.day, gameRng(s));
  } else {
    seedBracket(t, t.teams, s.day);
  }
}

function seedBracket(t: Tournament, seeds: string[], day: number) {
  t.phase = 'qf';
  const order = [[0, 7], [3, 4], [1, 6], [2, 5]];
  for (const [x, y] of order) t.matches.push(mkMatch(t, day, 'Quartas de final', seeds[x], seeds[y], 3));
}

function swissRound(t: Tournament, day: number, rng: Rng) {
  const active = t.teams.filter((id) => t.records[id][0] < 3 && t.records[id][1] < 3);
  const played = new Set(t.matches.map((m) => [m.teamA, m.teamB].sort().join('|')));
  const groups = new Map<string, string[]>();
  for (const id of active) {
    const k = t.records[id].join('-');
    groups.set(k, [...(groups.get(k) ?? []), id]);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    const [aw, al] = a.split('-').map(Number);
    const [bw, bl] = b.split('-').map(Number);
    return bw - aw || al - bl;
  });
  let carry: string[] = [];
  const round = Math.max(...active.map((id) => t.records[id][0] + t.records[id][1])) + 1;
  for (const k of keys) {
    let pool = [...carry, ...rng.shuffle(groups.get(k)!)];
    carry = [];
    while (pool.length >= 2) {
      const a = pool.shift()!;
      let j = pool.findIndex((b) => !played.has([a, b].sort().join('|')));
      if (j < 0) j = 0;
      const b = pool.splice(j, 1)[0];
      const [w, l] = t.records[a];
      const decisive = w === 2 || l === 2;
      t.matches.push(mkMatch(t, day, `Suíço · rodada ${round} (${w}-${l})`, a, b, decisive ? 3 : 1));
    }
    carry = pool;
  }
}

/** Chamado após todos os jogos do dia daquele campeonato. Agenda a próxima fase. */
export function advanceTournament(s: GameState, t: Tournament): boolean {
  const today = t.matches.filter((m) => m.day === s.day);
  if (!today.length || today.some((m) => !m.result)) return false;
  const next = s.day + 1;
  if (t.phase === 'swiss') {
    for (const m of today) {
      const loser = m.result!.winnerId === m.teamA ? m.teamB : m.teamA;
      t.records[m.result!.winnerId][0]++;
      t.records[loser][1]++;
      if (t.records[loser][1] === 3) {
        const w = t.records[loser][0];
        t.placements[loser] = w === 2 ? 9 : w === 1 ? 12 : 15;
      }
    }
    const active = t.teams.filter((id) => t.records[id][0] < 3 && t.records[id][1] < 3);
    if (active.length) {
      swissRound(t, next, gameRng(s));
    } else {
      const adv = t.teams
        .filter((id) => t.records[id][0] === 3)
        .sort((a, b) => t.records[a][1] - t.records[b][1] || rankingPoints(s, b) - rankingPoints(s, a));
      seedBracket(t, adv, next);
    }
    t.nextDay = next;
    return true;
  }
  const winners = today.map((m) => m.result!.winnerId);
  const losers = today.map((m) => (m.result!.winnerId === m.teamA ? m.teamB : m.teamA));
  if (t.phase === 'qf') {
    for (const l of losers) t.placements[l] = 5;
    t.phase = 'sf';
    t.matches.push(mkMatch(t, next, 'Semifinal', winners[0], winners[1], 3));
    t.matches.push(mkMatch(t, next, 'Semifinal', winners[2], winners[3], 3));
  } else if (t.phase === 'sf') {
    for (const l of losers) t.placements[l] = 3;
    t.phase = 'final';
    t.matches.push(mkMatch(t, next + 1, 'Grande final', winners[0], winners[1], t.tier === 'major' ? 5 : 3));
    t.nextDay = next + 1;
    return true;
  } else if (t.phase === 'final') {
    t.placements[losers[0]] = 2;
    t.placements[winners[0]] = 1;
    t.phase = 'done';
    t.status = 'done';
    return true;
  }
  t.nextDay = next;
  return true;
}

export function placeLabel(p: number): string {
  return ({ 1: 'Campeão', 2: 'Vice', 3: '3º–4º', 5: '5º–8º', 9: '9º–11º', 12: '12º–14º', 15: '15º–16º' } as Record<number, string>)[p] ?? `${p}º`;
}

export function prizeFor(t: Tournament, place: number): number {
  const n = Object.values(t.placements).filter((x) => x === place).length || 1;
  const width = { 1: 1, 2: 1, 3: 2, 5: 4, 9: 3, 12: 3, 15: 2 }[place] ?? 1;
  const start = place - 1;
  const sum = t.prizes.slice(start, start + width).reduce((a, b) => a + b, 0);
  return Math.round(sum / Math.max(width, n));
}
