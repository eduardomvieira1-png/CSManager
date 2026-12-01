import {
  ARMOR_FULL, ARMOR_VEST, DEFUSE_KIT, ECONOMY, NADE_COST, WEAPONS,
  cheapRifleFor, midPistolFor, rifleFor, smgFor,
} from './equipment';
import type { Rng } from './rng';
import type { PState, TeamState } from './state';
import type { BuyType, Side } from './types';

interface Kit {
  weapon: string;
  armor: 0 | 1 | 2;
  nades: number;
  kit: boolean;
}

/** Custo para um jogador chegar ao kit desejado, aproveitando o que já tem. */
function kitCost(s: PState, k: Kit): number {
  let c = 0;
  if (WEAPONS[s.weapon].power < WEAPONS[k.weapon].power) c += WEAPONS[k.weapon].price;
  if (k.armor > s.armor) c += k.armor === 2 ? (s.armor === 1 ? ARMOR_FULL - ARMOR_VEST : ARMOR_FULL) : ARMOR_VEST;
  c += Math.max(0, k.nades - s.nades) * NADE_COST;
  if (k.kit && !s.kit) c += DEFUSE_KIT;
  return c;
}

function applyKit(s: PState, k: Kit) {
  s.money -= kitCost(s, k);
  if (WEAPONS[s.weapon].power < WEAPONS[k.weapon].power) s.weapon = k.weapon;
  s.armor = Math.max(s.armor, k.armor) as 0 | 1 | 2;
  s.nades = Math.max(s.nades, k.nades);
  s.kit = s.kit || k.kit;
}

/** Kits de compra completa, do melhor ao pior (para rebaixar se faltar dinheiro). */
function fullKits(s: PState, side: Side, wantsKit: boolean): Kit[] {
  const util = s.p.role === 'support' ? 4 : 3;
  const kits: Kit[] = [];
  if (s.p.role === 'awp') kits.push({ weapon: 'awp', armor: 2, nades: 2, kit: false });
  kits.push(
    { weapon: rifleFor(side), armor: 2, nades: util, kit: wantsKit },
    { weapon: rifleFor(side), armor: 2, nades: 1, kit: false },
    { weapon: cheapRifleFor(side), armor: 2, nades: 1, kit: false },
    { weapon: smgFor(side), armor: 1, nades: 1, kit: false },
  );
  return kits;
}

function forceKits(side: Side): Kit[] {
  return [
    { weapon: cheapRifleFor(side), armor: 1, nades: 1, kit: false },
    { weapon: smgFor(side), armor: 1, nades: 1, kit: false },
    { weapon: midPistolFor(side), armor: 1, nades: 1, kit: false },
    { weapon: 'deagle', armor: 0, nades: 1, kit: false },
    { weapon: 'p250', armor: 0, nades: 0, kit: false },
  ];
}

/** Custo médio de uma compra completa do zero, para planejar o próximo round. */
function emptyFullCost(side: Side): number {
  return WEAPONS[rifleFor(side)].price + ARMOR_FULL + 3 * NADE_COST;
}

export interface BuyContext {
  isPistol: boolean;
  isLastOfHalf: boolean;
  oppScore: number;
  winScore: number;
  rng: Rng;
}

export function decideBuy(ts: TeamState, ctx: BuyContext): BuyType {
  if (ctx.isPistol) return 'pistol';
  const style = ts.team.tactics.economy;
  const pool = ts.ps.reduce((a, s) => a + s.money, 0);
  const avg = pool / 5;
  const need = ts.ps.reduce((a, s) => a + kitCost(s, fullKits(s, ts.side, false)[0]), 0);
  const fullThreshold = style === 'conservative' ? 1.0 : style === 'balanced' ? 0.92 : 0.82;
  if (pool >= need * fullThreshold) return 'full';

  const nextLoss = ECONOMY.lossBase + ECONOMY.lossStep * Math.min(ts.lossCount, ECONOMY.lossMaxSteps);
  const canFullNext = pool + 5 * nextLoss >= emptyFullCost(ts.side) * 5 * 0.95;
  const mustForce = ctx.isLastOfHalf || ctx.oppScore === ctx.winScore - 1;
  // Depois de ganhar o pistol, o time compra SMG/colete para manter a vantagem.
  if (ts.lastRoundWon && avg >= 2200) return 'force';

  switch (style) {
    case 'conservative':
      if ((mustForce && avg >= 1500) || (!canFullNext && avg >= 2600)) return 'force';
      break;
    case 'balanced':
      if (mustForce || (!canFullNext && avg >= 1800) || (avg >= 3200 && ctx.rng.chance(0.5))) return 'force';
      break;
    case 'aggressive':
      if (mustForce || avg >= 2000 || (!canFullNext && avg >= 1200)) return 'force';
      break;
  }
  return 'eco';
}

export function applyBuy(ts: TeamState, type: BuyType, rng: Rng) {
  const side = ts.side;
  if (type === 'pistol') {
    for (const s of ts.ps) {
      const r = rng.next();
      if (r < 0.55) applyKit(s, { weapon: s.weapon, armor: 1, nades: 0, kit: false });
      else if (side === 'CT' && r < 0.7) applyKit(s, { weapon: s.weapon, armor: 0, nades: 1, kit: true });
      else applyKit(s, { weapon: 'p250', armor: 0, nades: 1, kit: false });
    }
    return;
  }

  if (type === 'full') {
    const order = [...ts.ps].sort((a, b) => (a.p.role === 'awp' ? -1 : b.p.role === 'awp' ? 1 : 0));
    let kitsGiven = 0;
    // Plano inicial para cada jogador, depois "drops" de quem sobra dinheiro.
    for (const s of order) {
      const wantsKit = side === 'CT' && kitsGiven < 2 && (s.p.role === 'support' || s.p.isIgl);
      const kits = fullKits(s, side, wantsKit);
      for (const k of kits) {
        const cost = kitCost(s, k);
        if (s.money >= cost) {
          applyKit(s, k);
          if (k.kit) kitsGiven++;
          break;
        }
        // Tenta drop dos colegas que já compraram e têm sobra.
        const shortfall = cost - s.money;
        const donors = ts.ps.filter((d) => d !== s && d.money > 0).sort((a, b) => b.money - a.money);
        const spare = donors.reduce((a, d) => a + Math.max(0, d.money - reserveFor(d, ts, order, s)), 0);
        if (spare >= shortfall) {
          let left = shortfall;
          for (const d of donors) {
            const give = Math.min(left, Math.max(0, d.money - reserveFor(d, ts, order, s)));
            d.money -= give;
            s.money += give;
            left -= give;
            if (left <= 0) break;
          }
          applyKit(s, k);
          if (k.kit) kitsGiven++;
          break;
        }
      }
    }
    return;
  }

  if (type === 'force') {
    for (const s of ts.ps) {
      for (const k of forceKits(side)) {
        if (WEAPONS[s.weapon].power >= WEAPONS[k.weapon].power && s.armor >= k.armor) break;
        if (s.money >= kitCost(s, k)) {
          applyKit(s, k);
          break;
        }
      }
    }
    return;
  }

  // Eco: no máximo uma pistola barata para quem tem algum dinheiro sobrando.
  for (const s of ts.ps) {
    if (WEAPONS[s.weapon].cls === 'pistol' && s.money >= 1500 && rng.chance(0.35)) {
      applyKit(s, { weapon: 'p250', armor: 0, nades: 0, kit: false });
    }
  }
}

/** Quanto um doador precisa guardar para a própria compra (se ainda não comprou). */
function reserveFor(d: PState, ts: TeamState, order: PState[], receiver: PState): number {
  const dIdx = order.indexOf(d);
  const rIdx = order.indexOf(receiver);
  if (dIdx < rIdx) return 0; // já comprou
  return kitCost(d, fullKits(d, ts.side, false)[0]);
}

export function lossBonus(ts: TeamState): number {
  return ECONOMY.lossBase + ECONOMY.lossStep * Math.min(ts.lossCount, ECONOMY.lossMaxSteps);
}
