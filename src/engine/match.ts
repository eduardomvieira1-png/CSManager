import { applyBuy, decideBuy, lossBonus } from './economy';
import { ECONOMY, MAP_CT_BIAS, defaultPistol } from './equipment';
import { Rng } from './rng';
import { simulateRound } from './round';
import { newTeamState, resetHalf, type TeamState } from './state';
import {
  MAP_POOL, type MapName, type MapResult, type RoundSummary, type SeriesResult, type Side, type Team, type VetoStep,
} from './types';

const flip = (s: Side): Side => (s === 'T' ? 'CT' : 'T');

export interface MapOptions {
  /** Callback chamado a cada round (para narração ao vivo). */
  onRound?: (r: RoundSummary, a: TeamState, b: TeamState) => void;
  /** Bônus/penalidade de forma por jogador (moral, cansaço). */
  formBonus?: (p: Team['players'][number]) => number;
}

/** Forma do dia: jogadores inconsistentes variam mais de um mapa para outro. */
function formFor(rng: Rng, bonus?: MapOptions['formBonus']) {
  return (p: Team['players'][number]) => rng.normal() * (21 - p.attrs.consistency) * 0.14 + (bonus?.(p) ?? 0);
}

export function simulateMap(teamA: Team, teamB: Team, map: MapName, startSideA: Side, rng: Rng, opts: MapOptions = {}): MapResult {
  const A = newTeamState(teamA, startSideA, formFor(rng, opts.formBonus));
  const B = newTeamState(teamB, flip(startSideA), formFor(rng, opts.formBonus));
  const rounds: RoundSummary[] = [];
  let overtimes = 0;
  let roundNo = 0;

  const playHalf = (length: number, startMoney: number, sideA: Side, winAt: number, isRegulation: boolean): boolean => {
    resetHalf(A, sideA, startMoney);
    resetHalf(B, flip(sideA), startMoney);
    for (let i = 0; i < length; i++) {
      roundNo++;
      const t = A.side === 'T' ? A : B;
      const ct = A.side === 'CT' ? A : B;
      const isPistol = isRegulation && i === 0;
      const isLastOfHalf = i === length - 1;
      const buyT = decideBuy(t, { isPistol, isLastOfHalf, oppScore: ct.score, winScore: winAt, rng });
      const buyCT = decideBuy(ct, { isPistol, isLastOfHalf, oppScore: t.score, winScore: winAt, rng });
      applyBuy(t, buyT, rng);
      applyBuy(ct, buyCT, rng);
      const out = simulateRound({ map, t, ct, buyT, buyCT, rng });
      const win = out.winner === 'T' ? t : ct;
      const lose = out.winner === 'T' ? ct : t;
      win.score++;

      // --- Estatísticas do round ---
      for (const s of [...A.ps, ...B.ps]) {
        s.stats.rounds++;
        if (s.rKills > 0) s.stats.multiKills[Math.min(5, s.rKills)]++;
        if (s.rKills > 0 || s.rAssist || s.alive || s.rTraded) s.stats.kastRounds++;
      }
      for (const side of ['T', 'CT'] as Side[]) {
        const c = out.clutch[side];
        if (!c) continue;
        c.ps.stats.clutchesPlayed++;
        if (out.winner === side) c.ps.stats.clutchesWon++;
      }

      // --- Economia ---
      const reward = out.reason === 'bomb' ? ECONOMY.winBomb
        : out.reason === 'defuse' ? ECONOMY.winDefuse
          : out.reason === 'time' ? ECONOMY.winTime : ECONOMY.winElimination;
      for (const s of win.ps) s.money += reward;
      const lb = lossBonus(lose);
      for (const s of lose.ps) {
        // CS2: TR vivos quando o tempo acaba não recebem bônus de derrota
        if (lose.side === 'T' && out.reason === 'time' && s.alive) continue;
        s.money += lb + (lose.side === 'T' && out.planted ? ECONOMY.plantBonusTeam : 0);
      }
      if (out.planter) out.planter.money += ECONOMY.plantBonusPlayer;
      lose.lossCount = Math.min(lose.lossCount + 1, ECONOMY.lossMaxSteps);
      win.lossCount = Math.max(win.lossCount - 1, 0);
      win.streak++;
      lose.streak = 0;
      win.lastRoundWon = true;
      lose.lastRoundWon = false;
      for (const s of [...A.ps, ...B.ps]) {
        s.money = Math.min(ECONOMY.maxMoney, s.money);
        if (!s.alive) {
          s.weapon = defaultPistol(s.teamId === t.team.id ? 'T' : 'CT');
          s.armor = 0;
          s.nades = 0;
          s.kit = false;
        } else {
          s.nades = Math.floor(s.nades / 2);
        }
      }

      const summary: RoundSummary = {
        number: roundNo,
        winnerTeamId: win.team.id,
        winnerSide: out.winner,
        reason: out.reason,
        buyT, buyCT,
        tTeamId: t.team.id,
        tStyle: out.tStyle,
        ctStyle: out.ctStyle,
        site: out.site,
        planted: out.planted,
        ctPos: out.ctPos,
        sides: Object.fromEntries([...t.ps.map((s) => [s.p.nick, 'T']), ...ct.ps.map((s) => [s.p.nick, 'CT'])]),
        events: out.events,
        scoreAfter: [A.score, B.score],
      };
      rounds.push(summary);
      opts.onRound?.(summary, A, B);
      if (A.score >= winAt || B.score >= winAt) return true;
    }
    return false;
  };

  // Tempo normal: MR12
  if (!playHalf(12, ECONOMY.startMoney, startSideA, 13, true)) {
    playHalf(12, ECONOMY.startMoney, flip(startSideA), 13, true);
  }
  // Prorrogação: MR3 (primeiro a 4 rounds de 6), repete enquanto empatar
  let target = 13;
  while (A.score === B.score && A.score >= 12) {
    overtimes++;
    target = A.score + 4;
    // Os times continuam no lado em que terminaram e trocam no meio da prorrogação
    if (!playHalf(3, ECONOMY.otStartMoney, A.side, target, false)) {
      playHalf(3, ECONOMY.otStartMoney, flip(A.side), target, false);
    }
  }

  return {
    map,
    teamA: teamA.id,
    teamB: teamB.id,
    scoreA: A.score,
    scoreB: B.score,
    winnerId: A.score > B.score ? teamA.id : teamB.id,
    startSideA,
    rounds,
    stats: [...A.ps, ...B.ps].map((s) => s.stats),
    overtimes,
  };
}

/** Lado preferido para começar num mapa. */
const preferredSide = (map: MapName): Side => (MAP_CT_BIAS[map] >= 0 ? 'CT' : 'T');

export function veto(teamA: Team, teamB: Team, bestOf: 1 | 3 | 5, rng: Rng): VetoStep[] {
  let left: MapName[] = [...MAP_POOL];
  const steps: VetoStep[] = [];
  const edge = (me: Team, opp: Team, m: MapName) => me.mapSkill[m] - opp.mapSkill[m] + rng.normal() * 0.8;
  const act = (me: Team, opp: Team, action: 'ban' | 'pick') => {
    const sorted = [...left].sort((x, y) => edge(me, opp, x) - edge(me, opp, y));
    const m = action === 'ban' ? sorted[0] : sorted[sorted.length - 1];
    left = left.filter((x) => x !== m);
    steps.push({ teamId: me.id, action, map: m });
  };
  const seq: Array<[0 | 1, 'ban' | 'pick']> =
    bestOf === 1 ? [[0, 'ban'], [1, 'ban'], [0, 'ban'], [1, 'ban'], [0, 'ban'], [1, 'ban']]
      : bestOf === 3 ? [[0, 'ban'], [1, 'ban'], [0, 'pick'], [1, 'pick'], [0, 'ban'], [1, 'ban']]
        : [[0, 'ban'], [1, 'ban'], [0, 'pick'], [1, 'pick'], [0, 'pick'], [1, 'pick']];
  for (const [who, action] of seq) {
    const [me, opp] = who === 0 ? [teamA, teamB] : [teamB, teamA];
    act(me, opp, action);
  }
  steps.push({ teamId: null, action: 'decider', map: left[0] });
  return steps;
}

export function simulateSeries(teamA: Team, teamB: Team, bestOf: 1 | 3 | 5, seed: number, opts: MapOptions & {
  onMapStart?: (map: MapName, startSideA: Side) => void;
} = {}): SeriesResult {
  const rng = new Rng(seed);
  const v = veto(teamA, teamB, bestOf, rng);
  const toPlay = v.filter((s) => s.action !== 'ban');
  const need = Math.ceil(bestOf / 2);
  const maps: MapResult[] = [];
  let wa = 0;
  let wb = 0;
  for (const step of toPlay) {
    if (wa === need || wb === need) break;
    // Quem não escolheu o mapa escolhe o lado; decider é na faca.
    let startSideA: Side;
    if (step.teamId === teamA.id) startSideA = flip(preferredSide(step.map));
    else if (step.teamId === teamB.id) startSideA = preferredSide(step.map);
    else startSideA = rng.chance(0.5) ? 'CT' : 'T';
    opts.onMapStart?.(step.map, startSideA);
    const r = simulateMap(teamA, teamB, step.map, startSideA, rng, opts);
    maps.push(r);
    if (r.winnerId === teamA.id) wa++;
    else wb++;
  }
  return {
    teamA: teamA.id, teamB: teamB.id, bestOf, veto: v, maps, mapsA: wa, mapsB: wb,
    winnerId: wa > wb ? teamA.id : teamB.id,
  };
}
