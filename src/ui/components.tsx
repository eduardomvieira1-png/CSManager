import { useState, type ReactNode } from 'react';
import { hashString } from '../engine/rng';
import type { Attributes } from '../engine/types';
import { askingPrice, buyPlayer, releasePlayer, renewContract, wageDemand } from '../game/transfers';
import type { GameState, PlayerRec } from '../game/types';
import {
  ATTR_LABELS, HIDDEN_ATTRS, ROLE_LABELS, expectedWage, fmtShort, money, ovr, starRating, value,
} from '../game/util';
import { mutate } from './store';

export function TeamTag({ s, id, full }: { s: GameState; id: string | null; full?: boolean }) {
  if (!id) return <span className="muted">Agente livre</span>;
  const t = s.teams[id];
  return (
    <span className="teamtag">
      <i style={{ background: t.color }} />
      {full ? t.name : t.tag}
    </span>
  );
}

export function Stars({ v }: { v: number }) {
  const r = starRating(v);
  const full = Math.floor(r);
  return (
    <span className="stars" title={`Nível ${v.toFixed(1)}`}>
      {'★'.repeat(full)}{r % 1 ? '½' : ''}<span style={{ color: '#3a414b' }}>{'★'.repeat(5 - Math.ceil(r))}</span>
    </span>
  );
}

export const knows = (s: GameState, p: PlayerRec) => p.teamId === s.userTeamId || !!s.scouted[p.id];

/** Valor estimado (com erro) para jogadores não observados. */
function est(p: PlayerRec, key: string, v: number): [number, number] {
  const n = ((hashString(p.id + key) % 1000) / 1000 - 0.5) * 4;
  const e = Math.round(v + n);
  return [Math.max(1, e - 2), Math.min(20, e + 2)];
}

export function ovrText(s: GameState, p: PlayerRec): string {
  if (knows(s, p)) return ovr(p).toFixed(1);
  const [a, b] = est(p, 'ovr', ovr(p));
  return `${a}–${b}`;
}

export function OvrCell({ s, p }: { s: GameState; p: PlayerRec }) {
  return knows(s, p) ? <Stars v={ovr(p)} /> : <span className="muted" title="Observe o jogador para saber o nível exato">{ovrText(s, p)}</span>;
}

const cls = (v: number) => (v >= 15 ? 'hi' : v >= 10 ? 'mid' : 'lo');

function AttrRow({ s, p, k }: { s: GameState; p: PlayerRec; k: keyof Attributes }) {
  const v = p.attrs[k];
  const known = knows(s, p);
  const hidden = HIDDEN_ATTRS.includes(k) && p.teamId !== s.userTeamId;
  const prev = p.prevAttrs?.[k] ?? v;
  const delta = v - prev;
  let txt: ReactNode;
  if (hidden) txt = <span className="muted">?</span>;
  else if (known) {
    txt = (
      <span className={`v ${cls(v)}`}>
        {Math.round(v)}
        {Math.abs(delta) >= 0.5 && <span className={delta > 0 ? 'good' : 'bad'} style={{ fontSize: 11 }}>{delta > 0 ? '▲' : '▼'}</span>}
      </span>
    );
  } else {
    const [a, b] = est(p, k, v);
    txt = <span className="v muted">{a}–{b}</span>;
  }
  return (
    <>
      <span>{ATTR_LABELS[k]}</span>
      {txt}
    </>
  );
}

export function careerLine(c: PlayerRec['season']) {
  if (!c.maps) return '—';
  return `${c.maps} mapas · rating ${(c.ratingSum / c.maps).toFixed(2)} · K/D ${(c.kills / Math.max(1, c.deaths)).toFixed(2)} · ADR ${(c.damage / Math.max(1, c.rounds)).toFixed(0)}`;
}

export function PlayerModal({ s, id, onClose, toast }: { s: GameState; id: string; onClose: () => void; toast: (m: string) => void }) {
  const p = s.players[id];
  const mine = p.teamId === s.userTeamId;
  const ask = askingPrice(s, p);
  const demand = wageDemand(s, p, s.userTeamId);
  const [fee, setFee] = useState(ask);
  const [wage, setWage] = useState(mine ? expectedWage(p) : demand);
  const [years, setYears] = useState(2);
  const known = knows(s, p);
  const groups: [string, (keyof Attributes)[]][] = [
    ['Mecânica', ['aim', 'reflexes', 'spray', 'awp']],
    ['Inteligência', ['positioning', 'gameSense', 'utility', 'clutch']],
    ['Equipe e mental', ['communication', 'teamwork', 'leadership', 'consistency', 'composure']],
  ];
  const recent = p.recent.length ? p.recent.reduce((a, b) => a + b, 0) / p.recent.length : 0;
  const run = (fn: () => { ok: boolean; msg: string }) => {
    const r = mutate(fn);
    toast(r.msg);
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <div>
            <h1>{p.nick} {p.isIgl && <span className="pill">IGL</span>}</h1>
            <div className="muted">
              {ROLE_LABELS[p.role]} · {p.age} anos · {p.country} · <TeamTag s={s} id={p.teamId} full />
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <OvrCell s={s} p={p} />
            <div className="muted small">Potencial: {known ? `${p.potential}` : '?'} · Valor {money(value(p))}</div>
          </div>
        </div>
        <div className="grid g3" style={{ marginTop: 16 }}>
          {groups.map(([title, keys]) => (
            <div key={title} className="panel">
              <h3 style={{ marginBottom: 8 }}>{title}</h3>
              <div className="attr">{keys.map((k) => <AttrRow key={k} s={s} p={p} k={k} />)}</div>
            </div>
          ))}
        </div>
        {!known && (
          <p className="muted small">Atributos estimados. Mande um olheiro para ver os valores exatos.</p>
        )}
        <div className="grid g2" style={{ marginTop: 16 }}>
          <div className="panel">
            <h3>Desempenho</h3>
            <p style={{ margin: '6px 0' }}>Temporada: {careerLine(p.season)}</p>
            <p style={{ margin: '6px 0' }}>Carreira (no jogo): {careerLine(p.career)}</p>
            {mine && (
              <p style={{ margin: '6px 0' }}>
                Moral {Math.round(p.morale)}/20 · Cansaço {Math.round(p.fatigue)}% · Forma recente {recent ? recent.toFixed(2) : '—'}
              </p>
            )}
          </div>
          <div className="panel">
            <h3>Contrato</h3>
            {p.contract ? (
              <p style={{ margin: '6px 0' }}>
                {money(p.contract.wage)}/mês até dez/{p.contract.until} · Multa {money(p.contract.buyout)}
              </p>
            ) : (
              <p style={{ margin: '6px 0' }}>Sem contrato. Pede cerca de {money(demand)}/mês.</p>
            )}
            {mine ? (
              <>
                <div className="row">
                  <label>Salário <input type="number" step={500} value={wage} onChange={(e) => setWage(+e.target.value)} style={{ width: 110 }} /></label>
                  <label>Anos <select value={years} onChange={(e) => setYears(+e.target.value)}>{[1, 2, 3].map((y) => <option key={y}>{y}</option>)}</select></label>
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn" onClick={() => run(() => renewContract(s, p.id, wage, years))}>Renovar contrato</button>
                  <button className="btn danger" onClick={() => { run(() => releasePlayer(s, p.id)); onClose(); }}>Dispensar</button>
                </div>
              </>
            ) : (
              <>
                <div className="row">
                  {p.teamId && <label>Proposta <input type="number" step={5000} value={fee} onChange={(e) => setFee(+e.target.value)} style={{ width: 120 }} /></label>}
                  <label>Salário <input type="number" step={500} value={wage} onChange={(e) => setWage(+e.target.value)} style={{ width: 100 }} /></label>
                  <label>Anos <select value={years} onChange={(e) => setYears(+e.target.value)}>{[1, 2, 3].map((y) => <option key={y}>{y}</option>)}</select></label>
                </div>
                <div className="muted small" style={{ marginTop: 6 }}>
                  {p.teamId ? `${s.teams[p.teamId].name} pede cerca de ${money(ask)}. ` : ''}Seu orçamento: {money(s.teams[s.userTeamId].budget)}
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn primary" disabled={p.retired} onClick={() => run(() => buyPlayer(s, p.id, p.teamId ? fee : 0, wage, years))}>
                    {p.teamId ? 'Fazer proposta' : 'Contratar'}
                  </button>
                  {!known && (
                    <button
                      className="btn"
                      disabled={!!s.scouting[p.id]}
                      onClick={() => run(() => {
                        const user = s.teams[s.userTeamId];
                        if (user.budget < 5000) return { ok: false, msg: 'Sem orçamento para o olheiro.' };
                        user.budget -= 5000;
                        s.finances.push({ day: s.day, label: `Olheiro · ${p.nick}`, amount: -5000 });
                        s.scouting[p.id] = s.day + 7;
                        return { ok: true, msg: `Olheiro enviado. Relatório em 7 dias (${fmtShort(s.day + 7)}).` };
                      })}
                    >
                      {s.scouting[p.id] ? `Relatório em ${fmtShort(s.scouting[p.id])}` : 'Enviar olheiro ($5k)'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <button className="btn" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
