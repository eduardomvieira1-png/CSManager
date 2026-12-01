import type { GameState } from '../../game/types';
import { ROLE_LABELS, money, ovr, value } from '../../game/util';
import { Stars } from '../components';
import { mutate } from '../store';

export function Squad({ s, open }: { s: GameState; open: (id: string) => void }) {
  const team = s.teams[s.userTeamId];
  const roster = team.roster.map((id) => s.players[id]);
  const move = (i: number, dir: number) =>
    mutate((st) => {
      const r = st.teams[st.userTeamId].roster;
      const j = i + dir;
      if (j < 0 || j >= r.length) return;
      [r[i], r[j]] = [r[j], r[i]];
    });
  const setIgl = (id: string) =>
    mutate((st) => {
      for (const pid of st.teams[st.userTeamId].roster) st.players[pid].isIgl = pid === id;
    });
  const wages = roster.reduce((a, p) => a + (p.contract?.wage ?? 0), 0);
  const igl = roster.slice(0, 5).find((p) => p.isIgl);

  return (
    <div className="grid">
      <div className="spread">
        <div>
          <h1>Elenco</h1>
          <div className="muted">Os 5 primeiros jogam. Use as setas para trocar titulares e reservas.</div>
        </div>
        <div className="muted">Folha salarial: <b style={{ color: 'var(--ink)' }}>{money(wages)}/mês</b></div>
      </div>
      {!igl && <div className="panel warn">Nenhum IGL entre os titulares. O jogador com mais liderança vai assumir, mas o ideal é escolher um.</div>}
      <div className="panel tablewrap">
        <table>
          <thead>
            <tr>
              <th></th><th>Jogador</th><th>Função</th><th className="num">Idade</th><th>Nível</th><th className="num">Moral</th>
              <th className="num">Cansaço</th><th className="num">Forma</th><th className="num">Rating temp.</th><th>Contrato</th><th className="num">Valor</th><th>IGL</th><th></th>
            </tr>
          </thead>
          <tbody>
            {roster.map((p, i) => {
              const form = p.recent.length ? p.recent.reduce((a, b) => a + b, 0) / p.recent.length : null;
              return (
                <tr key={p.id} className="click" onClick={() => open(p.id)} style={i === 5 ? { borderTop: '2px solid var(--line)' } : undefined}>
                  <td className="muted">{i < 5 ? 'Titular' : 'Reserva'}</td>
                  <td><b>{p.nick}</b> <span className="muted small">{p.country}</span></td>
                  <td>{ROLE_LABELS[p.role]}</td>
                  <td className="num">{p.age}</td>
                  <td><Stars v={ovr(p)} /> <span className="muted small">{ovr(p).toFixed(1)}</span></td>
                  <td className={`num ${p.morale >= 14 ? 'good' : p.morale < 10 ? 'bad' : ''}`}>{Math.round(p.morale)}</td>
                  <td className={`num ${p.fatigue > 50 ? 'bad' : ''}`}>{Math.round(p.fatigue)}%</td>
                  <td className={`num ${form && form >= 1.1 ? 'good' : form && form < 0.9 ? 'bad' : ''}`}>{form ? form.toFixed(2) : '—'}</td>
                  <td className="num">{p.season.maps ? (p.season.ratingSum / p.season.maps).toFixed(2) : '—'}</td>
                  <td className={p.contract && p.contract.until <= s.season ? 'warn' : ''}>{p.contract ? `${money(p.contract.wage)} até ${p.contract.until}` : '—'}</td>
                  <td className="num">{money(value(p))}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="radio" name="igl" checked={p.isIgl} onChange={() => setIgl(p.id)} title="Definir como IGL" />
                  </td>
                  <td onClick={(e) => e.stopPropagation()} className="row" style={{ flexWrap: 'nowrap' }}>
                    <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
                    <button className="btn small" onClick={() => move(i, 1)} disabled={i === roster.length - 1}>▼</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Moral alta melhora a forma nas partidas; cansaço alto piora. Reservas perdem moral aos poucos. Clique num jogador para ver atributos, renovar ou dispensar.</p>
    </div>
  );
}
