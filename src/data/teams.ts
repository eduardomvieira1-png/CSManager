/**
 * Base inicial de times reais.
 *
 * ATENÇÃO: elencos aproximados (conhecimento até meados de 2026) e atributos
 * ESTIMADOS a partir de reputação/estatísticas públicas. Tudo aqui é editável e
 * deve ser revisado. Nada foi extraído da HLTV.
 */
import { Rng, hashString } from '../engine/rng';
import {
  MAP_POOL, type Attributes, type MapName, type Player, type Role, type Tactics, type Team,
} from '../engine/types';

type Over = Partial<Attributes> & { potential?: number };
/** [nick, país, idade, função, nível geral 1–20, é IGL?, ajustes] */
type P = [string, string, number, Role, number, boolean?, Over?];

const ROLE_OFFSETS: Record<Role, Partial<Attributes>> = {
  awp: { awp: 4, reflexes: 1, positioning: 1, spray: -2, utility: -2, teamwork: -1 },
  entry: { aim: 1, reflexes: 2, spray: 1, positioning: -1, utility: -1, clutch: -1 },
  rifler: { aim: 1, spray: 2, reflexes: 1, awp: -4 },
  lurker: { positioning: 2, gameSense: 2, clutch: 2, teamwork: -1, awp: -4 },
  support: { utility: 3, teamwork: 3, communication: 2, aim: -2, reflexes: -2, awp: -5 },
};
const IGL_OFFSETS: Partial<Attributes> = { gameSense: 3, communication: 3, utility: 1, aim: -1, reflexes: -1, spray: -1 };

const clamp = (x: number) => Math.max(1, Math.min(20, Math.round(x)));

export function makePlayer(teamId: string, [nick, country, age, role, ovr, igl = false, over = {}]: P): Player {
  const rng = new Rng(hashString(nick));
  const n = () => rng.normal() * 1.2;
  const off = { ...ROLE_OFFSETS[role] };
  const attrs = {} as Attributes;
  const keys: (keyof Attributes)[] = [
    'aim', 'reflexes', 'spray', 'awp', 'positioning', 'utility', 'gameSense',
    'communication', 'leadership', 'clutch', 'teamwork', 'consistency', 'composure',
  ];
  for (const k of keys) {
    let base = ovr + (off[k] ?? 0) + (igl ? IGL_OFFSETS[k] ?? 0 : 0) + n();
    if (k === 'awp' && role !== 'awp') base = ovr - 6 + n();
    if (k === 'leadership') base = igl ? ovr + 2 + n() : 7 + n() * 2;
    attrs[k] = clamp(base);
  }
  Object.assign(attrs, Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'potential')));
  const potential = over.potential ?? clamp(ovr + Math.max(0, 24 - age) * 0.6 + n());
  return { id: `${teamId}:${nick.toLowerCase()}`, nick, country, age, role, isIgl: igl, attrs, potential };
}

const tactics = (economy: Tactics['economy'], aggression: number, t: [number, number, number, number], ct: [number, number, number, number]): Tactics => ({
  economy,
  aggression,
  base: {
    t: { default: t[0], execute: t[1], rush: t[2], fake: t[3] },
    ct: { standard: ct[0], stack: ct[1], aggressive: ct[2], retake: ct[3] },
  },
});

/** mapSkill: base 12, com ajustes por mapa. */
const maps = (adj: Partial<Record<MapName, number>>): Record<MapName, number> =>
  Object.fromEntries(MAP_POOL.map((m) => [m, 12 + (adj[m] ?? 0)])) as Record<MapName, number>;

interface TeamDef {
  id: string; name: string; tag: string; country: string;
  players: P[]; maps: Partial<Record<MapName, number>>; tactics: Tactics;
}

const DEFS: TeamDef[] = [
  {
    id: 'vitality', name: 'Team Vitality', tag: 'VIT', country: 'FR',
    players: [
      ['apEX', 'FR', 33, 'entry', 13, true, { leadership: 18, composure: 18 }],
      ['ZywOo', 'FR', 26, 'awp', 19, false, { awp: 20, clutch: 19, consistency: 19, composure: 18 }],
      ['ropz', 'EE', 26, 'lurker', 17, false, { positioning: 19, consistency: 18 }],
      ['flameZ', 'IL', 22, 'entry', 15],
      ['mezii', 'GB', 27, 'support', 14],
    ],
    maps: { Inferno: 3, Nuke: 3, Dust2: 2, Mirage: 1, Anubis: -1 },
    tactics: tactics('balanced', 0.55, [4, 3, 1, 1], [4, 2, 2, 1]),
  },
  {
    id: 'spirit', name: 'Team Spirit', tag: 'SPR', country: 'RU',
    players: [
      ['chopper', 'RU', 28, 'support', 12, true, { leadership: 17 }],
      ['donk', 'RU', 19, 'entry', 19, false, { aim: 20, reflexes: 20, spray: 20, composure: 16, potential: 20 }],
      ['sh1ro', 'RU', 24, 'awp', 17, false, { positioning: 19, consistency: 18, awp: 19 }],
      ['zont1x', 'UA', 22, 'rifler', 14],
      ['zweih', 'RU', 19, 'lurker', 14],
    ],
    maps: { Dust2: 3, Mirage: 2, Ancient: 1, Train: -2 },
    tactics: tactics('aggressive', 0.75, [3, 3, 2, 1], [3, 2, 3, 1]),
  },
  {
    id: 'mouz', name: 'MOUZ', tag: 'MOUZ', country: 'EU',
    players: [
      ['Brollan', 'SE', 23, 'rifler', 14, true, { leadership: 15 }],
      ['torzsi', 'HU', 23, 'awp', 15],
      ['Jimpphat', 'FI', 19, 'lurker', 15, false, { potential: 18 }],
      ['xertioN', 'IL', 21, 'entry', 15],
      ['Spinx', 'IL', 25, 'rifler', 15],
    ],
    maps: { Ancient: 2, Mirage: 2, Inferno: 1, Train: 1, Dust2: -1 },
    tactics: tactics('balanced', 0.5, [4, 3, 1, 1], [4, 2, 2, 1]),
  },
  {
    id: 'mongolz', name: 'The MongolZ', tag: 'MGLZ', country: 'MN',
    players: [
      ['bLitz', 'MN', 23, 'support', 13, true, { leadership: 16 }],
      ['Techno4K', 'MN', 21, 'rifler', 15],
      ['910', 'MN', 21, 'awp', 15],
      ['mzinho', 'MN', 19, 'entry', 15, false, { potential: 18 }],
      ['Senzu', 'MN', 20, 'lurker', 15, false, { potential: 18 }],
    ],
    maps: { Mirage: 2, Ancient: 2, Anubis: 2, Dust2: 1, Train: -2, Nuke: -1 },
    tactics: tactics('aggressive', 0.7, [3, 3, 2, 1], [3, 1, 3, 1]),
  },
  {
    id: 'faze', name: 'FaZe Clan', tag: 'FaZe', country: 'EU',
    players: [
      ['karrigan', 'DK', 36, 'support', 10, true, { leadership: 20, composure: 18 }],
      ['rain', 'NO', 31, 'entry', 14],
      ['broky', 'LV', 24, 'awp', 15],
      ['frozen', 'SK', 23, 'rifler', 15],
      ['EliGE', 'US', 28, 'rifler', 15],
    ],
    maps: { Ancient: 1, Nuke: 2, Inferno: 1, Mirage: -1 },
    tactics: tactics('balanced', 0.5, [4, 2, 1, 2], [3, 3, 1, 2]),
  },
  {
    id: 'navi', name: 'Natus Vincere', tag: 'NAVI', country: 'UA',
    players: [
      ['Aleksib', 'FI', 28, 'support', 11, true, { leadership: 18 }],
      ['iM', 'RO', 23, 'entry', 15],
      ['b1t', 'UA', 22, 'rifler', 15, false, { aim: 18 }],
      ['w0nderful', 'UA', 20, 'awp', 16, false, { potential: 18 }],
      ['makazze', 'XK', 18, 'lurker', 14, false, { potential: 18 }],
    ],
    maps: { Nuke: 2, Ancient: 2, Train: 1, Dust2: 1, Inferno: -1 },
    tactics: tactics('conservative', 0.35, [5, 2, 1, 1], [4, 2, 1, 2]),
  },
  {
    id: 'g2', name: 'G2 Esports', tag: 'G2', country: 'EU',
    players: [
      ['huNter-', 'BA', 30, 'rifler', 14, true, { leadership: 15 }],
      ['malbsMd', 'GT', 22, 'entry', 15],
      ['SunPayus', 'ES', 26, 'awp', 15],
      ['HeavyGod', 'IL', 22, 'rifler', 15],
      ['MATYS', 'SK', 19, 'support', 13, false, { potential: 17 }],
    ],
    maps: { Anubis: 1, Dust2: 2, Mirage: 1, Nuke: -1 },
    tactics: tactics('balanced', 0.55, [3, 3, 2, 1], [4, 2, 2, 1]),
  },
  {
    id: 'falcons', name: 'Team Falcons', tag: 'FLC', country: 'SA',
    players: [
      ['NiKo', 'BA', 29, 'rifler', 17, false, { aim: 19, composure: 13 }],
      ['m0NESY', 'RU', 21, 'awp', 18, false, { awp: 20, reflexes: 20, potential: 20 }],
      ['kyxsan', 'MK', 25, 'support', 12, true, { leadership: 15 }],
      ['TeSeS', 'DK', 25, 'rifler', 14],
      ['kyousuke', 'RU', 18, 'entry', 15, false, { potential: 19 }],
    ],
    maps: { Inferno: 2, Mirage: 2, Dust2: 1, Train: -2 },
    tactics: tactics('balanced', 0.6, [3, 3, 2, 1], [3, 2, 3, 1]),
  },
  {
    id: 'aurora', name: 'Aurora', tag: 'AUR', country: 'TR',
    players: [
      ['MAJ3R', 'TR', 34, 'support', 10, true, { leadership: 17 }],
      ['XANTARES', 'TR', 30, 'entry', 16, false, { aim: 18 }],
      ['woxic', 'TR', 27, 'awp', 15],
      ['Wicadia', 'TR', 20, 'rifler', 15, false, { potential: 18 }],
      ['jottAAA', 'TR', 20, 'lurker', 14],
    ],
    maps: { Anubis: 2, Ancient: 1, Mirage: 1, Nuke: -2 },
    tactics: tactics('aggressive', 0.65, [3, 2, 2, 1], [3, 1, 3, 1]),
  },
  {
    id: 'liquid', name: 'Team Liquid', tag: 'TL', country: 'NA',
    players: [
      ['siuhy', 'PL', 24, 'support', 12, true, { leadership: 15 }],
      ['NAF', 'CA', 28, 'lurker', 15, false, { clutch: 17 }],
      ['Twistzz', 'CA', 27, 'rifler', 15],
      ['ultimate', 'PL', 23, 'awp', 14],
      ['NertZ', 'IL', 23, 'entry', 15],
    ],
    maps: { Nuke: 1, Inferno: 1, Ancient: 1, Anubis: -1 },
    tactics: tactics('balanced', 0.5, [4, 2, 1, 2], [4, 2, 1, 2]),
  },
  {
    id: 'furia', name: 'FURIA', tag: 'FUR', country: 'BR',
    players: [
      ['FalleN', 'BR', 35, 'awp', 12, true, { leadership: 17, awp: 15 }],
      ['yuurih', 'BR', 26, 'rifler', 15],
      ['KSCERATO', 'BR', 26, 'rifler', 16, false, { consistency: 17 }],
      ['molodoy', 'KZ', 20, 'awp', 15, false, { potential: 18 }],
      ['YEKINDAR', 'LV', 26, 'entry', 15],
    ],
    maps: { Mirage: 2, Inferno: 1, Nuke: 1, Train: 1, Anubis: -1 },
    tactics: tactics('aggressive', 0.7, [3, 3, 2, 1], [3, 2, 3, 1]),
  },
  {
    id: 'pain', name: 'paiN Gaming', tag: 'paiN', country: 'BR',
    players: [
      ['biguzera', 'BR', 27, 'support', 12, true, { leadership: 16 }],
      ['nqz', 'BR', 20, 'awp', 15, false, { potential: 18 }],
      ['dav1deuS', 'CL', 23, 'rifler', 14],
      ['snow', 'BR', 20, 'entry', 14],
      ['dgt', 'UY', 23, 'lurker', 13],
    ],
    maps: { Mirage: 2, Anubis: 1, Ancient: 1, Train: -2 },
    tactics: tactics('balanced', 0.55, [3, 3, 1, 2], [3, 2, 2, 1]),
  },
  {
    id: 'mibr', name: 'MIBR', tag: 'MIBR', country: 'BR',
    players: [
      ['exit', 'BR', 28, 'support', 11, true, { leadership: 14 }],
      ['brnz4n', 'BR', 26, 'rifler', 13],
      ['insani', 'BR', 21, 'entry', 14, false, { potential: 17 }],
      ['saffee', 'BR', 29, 'awp', 14],
      ['Lucaozy', 'BR', 25, 'lurker', 13],
    ],
    maps: { Inferno: 1, Mirage: 1, Nuke: -1 },
    tactics: tactics('aggressive', 0.6, [3, 2, 2, 1], [3, 2, 2, 1]),
  },
  {
    id: 'legacy', name: 'Legacy', tag: 'LGC', country: 'BR',
    players: [
      ['latto', 'BR', 22, 'rifler', 13, true, { leadership: 13 }],
      ['dumau', 'BR', 21, 'rifler', 15, false, { potential: 18 }],
      ['n1ssim', 'BR', 22, 'awp', 13],
      ['lux', 'BR', 24, 'entry', 13],
      ['saadzin', 'BR', 21, 'support', 12],
    ],
    maps: { Anubis: 1, Ancient: 1, Dust2: -1 },
    tactics: tactics('aggressive', 0.65, [3, 2, 2, 1], [3, 2, 2, 1]),
  },
  {
    id: '3dmax', name: '3DMAX', tag: '3DM', country: 'FR',
    players: [
      ['Maka', 'FR', 27, 'support', 11, true, { leadership: 15 }],
      ['Lucky', 'FR', 24, 'entry', 14],
      ['Ex3rcice', 'FR', 25, 'rifler', 14],
      ['Graviti', 'FR', 21, 'awp', 14],
      ['bodyy', 'FR', 28, 'lurker', 13],
    ],
    maps: { Nuke: 2, Inferno: 1, Mirage: -1 },
    tactics: tactics('conservative', 0.4, [5, 2, 1, 1], [4, 2, 1, 2]),
  },
  {
    id: 'vp', name: 'Virtus.pro', tag: 'VP', country: 'RU',
    players: [
      ['FL4MUS', 'RU', 21, 'support', 12, true, { leadership: 13 }],
      ['fame', 'RU', 21, 'lurker', 15],
      ['ICY', 'KZ', 20, 'awp', 14],
      ['electroNic', 'RU', 27, 'rifler', 14],
      ['perfecto', 'RU', 26, 'support', 12],
    ],
    maps: { Ancient: 1, Train: 1, Anubis: 1, Dust2: -1 },
    tactics: tactics('balanced', 0.5, [4, 2, 1, 2], [4, 2, 1, 2]),
  },
];

export const TEAMS: Team[] = DEFS.map((d) => ({
  id: d.id,
  name: d.name,
  tag: d.tag,
  country: d.country,
  players: d.players.map((p) => makePlayer(d.id, p)),
  mapSkill: maps(d.maps),
  tactics: d.tactics,
}));

export const teamById = (id: string) => {
  const t = TEAMS.find((x) => x.id === id);
  if (!t) throw new Error(`Time não encontrado: ${id}`);
  return t;
};

/** Nível médio do time (para comparar favoritos nas calibrações). */
export const teamOvr = (t: Team) => {
  const a = t.players.map((p) => p.attrs);
  const s = (k: keyof Attributes) => a.reduce((x, y) => x + y[k], 0) / a.length;
  return s('aim') * 0.3 + s('reflexes') * 0.2 + s('spray') * 0.15 + s('positioning') * 0.15 + s('gameSense') * 0.1 + s('utility') * 0.1;
};
