import { useState } from 'react';
import { MAP_POOL, type CTStyle, type MapName, type MapTactics, type TStyle } from '../../engine/types';
import type { GameState, TrainingFocus } from '../../game/types';
import { mutate } from '../store';

const T_LABELS: Record<TStyle, [string, string]> = {
  default: ['Default', 'Controle de mapa, procura picks e decide o bomb no fim'],
  execute: ['Execute', 'Entrada coordenada com utilitária (depende do IGL)'],
  rush: ['Rush', 'Velocidade máxima; forte contra bomb com poucos CTs'],
  fake: ['Fake', 'Finta num bomb para puxar rotação e ataca o outro'],
};
const CT_LABELS: Record<CTStyle, [string, string]> = {
  standard: ['Padrão', '2-1-2, rotação conforme a leitura'],
  stack: ['Stack', 'Empilha 3 num bomb apostando na leitura do IGL'],
  aggressive: ['Agressivo', 'Busca informação e picks cedo no meio'],
  retake: ['Retake', 'Cede o bomb e retoma com utilitária'],
};
const TRAIN: Record<TrainingFocus, [string, string]> = {
  balanced: ['Equilibrado', 'Evolução normal em tudo'],
  aim: ['Mira', 'Mecânica sobe mais rápido; parte mental mais devagar'],
  tactics: ['Tático', 'Leitura de jogo, utilitária e comunicação sobem mais'],
  maps: ['Mapas', 'Melhora a força do time em todos os mapas'],
  rest: ['Descanso', 'Recupera cansaço rápido; quase não evolui'],
};

export function Tactics({ s }: { s: GameState }) {
  const team = s.teams[s.userTeamId];
  const [mapSel, setMapSel] = useState<'base' | MapName>('base');
  const tac: MapTactics = mapSel === 'base' ? team.tactics.base : team.tactics.perMap?.[mapSel] ?? team.tactics.base;
  const custom = mapSel !== 'base' && !!team.tactics.perMap?.[mapSel];

  const edit = (fn: (m: MapTactics) => void) =>
    mutate((st) => {
      const tt = st.teams[st.userTeamId].tactics;
      if (mapSel === 'base') fn(tt.base);
      else {
        tt.perMap ??= {};
        tt.perMap[mapSel] ??= structuredClone(tt.base);
        fn(tt.perMap[mapSel]!);
      }
    });

  const totalT = Object.values(tac.t).reduce((a, b) => a + b, 0) || 1;
  const totalCT = Object.values(tac.ct).reduce((a, b) => a + b, 0) || 1;

  return (
    <div className="grid">
      <h1>Táticas e treino</h1>
      <div className="grid g2">
        <div className="panel">
          <h2>Estilo geral</h2>
          <div style={{ marginTop: 12 }}>
            <div className="muted small">Economia</div>
            <div className="choice" style={{ marginTop: 6 }}>
              {([['conservative', 'Conservadora', 'Só compra completo; eco mais vezes'], ['balanced', 'Equilibrada', 'Force buy em momentos-chave'], ['aggressive', 'Agressiva', 'Força muito; arrisca quebrar a economia']] as const).map(([k, l, d]) => (
                <button key={k} className={team.tactics.economy === k ? 'on' : ''} onClick={() => mutate((st) => { st.teams[st.userTeamId].tactics.economy = k; })}>
                  <b>{l}</b><div className="muted small">{d}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="slider" style={{ marginTop: 16 }}>
            <span>Agressividade</span>
            <input type="range" min={0} max={100} value={Math.round(team.tactics.aggression * 100)} onChange={(e) => mutate((st) => { st.teams[st.userTeamId].tactics.aggression = +e.target.value / 100; })} />
            <b>{Math.round(team.tactics.aggression * 100)}</b>
          </div>
          <p className="muted small">Mais agressividade = mais duelos cedo no round. Bom com jogadores de mira forte, arriscado com time inexperiente.</p>
        </div>
        <div className="panel">
          <h2>Força nos mapas</h2>
          {MAP_POOL.map((m) => (
            <div key={m} className="slider">
              <span>{m}</span>
              <div className="bar"><i style={{ width: `${(team.mapSkill[m] / 20) * 100}%` }} /></div>
              <b>{team.mapSkill[m].toFixed(1)}</b>
            </div>
          ))}
          <p className="muted small">Sobe jogando o mapa e com treino de mapas. O veto usa esses valores.</p>
        </div>
      </div>

      <div className="panel">
        <div className="spread">
          <h2>Plano de jogo</h2>
          {custom && <button className="btn small" onClick={() => mutate((st) => { delete st.teams[st.userTeamId].tactics.perMap![mapSel as MapName]; })}>Voltar ao geral</button>}
        </div>
        <div className="tabs" style={{ marginTop: 10 }}>
          <button className={mapSel === 'base' ? 'on' : ''} onClick={() => setMapSel('base')}>Geral</button>
          {MAP_POOL.map((m) => (
            <button key={m} className={mapSel === m ? 'on' : ''} onClick={() => setMapSel(m)}>
              {m}{team.tactics.perMap?.[m] ? ' •' : ''}
            </button>
          ))}
        </div>
        {mapSel !== 'base' && !custom && <p className="muted small">Este mapa usa o plano geral. Mexer abaixo cria um plano próprio para {mapSel}.</p>}
        <div className="grid g2">
          <div>
            <h3 style={{ color: 'var(--t)' }}>Lado TR: frequência de cada plano</h3>
            {(Object.keys(T_LABELS) as TStyle[]).map((k) => (
              <div key={k}>
                <div className="slider">
                  <span title={T_LABELS[k][1]}>{T_LABELS[k][0]}</span>
                  <input type="range" min={0} max={10} value={tac.t[k]} onChange={(e) => edit((m) => { m.t[k] = +e.target.value; })} />
                  <b>{Math.round((tac.t[k] / totalT) * 100)}%</b>
                </div>
                <div className="muted small" style={{ marginTop: -4, marginBottom: 6 }}>{T_LABELS[k][1]}</div>
              </div>
            ))}
          </div>
          <div>
            <h3 style={{ color: 'var(--ct)' }}>Lado CT: frequência de cada setup</h3>
            {(Object.keys(CT_LABELS) as CTStyle[]).map((k) => (
              <div key={k}>
                <div className="slider">
                  <span title={CT_LABELS[k][1]}>{CT_LABELS[k][0]}</span>
                  <input type="range" min={0} max={10} value={tac.ct[k]} onChange={(e) => edit((m) => { m.ct[k] = +e.target.value; })} />
                  <b>{Math.round((tac.ct[k] / totalCT) * 100)}%</b>
                </div>
                <div className="muted small" style={{ marginTop: -4, marginBottom: 6 }}>{CT_LABELS[k][1]}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>Foco do treino semanal</h2>
        <div className="choice" style={{ marginTop: 10 }}>
          {(Object.keys(TRAIN) as TrainingFocus[]).map((k) => (
            <button key={k} className={team.training === k ? 'on' : ''} onClick={() => mutate((st) => { st.teams[st.userTeamId].training = k; })}>
              <b>{TRAIN[k][0]}</b>
              <div className="muted small">{TRAIN[k][1]}</div>
            </button>
          ))}
        </div>
        <p className="muted small">O treino roda toda segunda-feira. Jogadores jovens e com potencial alto evoluem mais; veteranos perdem mecânica com a idade.</p>
      </div>
    </div>
  );
}
