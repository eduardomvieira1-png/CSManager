import { MAP_CT_BIAS, WEAPONS } from './equipment';
import type { Rng } from './rng';
import { alive, type PState, type TeamState } from './state';
import type {
  CtPos, RoundPhase, BuyType, CTStyle, MapName, MapTactics, RoundEndReason, RoundEvent, Side, Site, TStyle, Team,
} from './types';

/** Constantes de ajuste do motor (calibradas com scripts/calibrate.ts). */
export const TUNING = {
  skillK: 0.06, // logit por ponto de habilidade
  weaponK: 1.6, // logit por ln(razão de poder das armas)
  armorK: 0.12, // logit por nível de colete (contra pistolas/SMG pesa mais)
  ctHold: 0.55, // vantagem de quem segura o bomb
  postPlantHold: 0.75,
  ctBase: 0.12, // vantagem geral do CT (CS2 é levemente CT-sided)
  tradeBonus: 0.7,
  baseTrade: 0.3,
};

export interface RoundInput {
  map: MapName;
  t: TeamState;
  ct: TeamState;
  buyT: BuyType;
  buyCT: BuyType;
  rng: Rng;
}

export interface RoundOutcome {
  winner: Side;
  reason: RoundEndReason;
  planted: boolean;
  planter?: PState;
  tStyle: TStyle;
  ctStyle: CTStyle;
  site: Site;
  events: RoundEvent[];
  /** Jogadores em situação de clutch (último vivo do time). */
  clutch: { T?: { ps: PState; vs: number }; CT?: { ps: PState; vs: number } };
  firstKillDone: boolean;
  ctPos: Record<string, CtPos>;
}

type Pos = CtPos;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const other = (s: Site): Site => (s === 'A' ? 'B' : 'A');
const iglOf = (t: Team) => t.players.find((p) => p.isIgl) ?? t.players[0];

export function tacticsFor(team: Team, map: MapName): MapTactics {
  return team.tactics.perMap?.[map] ?? team.tactics.base;
}

function utilPower(xs: PState[]): number {
  return xs.reduce((a, s) => a + (Math.min(s.nades, 4) / 4) * (s.p.attrs.utility / 20), 0);
}

/** Habilidade instantânea de um jogador num duelo. */
function duelSkill(s: PState, clutch: boolean): number {
  const a = s.p.attrs;
  const w = WEAPONS[s.weapon];
  let k = a.aim * 0.3 + a.reflexes * 0.2 + (w.cls === 'sniper' ? a.awp : a.spray) * 0.25 + a.positioning * 0.15 + a.gameSense * 0.1;
  k += s.form;
  if (s.hp < 100) k -= ((100 - s.hp) / 100) * 2.5;
  if (clutch) k += (a.clutch - 10) * 0.15;
  return k;
}

class RoundSim {
  events: RoundEvent[] = [];
  firstKillDone = false;
  clutch: RoundOutcome['clutch'] = {};
  phase: RoundPhase = 'early';
  private bias: number;

  constructor(private inp: RoundInput) {
    this.bias = MAP_CT_BIAS[inp.map];
  }

  teamOf(s: PState): TeamState {
    return s.teamId === this.inp.t.team.id ? this.inp.t : this.inp.ct;
  }

  private teamMod(ts: TeamState): number {
    const map = (ts.team.mapSkill[this.inp.map] - 12) * 0.025;
    const momentum = Math.min(ts.streak, 4) * 0.025;
    return map + momentum;
  }

  /** Resolve um duelo. bonusA é a vantagem contextual (logit) de `a`. */
  duel(a: PState, b: PState, bonusA: number): [PState, PState] {
    const { rng } = this.inp;
    const ta = this.teamOf(a);
    const tb = this.teamOf(b);
    const clutchA = alive(ta).length === 1 && alive(tb).length >= 2;
    const clutchB = alive(tb).length === 1 && alive(ta).length >= 2;
    const wa = WEAPONS[a.weapon];
    const wb = WEAPONS[b.weapon];
    const armorWeight = (w: typeof wa) => (w.cls === 'pistol' || w.cls === 'smg' ? 1.6 : 0.6);
    let z = TUNING.skillK * (duelSkill(a, clutchA) - duelSkill(b, clutchB));
    z += TUNING.weaponK * Math.log(wa.power / wb.power);
    z += TUNING.armorK * (a.armor * armorWeight(wb) - b.armor * armorWeight(wa));
    z += this.teamMod(ta) - this.teamMod(tb);
    z += ta.side === "CT" ? this.bias + TUNING.ctBase : -(this.bias + TUNING.ctBase);
    z += bonusA;
    const pA = 1 / (1 + Math.exp(-z));
    const [w, l] = rng.chance(pA) ? [a, b] : [b, a];
    // Dano de quem perdeu no vencedor
    if (rng.chance(0.5) && w.hp > 6) {
      const d = rng.int(5, Math.min(90, w.hp - 1));
      w.hp -= d;
      l.stats.damage += d;
      w.dmgFrom.set(l.p.id, (w.dmgFrom.get(l.p.id) ?? 0) + d);
    }
    return [w, l];
  }

  kill(killer: PState, victim: PState, trade: boolean) {
    const { rng } = this.inp;
    victim.alive = false;
    victim.stats.deaths++;
    killer.stats.kills++;
    killer.rKills++;
    killer.stats.damage += victim.hp;
    killer.money += WEAPONS[killer.weapon].killReward;
    const hsBase = WEAPONS[killer.weapon].cls === 'sniper' ? 0.08 : 0.25 + killer.p.attrs.aim * 0.015;
    const headshot = rng.chance(hsBase);
    if (headshot) killer.stats.headshots++;
    let assister: PState | undefined;
    let best = 40;
    for (const [id, d] of victim.dmgFrom) {
      if (id === killer.p.id || d <= best) continue;
      const cand = this.teamOf(killer).ps.find((x) => x.p.id === id);
      if (cand) {
        assister = cand;
        best = d;
      }
    }
    if (assister && !assister.rAssist) {
      assister.rAssist = true;
      assister.stats.assists++;
    }
    if (!this.firstKillDone) {
      this.firstKillDone = true;
      killer.stats.firstKills++;
      victim.stats.firstDeaths++;
    }
    this.events.push({
      kind: 'kill', killer: killer.p.nick, victim: victim.p.nick, weapon: WEAPONS[killer.weapon].name,
      headshot, trade, assister: assister?.p.nick, phase: this.phase,
    });
    // Detecta clutch
    const vt = this.teamOf(victim);
    const vAlive = alive(vt);
    const kAlive = alive(this.teamOf(killer));
    if (vAlive.length === 1 && kAlive.length >= 1 && !this.clutch[vt.side]) {
      this.clutch[vt.side] = { ps: vAlive[0], vs: kAlive.length };
    }
  }

  /**
   * Duelo + chance de troca. Retorna quem morreu.
   * poolA/poolB: companheiros próximos que podem trocar a kill.
   */
  engage(a: PState, b: PState, bonusA: number, poolA: PState[], poolB: PState[]) {
    const { rng } = this.inp;
    const [w, l] = this.duel(a, b, bonusA);
    this.kill(w, l, false);
    const lPool = (l === a ? poolA : poolB).filter((x) => x.alive && x !== l);
    if (!lPool.length) return;
    const lt = this.teamOf(l);
    const tw = avg(lt.ps.map((x) => (x.p.attrs.teamwork + x.p.attrs.communication) / 2));
    const pTrade = TUNING.baseTrade + (tw - 10) * 0.02 + (lt.side === 'T' ? 0.05 : 0);
    if (rng.chance(pTrade)) {
      const trader = rng.weighted(lPool, (x) => (x.p.role === 'entry' || x.p.role === 'rifler' ? 1.5 : 1));
      const [w2, l2] = this.duel(trader, w, TUNING.tradeBonus);
      this.kill(w2, l2, w2 === trader);
      if (w2 === trader) l.rTraded = true;
    }
  }
}

export function simulateRound(inp: RoundInput): RoundOutcome {
  const { t, ct, rng, buyT, buyCT, map } = inp;
  const sim = new RoundSim(inp);
  for (const s of [...t.ps, ...ct.ps]) {
    s.alive = true;
    s.hp = 100;
    s.rKills = 0;
    s.rAssist = false;
    s.rTraded = false;
    s.dmgFrom = new Map();
  }

  // --- Escolha tática ---
  const tTac = tacticsFor(t.team, map);
  const ctTac = tacticsFor(ct.team, map);
  const tW = { ...tTac.t };
  if (buyT === 'eco') { tW.rush *= 2.5; tW.execute *= 0.5; }
  if (buyT === 'force') tW.rush *= 1.5;
  const tStyle = rng.weighted(Object.keys(tW) as TStyle[], (k) => tW[k]);
  const ctW = { ...ctTac.ct };
  if (buyT === 'eco') ctW.aggressive *= 2.5;
  if (buyCT === 'eco' || buyCT === 'force') ctW.stack *= 1.8;
  const ctStyle = rng.weighted(Object.keys(ctW) as CTStyle[], (k) => ctW[k]);

  let site: Site = rng.chance(0.5) ? 'A' : 'B';
  const tIgl = iglOf(t.team).attrs.leadership;
  const ctIgl = iglOf(ct.team).attrs.leadership;
  const ctGS = avg(ct.ps.map((s) => s.p.attrs.gameSense));

  // --- Posições CT ---
  const pos = new Map<PState, Pos>();
  let counts: Record<Pos, number>;
  if (ctStyle === 'stack') {
    const pRead = 0.45 + (ctIgl - 10) * 0.015 + (ctGS - 10) * 0.01 - (tIgl - 10) * 0.015;
    const stackSite = rng.chance(pRead) ? site : other(site);
    counts = { A: 1, B: 1, mid: 1 } as Record<Pos, number>;
    counts[stackSite] = 3;
  } else if (ctStyle === 'aggressive' || ctStyle === 'retake') {
    counts = { A: 1, B: 1, mid: 3 };
  } else {
    counts = { A: 2, B: 2, mid: 1 };
  }
  const ctOrder = rng.shuffle(ct.ps).sort((a, b) => (a.p.role === 'awp' ? -1 : 0) - (b.p.role === 'awp' ? -1 : 0));
  const slots: Pos[] = [];
  (['mid', 'A', 'B'] as Pos[]).forEach((k) => { for (let i = 0; i < counts[k]; i++) slots.push(k); });
  ctOrder.forEach((s, i) => pos.set(s, slots[i] ?? 'mid'));
  const startPos: Record<string, CtPos> = {};
  for (const [s, v] of pos) startPos[s.p.nick] = v;

  const result = (winner: Side, reason: RoundEndReason, planted = false, planter?: PState): RoundOutcome => ({
    winner, reason, planted, planter, tStyle, ctStyle, site, events: sim.events, clutch: sim.clutch, firstKillDone: sim.firstKillDone, ctPos: startPos,
  });
  const tA = () => alive(t);
  const ctA = () => alive(ct);

  // --- Fase 1: controle de mapa ---
  const aggr = 0.5 + t.team.tactics.aggression;
  const lambda = ({ default: 1.4, execute: 0.6, rush: 0.2, fake: 0.8 } as Record<TStyle, number>)[tStyle] * aggr
    + (ctStyle === 'aggressive' ? 1.0 * (0.5 + ct.team.tactics.aggression) : 0);
  const nEarly = rng.poisson(lambda);
  for (let i = 0; i < nEarly && tA().length && ctA().length; i++) {
    const tp = rng.weighted(tA(), (s) => ({ lurker: 3, entry: 2.2, awp: 2, rifler: 1.5, support: 0.8 })[s.p.role]);
    const cp = rng.weighted(ctA(), (s) => (pos.get(s) === 'mid' ? 3 : 1) * (s.p.role === 'awp' ? 1.6 : 1));
    // CT agressivo perde a vantagem de segurar ângulo (exceto AWP)
    const hold = ctStyle === 'aggressive' && cp.p.role !== 'awp' ? 0 : 0.12;
    sim.engage(tp, cp, -hold, tA(), ctA());
  }
  if (!ctA().length) return result('T', 'elimination');
  if (!tA().length) return result('CT', 'elimination');

  // Saves e falta de tempo antes do bomb
  if (tA().length <= 2 && ctA().length >= tA().length + 2 && rng.chance(0.55)) {
    sim.events.push({ kind: 'save', side: 'T' });
    return result('CT', 'time');
  }
  if (tStyle === 'default' && nEarly >= 2 && rng.chance(0.04)) {
    sim.events.push({ kind: 'info', text: 'TR ficam sem tempo e não plantam' });
    return result('CT', 'time');
  }

  // Default: o IGL escolhe o bomb mais fraco depois de ler o mapa
  if (tStyle === 'default') {
    const at = (x: Site) => ctA().filter((s) => pos.get(s) === x).length;
    const weaker: Site = at('A') <= at('B') ? 'A' : 'B';
    site = rng.chance(0.4 + (tIgl - 10) * 0.03) ? weaker : site;
  }
  // Fake: CTs do bomb real podem rotacionar para o fake
  if (tStyle === 'fake') {
    const pFall = 0.45 - (ctGS - 10) * 0.03;
    for (const s of ctA()) if (pos.get(s) === site && rng.chance(pFall)) pos.set(s, other(site));
  }

  // --- Fase 2: entrada no bomb ---
  sim.phase = 'site';
  const tUtil = utilPower(tA());
  const defenders = ctA().filter((s) => pos.get(s) === site);
  const pending = ctA().filter((s) => pos.get(s) !== site);
  const initialDef = defenders.length;
  const baseRot = ({ rush: 0.12, execute: 0.3, default: 0.45, fake: 0.25 } as Record<TStyle, number>)[tStyle];
  const rotP = (s: PState) => {
    let p = baseRot + (ctGS - 10) * 0.02 - tUtil * 0.04 + (pos.get(s) === 'mid' ? 0.15 : 0);
    if (ctStyle === 'retake') p *= 0.3;
    if (ctStyle === 'aggressive' && pos.get(s) === 'mid') p += 0.2;
    return Math.max(0.03, Math.min(0.9, p));
  };
  const active = [...defenders];
  for (const s of [...pending]) if (rng.chance(rotP(s))) { active.push(s); pending.splice(pending.indexOf(s), 1); }

  let siteBonus = -TUNING.ctHold + Math.min(0.25, tUtil * 0.06);
  if (tStyle === 'execute') siteBonus += (tIgl - 10) * 0.015;
  if (tStyle === 'rush') siteBonus += initialDef <= 2 ? 0.15 : -0.15;

  while (tA().length) {
    const def = active.filter((s) => s.alive);
    if (!def.length) {
      // Rotação atrasada ainda pode chegar
      const late = pending.filter((s) => s.alive && rng.chance(rotP(s) * 0.5));
      if (!late.length) break;
      for (const s of late) { active.push(s); pending.splice(pending.indexOf(s), 1); }
      continue;
    }
    const tp = rng.weighted(tA(), (s) => ({ entry: 3.5, rifler: 2, support: 1.2, awp: 1.2, lurker: 0.6 })[s.p.role]);
    const cp = rng.weighted(def, (s) => (s.p.role === 'awp' ? 1.3 : 1));
    const numbers = Math.max(-0.3, Math.min(0.3, 0.08 * (tA().length - def.length)));
    sim.engage(tp, cp, siteBonus + numbers, tA(), def);
  }
  if (!tA().length) return result('CT', 'elimination');
  if (!ctA().length) return result('T', 'elimination');

  // --- Bomb plantado ---
  const planter = rng.weighted(tA(), (s) => (s.p.role === 'support' || s.p.role === 'entry' ? 1.5 : 1));
  sim.events.push({ kind: 'plant', player: planter.p.nick, site });

  // --- Fase 3: pós-plant / retake ---
  sim.phase = 'retake';
  const retakers = ctA();
  if (retakers.length <= tA().length - 2 && retakers.length <= 2 && rng.chance(0.55)) {
    sim.events.push({ kind: 'save', side: 'CT' });
    return result('T', 'bomb', true, planter);
  }
  const ctUtil = utilPower(retakers);
  let ppBonus = -TUNING.postPlantHold + Math.min(0.3, ctUtil * 0.07) + (ctStyle === 'retake' ? 0.15 : 0);
  let duels = 0;
  while (tA().length && ctA().length) {
    const cp = rng.pick(ctA());
    const tp = rng.pick(tA());
    const numbers = Math.max(-0.3, Math.min(0.3, 0.08 * (ctA().length - tA().length)));
    sim.engage(cp, tp, ppBonus + numbers, ctA(), tA());
    duels++;
  }
  if (!ctA().length) return result('T', 'elimination', true, planter);
  const hasKit = ctA().some((s) => s.kit);
  const pDefuse = (hasKit ? 0.94 : 0.78) - duels * 0.04;
  if (rng.chance(pDefuse)) {
    const d = rng.pick(ctA());
    sim.events.push({ kind: 'defuse', player: d.p.nick });
    return result('CT', 'defuse', true, planter);
  }
  sim.events.push({ kind: 'info', text: 'Sem tempo para o defuse' });
  return result('T', 'bomb', true, planter);
}
