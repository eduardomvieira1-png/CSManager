import type { MapName, Side } from './types';

export type WeaponClass = 'pistol' | 'smg' | 'rifle' | 'sniper';

export interface Weapon {
  id: string;
  name: string;
  price: number;
  /** Poder relativo num duelo (AK-47 = 1.0). */
  power: number;
  killReward: number;
  cls: WeaponClass;
  side: Side | 'both';
}

const W = (id: string, name: string, price: number, power: number, killReward: number, cls: WeaponClass, side: Side | 'both'): Weapon => ({
  id, name, price, power, killReward, cls, side,
});

export const WEAPONS: Record<string, Weapon> = {
  glock: W('glock', 'Glock-18', 0, 0.63, 300, 'pistol', 'T'),
  usp: W('usp', 'USP-S', 0, 0.62, 300, 'pistol', 'CT'),
  p250: W('p250', 'P250', 300, 0.68, 300, 'pistol', 'both'),
  tec9: W('tec9', 'Tec-9', 500, 0.72, 300, 'pistol', 'T'),
  fiveseven: W('fiveseven', 'Five-SeveN', 500, 0.72, 300, 'pistol', 'CT'),
  deagle: W('deagle', 'Desert Eagle', 700, 0.76, 300, 'pistol', 'both'),
  mac10: W('mac10', 'MAC-10', 1050, 0.76, 600, 'smg', 'T'),
  mp9: W('mp9', 'MP9', 1250, 0.78, 600, 'smg', 'CT'),
  galil: W('galil', 'Galil AR', 1800, 0.87, 300, 'rifle', 'T'),
  famas: W('famas', 'FAMAS', 2050, 0.87, 300, 'rifle', 'CT'),
  ak47: W('ak47', 'AK-47', 2700, 1.0, 300, 'rifle', 'T'),
  m4a1s: W('m4a1s', 'M4A1-S', 2900, 0.97, 300, 'rifle', 'CT'),
  awp: W('awp', 'AWP', 4750, 1.12, 100, 'sniper', 'both'),
};

export const defaultPistol = (side: Side) => (side === 'T' ? 'glock' : 'usp');
export const rifleFor = (side: Side) => (side === 'T' ? 'ak47' : 'm4a1s');
export const cheapRifleFor = (side: Side) => (side === 'T' ? 'galil' : 'famas');
export const smgFor = (side: Side) => (side === 'T' ? 'mac10' : 'mp9');
export const midPistolFor = (side: Side) => (side === 'T' ? 'tec9' : 'fiveseven');

export const ARMOR_VEST = 650;
export const ARMOR_FULL = 1000;
export const DEFUSE_KIT = 400;
export const NADE_COST = 300;

export const ECONOMY = {
  startMoney: 800,
  otStartMoney: 12500,
  maxMoney: 16000,
  winElimination: 3250,
  winBomb: 3500,
  winDefuse: 3500,
  winTime: 3250,
  lossBase: 1400,
  lossStep: 500,
  lossMaxSteps: 4,
  plantBonusTeam: 800,
  plantBonusPlayer: 300,
} as const;

/**
 * Viés de lado por mapa, aplicado a cada duelo como vantagem para o CT
 * (em unidades de logit). Positivo = mapa CT-sided.
 */
export const MAP_CT_BIAS: Record<MapName, number> = {
  Ancient: 0.06,
  Anubis: -0.06,
  Dust2: -0.02,
  Inferno: 0.03,
  Mirage: 0.0,
  Nuke: 0.1,
  Train: 0.08,
};
