import { pushNews } from './init';
import { avgOvr } from './sim';
import type { GameState, PlayerRec, TeamRec } from './types';
import { expectedWage, gameRng, money, ovr, value } from './util';

export const MAX_ROSTER = 7;
export const MIN_ROSTER = 5;

export interface Result {
  ok: boolean;
  msg: string;
}

/** Quanto o time dono pede pelo jogador. */
export function askingPrice(s: GameState, p: PlayerRec): number {
  if (!p.teamId) return 0;
  const team = s.teams[p.teamId];
  const starter = team.roster.indexOf(p.id) < 5;
  const v = value(p) * (starter ? 1.25 : 0.9);
  return Math.round(Math.min(v, p.contract?.buyout ?? v) / 5000) * 5000;
}

/** Salário que o jogador pede para assinar com o time do usuário. */
export function wageDemand(s: GameState, p: PlayerRec, teamId: string): number {
  const rep = s.teams[teamId].reputation;
  const cur = p.teamId ? s.teams[p.teamId].reputation : 40;
  const factor = 1 + Math.max(0, cur - rep) / 120 + (p.morale < 10 ? -0.05 : 0);
  return Math.round((expectedWage(p) * factor) / 500) * 500;
}

function moveToTeam(s: GameState, p: PlayerRec, to: TeamRec, wage: number, years: number) {
  if (p.teamId) {
    const from = s.teams[p.teamId];
    from.roster = from.roster.filter((id) => id !== p.id);
  }
  p.teamId = to.id;
  to.roster.push(p.id);
  p.contract = { wage, until: s.season + years - 1, buyout: Math.round((value(p) * 1.4) / 5000) * 5000 };
  p.morale = Math.min(20, p.morale + 2);
}

export function buyPlayer(s: GameState, playerId: string, fee: number, wage: number, years: number): Result {
  const p = s.players[playerId];
  const user = s.teams[s.userTeamId];
  if (!p || p.retired) return { ok: false, msg: 'Jogador indisponível.' };
  if (p.teamId === user.id) return { ok: false, msg: 'Ele já está no seu time.' };
  if (user.roster.length >= MAX_ROSTER) return { ok: false, msg: `Elenco cheio (máximo ${MAX_ROSTER}).` };
  const ask = askingPrice(s, p);
  if (fee > user.budget) return { ok: false, msg: 'Orçamento insuficiente para a proposta.' };
  if (p.teamId && fee < ask) {
    return { ok: false, msg: `${s.teams[p.teamId].name} recusou. Eles querem pelo menos ${money(ask)}.` };
  }
  const demand = wageDemand(s, p, user.id);
  if (wage < demand) return { ok: false, msg: `${p.nick} recusou o salário. Ele pede ${money(demand)}/mês.` };
  if (years < 1 || years > 3) return { ok: false, msg: 'Contrato deve ter de 1 a 3 anos.' };
  const from = p.teamId ? s.teams[p.teamId] : null;
  if (from) {
    from.budget += fee;
    user.budget -= fee;
    s.finances.push({ day: s.day, label: `Contratação · ${p.nick}`, amount: -fee });
  }
  moveToTeam(s, p, user, wage, years);
  pushNews(s, `${p.nick} é o novo reforço`, `${p.nick} assinou até ${p.contract!.until}${from ? `, vindo do ${from.name} por ${money(fee)}` : ' como agente livre'}. Salário: ${money(wage)}/mês.`, 'transfer');
  if (from) refill(s, from);
  return { ok: true, msg: `${p.nick} contratado!` };
}

export function renewContract(s: GameState, playerId: string, wage: number, years: number): Result {
  const p = s.players[playerId];
  if (p.teamId !== s.userTeamId || !p.contract) return { ok: false, msg: 'Jogador não está no seu time.' };
  const demand = Math.round(expectedWage(p) * (p.morale < 10 ? 1.15 : 1) / 500) * 500;
  if (wage < demand) return { ok: false, msg: `${p.nick} quer pelo menos ${money(demand)}/mês.` };
  p.contract = { wage, until: s.season + years, buyout: Math.round((value(p) * 1.4) / 5000) * 5000 };
  p.morale = Math.min(20, p.morale + 1);
  return { ok: true, msg: `${p.nick} renovou até ${p.contract.until}.` };
}

export function releasePlayer(s: GameState, playerId: string): Result {
  const p = s.players[playerId];
  const user = s.teams[s.userTeamId];
  if (p.teamId !== user.id) return { ok: false, msg: 'Jogador não está no seu time.' };
  if (user.roster.length <= MIN_ROSTER) return { ok: false, msg: `Você precisa de pelo menos ${MIN_ROSTER} jogadores.` };
  const months = Math.max(0, (p.contract!.until - s.season) * 12 + (12 - Math.floor((s.day % 365) / 30.4)));
  const cost = Math.round(months * p.contract!.wage * 0.5);
  user.budget -= cost;
  s.finances.push({ day: s.day, label: `Rescisão · ${p.nick}`, amount: -cost });
  user.roster = user.roster.filter((id) => id !== p.id);
  p.teamId = null;
  p.contract = null;
  p.morale = Math.max(1, p.morale - 3);
  pushNews(s, `${p.nick} deixa o time`, `Contrato rescindido. Custo: ${money(cost)}.`, 'transfer');
  return { ok: true, msg: `${p.nick} dispensado (custo ${money(cost)}).` };
}

export function respondOffer(s: GameState, offerId: number, accept: boolean): Result {
  const o = s.offers.find((x) => x.id === offerId);
  if (!o) return { ok: false, msg: 'Proposta não encontrada.' };
  s.offers = s.offers.filter((x) => x.id !== offerId);
  const p = s.players[o.playerId];
  const user = s.teams[s.userTeamId];
  if (!accept) {
    p.morale = Math.max(1, p.morale - 1);
    return { ok: true, msg: 'Proposta recusada.' };
  }
  if (user.roster.length <= MIN_ROSTER) return { ok: false, msg: `Você ficaria com menos de ${MIN_ROSTER} jogadores. Contrate alguém antes.` };
  const buyer = s.teams[o.fromTeam];
  if (buyer.budget < o.fee) return { ok: false, msg: `${buyer.name} não tem mais dinheiro para a proposta.` };
  buyer.budget -= o.fee;
  user.budget += o.fee;
  s.finances.push({ day: s.day, label: `Venda · ${p.nick}`, amount: o.fee });
  moveToTeam(s, p, buyer, Math.round(expectedWage(p) * 1.1), 2);
  pushNews(s, `${p.nick} vendido ao ${buyer.name}`, `Valor: ${money(o.fee)}.`, 'transfer');
  trimRoster(s, buyer);
  return { ok: true, msg: `${p.nick} vendido por ${money(o.fee)}.` };
}

// ---------------- IA ----------------

const freeAgents = (s: GameState) => Object.values(s.players).filter((p) => !p.teamId && !p.retired);

/** Completa o elenco de um time da IA com o melhor agente livre que cabe no orçamento. */
function refill(s: GameState, t: TeamRec) {
  while (t.roster.length < MIN_ROSTER) {
    const fa = freeAgents(s).filter((p) => expectedWage(p) * 12 < Math.max(t.budget, 200000)).sort((a, b) => ovr(b) - ovr(a))[0];
    if (!fa) break;
    moveToTeam(s, fa, t, expectedWage(fa), 2);
    pushNews(s, `${t.name} contrata ${fa.nick}`, `${fa.nick} chega como agente livre.`, 'transfer');
  }
}

/** Time da IA com mais de 6 jogadores dispensa o pior reserva. */
function trimRoster(s: GameState, t: TeamRec) {
  while (t.roster.length > 6) {
    const bench = t.roster.slice(5).map((id) => s.players[id]).sort((a, b) => ovr(a) - ovr(b))[0];
    t.roster = t.roster.filter((id) => id !== bench.id);
    bench.teamId = null;
    bench.contract = null;
  }
  sortAiRoster(s, t);
}

function sortAiRoster(s: GameState, t: TeamRec) {
  if (t.id === s.userTeamId) return;
  t.roster.sort((a, b) => ovr(s.players[b]) - ovr(s.players[a]));
  // Garante um AWPer entre os titulares, se houver
  const starters = t.roster.slice(0, 5);
  if (!starters.some((id) => s.players[id].role === 'awp')) {
    const awp = t.roster.slice(5).find((id) => s.players[id].role === 'awp');
    if (awp) {
      const worst = starters[starters.length - 1];
      t.roster = [...starters.slice(0, 4), awp, ...t.roster.filter((id) => id !== awp && !starters.includes(id)), worst];
    }
  }
}

export function ensureFullRosters(s: GameState) {
  for (const t of Object.values(s.teams)) {
    if (t.id === s.userTeamId) continue;
    refill(s, t);
    sortAiRoster(s, t);
  }
}

export function aiWeeklyTransfers(s: GameState) {
  const rng = gameRng(s);
  ensureFullRosters(s);
  for (const t of Object.values(s.teams)) {
    if (t.id === s.userTeamId || !rng.chance(0.04)) continue;
    // Tenta trocar o pior titular por um agente livre melhor
    const starters = t.roster.slice(0, 5).map((id) => s.players[id]);
    const worst = [...starters].sort((a, b) => ovr(a) - ovr(b))[0];
    const upgrade = freeAgents(s)
      .filter((p) => p.role === worst.role && ovr(p) > ovr(worst) + 0.8 && expectedWage(p) * 12 < t.budget * 0.5)
      .sort((a, b) => ovr(b) - ovr(a))[0];
    if (upgrade) {
      moveToTeam(s, upgrade, t, expectedWage(upgrade), 2);
      t.roster = t.roster.filter((id) => id !== worst.id);
      worst.teamId = null;
      worst.contract = null;
      sortAiRoster(s, t);
      pushNews(s, `${t.name} troca ${worst.nick} por ${upgrade.nick}`, `${upgrade.nick} chega como agente livre; ${worst.nick} deixa o time.`, 'transfer');
    }
  }
}

export function maybeIncomingOffer(s: GameState) {
  const rng = gameRng(s);
  if (!rng.chance(0.07)) return;
  const user = s.teams[s.userTeamId];
  const candidates = user.roster.map((id) => s.players[id]).filter((p) => ovr(p) >= 13);
  if (!candidates.length) return;
  const p = rng.pick(candidates);
  const buyers = Object.values(s.teams).filter((t) => t.id !== user.id && t.budget > value(p) && avgOvr(s, t) <= ovr(p) + 1);
  if (!buyers.length) return;
  const buyer = rng.pick(buyers);
  const fee = Math.round((value(p) * (0.85 + rng.next() * 0.5)) / 5000) * 5000;
  const id = Math.max(0, ...s.offers.map((o) => o.id)) + 1;
  s.offers.push({ id, playerId: p.id, fromTeam: buyer.id, fee, day: s.day });
  pushNews(s, `Proposta do ${buyer.name} por ${p.nick}`, `O ${buyer.name} oferece ${money(fee)} por ${p.nick}. Responda na tela de Mercado.`, 'transfer');
}
