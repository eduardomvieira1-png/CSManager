import type { GameState } from '../../game/types';
import { fmtShort, money } from '../../game/util';

export function Finances({ s }: { s: GameState }) {
  const team = s.teams[s.userTeamId];
  const wages = team.roster.reduce((a, id) => a + (s.players[id].contract?.wage ?? 0), 0);
  const sponsor = Math.round(5000 + team.reputation * team.reputation * 4.6);
  const recent = [...s.finances].reverse().slice(0, 60);
  const seasonStart = s.day - (s.day % 365);
  const totals = s.finances.filter((f) => f.day >= seasonStart).reduce(
    (a, f) => {
      if (f.label.startsWith('Premiação')) a.prize += f.amount;
      else if (f.label.startsWith('Patrocínio')) a.sponsor += f.amount;
      else if (f.label.startsWith('Salários')) a.wages += f.amount;
      else a.other += f.amount;
      return a;
    },
    { prize: 0, sponsor: 0, wages: 0, other: 0 },
  );

  return (
    <div className="grid">
      <h1>Finanças</h1>
      <div className="grid g3">
        <div className="panel"><h3>Caixa</h3><div className="big" style={{ color: team.budget < 0 ? 'var(--bad)' : undefined }}>{money(team.budget)}</div></div>
        <div className="panel"><h3>Folha salarial</h3><div className="big">{money(wages)}<span className="muted small">/mês</span></div></div>
        <div className="panel"><h3>Patrocínios</h3><div className="big">{money(sponsor)}<span className="muted small">/semana</span></div><div className="muted small">Crescem com a reputação ({team.reputation}/100)</div></div>
      </div>
      <div className="panel">
        <h2>Nesta temporada</h2>
        <div className="grid g3" style={{ marginTop: 10 }}>
          <div>Premiações: <b className="good">{money(totals.prize)}</b></div>
          <div>Patrocínios: <b className="good">{money(totals.sponsor)}</b></div>
          <div>Salários: <b className="bad">{money(totals.wages)}</b></div>
          <div>Transferências e outros: <b className={totals.other >= 0 ? 'good' : 'bad'}>{money(totals.other)}</b></div>
        </div>
      </div>
      <div className="panel tablewrap">
        <h2>Movimentações</h2>
        <table style={{ marginTop: 8 }}>
          <tbody>
            {recent.map((f, i) => (
              <tr key={i}><td className="muted">{fmtShort(f.day)}</td><td>{f.label}</td><td className={`num ${f.amount >= 0 ? 'good' : 'bad'}`}>{money(f.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
