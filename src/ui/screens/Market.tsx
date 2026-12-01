import { useMemo, useState } from 'react';
import type { Role } from '../../engine/types';
import { askingPrice, respondOffer } from '../../game/transfers';
import type { GameState } from '../../game/types';
import { ROLE_LABELS, money, ovr } from '../../game/util';
import { OvrCell, TeamTag, knows } from '../components';
import { mutate } from '../store';

export function Market({ s, open, toast }: { s: GameState; open: (id: string) => void; toast: (m: string) => void }) {
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'' | Role>('');
  const [onlyFree, setOnlyFree] = useState(false);
  const [maxAge, setMaxAge] = useState(40);
  const [sort, setSort] = useState<'ovr' | 'age' | 'price'>('ovr');

  const list = useMemo(() => {
    const ps = Object.values(s.players).filter((p) =>
      !p.retired && p.teamId !== s.userTeamId &&
      (!q || p.nick.toLowerCase().includes(q.toLowerCase())) &&
      (!role || p.role === role) && (!onlyFree || !p.teamId) && p.age <= maxAge);
    // Para quem não foi observado, ordena pelo meio da faixa estimada
    const key = (p: (typeof ps)[number]) => (sort === 'ovr' ? -ovr(p) : sort === 'age' ? p.age : askingPrice(s, p));
    return ps.sort((a, b) => key(a) - key(b)).slice(0, 150);
  }, [s, q, role, onlyFree, maxAge, sort]);

  return (
    <div className="grid">
      <h1>Mercado</h1>
      {s.offers.length > 0 && (
        <div className="panel">
          <h2>Propostas recebidas</h2>
          {s.offers.map((o) => (
            <div key={o.id} className="spread" style={{ padding: '8px 0' }}>
              <span><TeamTag s={s} id={o.fromTeam} full /> oferece <b>{money(o.fee)}</b> por <b>{s.players[o.playerId].nick}</b></span>
              <span className="row">
                <button className="btn small primary" onClick={() => toast(mutate((st) => respondOffer(st, o.id, true)).msg)}>Aceitar</button>
                <button className="btn small" onClick={() => toast(mutate((st) => respondOffer(st, o.id, false)).msg)}>Recusar</button>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="panel">
        <div className="row">
          <input placeholder="Buscar jogador" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 180 }} />
          <select value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
            <option value="">Todas as funções</option>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} /> Só agentes livres</label>
          <label className="row" style={{ gap: 6 }}>Idade até <input type="number" value={maxAge} onChange={(e) => setMaxAge(+e.target.value)} style={{ width: 64 }} /></label>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="ovr">Ordenar por nível</option>
            <option value="age">Ordenar por idade</option>
            <option value="price">Ordenar por preço</option>
          </select>
          <span className="muted small">Orçamento: <b style={{ color: 'var(--ink)' }}>{money(s.teams[s.userTeamId].budget)}</b></span>
        </div>
      </div>
      <div className="panel tablewrap">
        <table>
          <thead>
            <tr><th>Jogador</th><th>Time</th><th>Função</th><th className="num">Idade</th><th>Nível</th><th className="num">Potencial</th><th className="num">Preço pedido</th><th></th></tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="click" onClick={() => open(p.id)}>
                <td><b>{p.nick}</b> <span className="muted small">{p.country}</span></td>
                <td><TeamTag s={s} id={p.teamId} /></td>
                <td>{ROLE_LABELS[p.role]}</td>
                <td className="num">{p.age}</td>
                <td><OvrCell s={s} p={p} /></td>
                <td className="num">{knows(s, p) ? p.potential : '?'}</td>
                <td className="num">{p.teamId ? money(askingPrice(s, p)) : 'livre'}</td>
                <td className="muted small">{s.scouting[p.id] ? 'olheiro a caminho' : knows(s, p) ? 'observado' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
