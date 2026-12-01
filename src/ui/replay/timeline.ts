import { hashString } from '../../engine/rng';
import type { MapName, RoundEvent, RoundSummary, Side } from '../../engine/types';
import { LAYOUTS, type Pt } from './maps2d';

export interface KF {
  t: number;
  p: Pt;
}

export interface Actor {
  nick: string;
  side: Side;
  teamIdx: 0 | 1;
  kfs: KF[];
  deathAt: number | null;
}

export interface TimedEvent {
  t: number;
  ev: RoundEvent;
}

export interface RoundTimeline {
  actors: Actor[];
  events: TimedEvent[];
  plantAt: number | null;
  bombPos: Pt | null;
  end: number;
}

/** Fases do round (em segundos de replay, velocidade 1x). */
const BUY_END = 1.2;
const EARLY = [2.6, 5.4] as const;
const SITE = [6.4, 9.2] as const;
const RETAKE = [10.4, 12.8] as const;

function jitter(nick: string, salt: string, amount = 22): Pt {
  const h = hashString(nick + salt);
  return [((h % 1000) / 1000 - 0.5) * 2 * amount, (((h >> 10) % 1000) / 1000 - 0.5) * 2 * amount];
}
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Keyframes ao longo de uma rota, com tempo proporcional à distância. */
function along(route: Pt[], t0: number, t1: number, off: Pt): KF[] {
  const pts = route.map((p) => add(p, off));
  const lens = pts.slice(1).map((p, i) => dist(pts[i], p));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const out: KF[] = [{ t: t0, p: pts[0] }];
  let acc = 0;
  lens.forEach((l, i) => {
    acc += l;
    out.push({ t: t0 + ((t1 - t0) * acc) / total, p: pts[i + 1] });
  });
  return out;
}

export function posAt(a: Actor, t: number): Pt {
  const tt = a.deathAt !== null ? Math.min(t, a.deathAt) : t;
  const k = a.kfs;
  if (tt <= k[0].t) return k[0].p;
  for (let i = 1; i < k.length; i++) {
    if (tt <= k[i].t) {
      const f = (tt - k[i - 1].t) / Math.max(0.001, k[i].t - k[i - 1].t);
      return [k[i - 1].p[0] + (k[i].p[0] - k[i - 1].p[0]) * f, k[i - 1].p[1] + (k[i].p[1] - k[i - 1].p[1]) * f];
    }
  }
  return k[k.length - 1].p;
}

export function buildTimeline(map: MapName, r: RoundSummary, teamNicks: [string[], string[]]): RoundTimeline {
  const L = LAYOUTS[map];
  const site = r.site;
  const other = site === 'A' ? 'B' : 'A';
  const tRoute = (s: 'A' | 'B') => (s === 'A' ? L.tA : L.tB);
  const ctRoute = (p: 'A' | 'B' | 'mid') => (p === 'A' ? L.ctA : p === 'B' ? L.ctB : L.ctMid);
  const sitePt = site === 'A' ? L.A : L.B;

  // Tempo de cada evento
  const events: TimedEvent[] = [];
  const byPhase = { early: [] as RoundEvent[], site: [] as RoundEvent[], retake: [] as RoundEvent[] };
  let plantEv: RoundEvent | undefined;
  for (const e of r.events) {
    if (e.kind === 'kill') byPhase[e.phase].push(e);
    else if (e.kind === 'plant') plantEv = e;
  }
  const spread = (list: RoundEvent[], [a, b]: readonly [number, number]) => {
    let last = a - 0.6;
    list.forEach((e, i) => {
      const base = list.length === 1 ? (a + b) / 2 : a + ((b - a) * i) / (list.length - 1);
      const t = e.kind === 'kill' && e.trade ? last + 0.35 : Math.max(base, last + 0.3);
      events.push({ t, ev: e });
      last = t;
    });
  };
  spread(byPhase.early, EARLY);
  spread(byPhase.site, SITE);
  const plantAt = plantEv ? Math.max(SITE[1] + 0.6, (events.at(-1)?.t ?? 0) + 0.5) : null;
  if (plantEv && plantAt !== null) events.push({ t: plantAt, ev: plantEv });
  spread(byPhase.retake, plantAt !== null ? [plantAt + 1.2, plantAt + 3.6] : RETAKE);
  let end = (events.at(-1)?.t ?? EARLY[1]) + 1;
  for (const e of r.events) {
    if (e.kind === 'defuse' || e.kind === 'save' || e.kind === 'info') {
      end += 0.8;
      events.push({ t: end - 0.4, ev: e });
    }
  }
  if (plantAt !== null && r.reason === 'bomb') end = Math.max(end, plantAt + 4.5);
  events.sort((a, b) => a.t - b.t);

  const deathAt = new Map<string, number>();
  const deathPhase = new Map<string, string>();
  for (const te of events) {
    if (te.ev.kind === 'kill') {
      deathAt.set(te.ev.victim, te.t);
      deathPhase.set(te.ev.victim, te.ev.phase);
    }
  }

  const actors: Actor[] = [];
  teamNicks.forEach((nicks, idx) => {
    for (const nick of nicks) {
      const side = r.sides[nick] ?? 'T';
      const off = jitter(nick, map);
      let kfs: KF[];
      if (side === 'T') {
        const h = hashString(nick + r.number);
        // Um jogador costuma ir pelo meio, um pelo outro bomb, o resto vai para o bomb alvo
        const lane = h % 5 === 0 ? 'mid' : h % 5 === 1 ? 'other' : 'main';
        const early = lane === 'mid' ? L.tMid : tRoute(lane === 'other' ? other : site);
        const approachIdx = Math.max(1, early.length - 2);
        kfs = along(early.slice(0, approachIdx + 1), BUY_END, EARLY[1], off);
        const from = kfs[kfs.length - 1].p;
        const target = tRoute(site);
        const spot = add(sitePt, jitter(nick, 'site' + r.number, 60));
        kfs.push(...along([from, add(target[target.length - 2], off), spot], SITE[0] - 0.4, SITE[1], [0, 0]).slice(1));
      } else {
        const pos = r.ctPos[nick] ?? 'mid';
        kfs = along(ctRoute(pos), BUY_END, EARLY[0], [0, 0]);
        kfs[kfs.length - 1] = { t: EARLY[0], p: add(kfs[kfs.length - 1].p, jitter(nick, 'hold' + r.number, 50)) };
        const d = deathAt.get(nick);
        const isAtSite = pos === site;
        const dyingInSite = d !== undefined && deathPhase.get(nick) === 'site';
        if (!isAtSite && (dyingInSite || plantAt !== null)) {
          const start = dyingInSite ? SITE[0] - 0.8 : (plantAt ?? SITE[1]) + 0.2;
          const arrive = dyingInSite ? Math.max(start + 0.4, d! - 0.1) : start + 1.8;
          kfs.push({ t: start, p: kfs[kfs.length - 1].p }, { t: arrive, p: add(sitePt, jitter(nick, 'rt' + r.number, 75)) });
        }
      }
      actors.push({ nick, side, teamIdx: idx as 0 | 1, kfs, deathAt: deathAt.get(nick) ?? null });
    }
  });

  let bombPos: Pt | null = null;
  if (plantEv && plantEv.kind === 'plant' && plantAt !== null) {
    const planter = actors.find((a) => a.nick === plantEv.player);
    bombPos = planter ? posAt(planter, plantAt) : sitePt;
  }
  return { actors, events, plantAt, bombPos, end };
}
