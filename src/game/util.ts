import { Rng } from '../engine/rng';
import type { Attributes, Player } from '../engine/types';
import type { GameState, PlayerRec } from './types';

/** Dia 0 = 1º de janeiro de 2027. */
export const START_YEAR = 2027;
const EPOCH = Date.UTC(START_YEAR, 0, 1);

export function dateOf(day: number): Date {
  return new Date(EPOCH + day * 86400000);
}
export function fmtDate(day: number): string {
  return dateOf(day).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export function fmtShort(day: number): string {
  return dateOf(day).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}
export const weekday = (day: number) => dateOf(day).getUTCDay();
export const yearOf = (day: number) => dateOf(day).getUTCFullYear();
export const dayOfYear = (year: number, month: number, date: number) => Math.round((Date.UTC(year, month, date) - EPOCH) / 86400000);

export function money(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)}k`;
  return `${sign}$${Math.round(a)}`;
}

/** RNG persistente do jogo: cada chamada cria um gerador novo a partir de seed + contador. */
export function gameRng(s: GameState): Rng {
  s.rngCounter++;
  return new Rng((s.seed * 31 + s.rngCounter * 2654435761) >>> 0);
}

/** Nível geral (1–20), considerando a função do jogador. */
export function ovr(p: Player): number {
  const a = p.attrs;
  const mech = p.role === 'awp' ? a.awp * 0.3 + a.aim * 0.15 + a.reflexes * 0.15 : a.aim * 0.25 + a.reflexes * 0.15 + a.spray * 0.2;
  const brain = a.positioning * 0.12 + a.gameSense * 0.12 + a.utility * 0.06 + a.clutch * 0.04 + a.teamwork * 0.03 + a.consistency * 0.03;
  let v = mech + brain;
  if (p.isIgl) v = v * 0.75 + a.leadership * 0.25;
  return v;
}

export function value(p: PlayerRec): number {
  const o = ovr(p);
  const agePot = Math.max(0, p.potential - o) * Math.max(0, 25 - p.age) * 0.04;
  const ageMult = p.age >= 31 ? 0.6 : p.age >= 28 ? 0.85 : 1;
  const base = Math.pow(Math.max(1, o + agePot - 6), 3.2) * 360 * ageMult;
  return Math.round(base / 5000) * 5000;
}

/** Salário mensal que o jogador espera. */
export function expectedWage(p: PlayerRec): number {
  const o = ovr(p);
  return Math.max(1500, Math.round((Math.pow(Math.max(1, o - 5), 2.6) * 55) / 500) * 500);
}

export function starRating(o: number): number {
  return Math.max(0.5, Math.min(5, Math.round(((o - 7) / 11) * 10) / 2));
}

export const ATTR_LABELS: Record<keyof Attributes, string> = {
  aim: 'Mira',
  reflexes: 'Reflexo',
  spray: 'Spray',
  awp: 'AWP',
  positioning: 'Posicionamento',
  utility: 'Utilitária',
  gameSense: 'Leitura de jogo',
  communication: 'Comunicação',
  leadership: 'Liderança',
  clutch: 'Clutch',
  teamwork: 'Trabalho em equipe',
  consistency: 'Consistência',
  composure: 'Frieza',
};
export const HIDDEN_ATTRS: (keyof Attributes)[] = ['consistency', 'composure'];
export const ROLE_LABELS = { awp: 'AWPer', entry: 'Entry', rifler: 'Rifler', lurker: 'Lurker', support: 'Suporte' } as const;

const SYL = ['ka', 'ze', 'ro', 'vi', 'nn', 'lu', 'xo', 'ma', 'ti', 'zy', 'ko', 'ra', 'el', 'do', 'fy', 'qu', 'sh', 'ny', 'ba', 'ix', 'tr', 'ox', 'gr', 'ul', 'pe'];
export function randomNick(rng: Rng, taken: Set<string>): string {
  for (;;) {
    let n = '';
    const len = rng.int(2, 3);
    for (let i = 0; i < len; i++) n += rng.pick(SYL);
    if (rng.chance(0.3)) n += rng.int(1, 99);
    if (rng.chance(0.4)) n = n[0].toUpperCase() + n.slice(1);
    if (!taken.has(n.toLowerCase())) {
      taken.add(n.toLowerCase());
      return n;
    }
  }
}
export const COUNTRIES = ['BR', 'BR', 'BR', 'RU', 'UA', 'DK', 'FR', 'PL', 'SE', 'FI', 'US', 'CA', 'AR', 'TR', 'IL', 'MN', 'KZ', 'DE', 'PT', 'CL'];

export function blankCareer() {
  return { maps: 0, rounds: 0, kills: 0, deaths: 0, damage: 0, ratingSum: 0 };
}

export const clamp20 = (x: number) => Math.max(1, Math.min(20, x));
