# CS2 Manager

Jogo de gestão de times de CS2 no estilo do gênero "football manager". Uso pessoal.

## Como jogar (Windows)

Baixe `CSManager-portable-*.exe` na página de Releases do repositório e dê dois cliques. Não precisa instalar nada.
O jogo salva automaticamente. Use **Exportar save** no menu lateral para fazer backup.

## Rodar a partir do código

```bash
npm install
npm run dev          # abre no navegador (http://localhost:5173)
npm run app          # abre como app desktop (Electron)
npm run dist:win     # gera o .exe portátil em release/
npm test             # testes
npm run calibrate    # calibração estatística do motor
npm run season -- 2  # simula 2 temporadas sem interface
```

## O que o jogo tem

- **Carreira**: escolha um dos 16 times, cumpra o objetivo da diretoria, evite ser demitido.
- **Partidas em 2D**: replay visto de cima no estilo de demo, com movimentação, disparos, plant/defuse,
  kill feed, placar ao vivo, velocidade 1x–8x e navegação por round. Ou simule direto.
- **Motor round a round**: veto, economia do CS2, compras, táticas TR/CT, trades, retakes, clutches.
- **Elenco**: titulares/reservas, IGL, moral, cansaço, forma, contratos.
- **Táticas**: estilo econômico, agressividade e plano de jogo (geral ou por mapa).
- **Treino semanal**: mira, tático, mapas, descanso. Jogadores evoluem e envelhecem.
- **Mercado**: busca, olheiros (atributos aparecem como faixa até serem observados), propostas,
  salários, multas, renovações, dispensas e propostas recebidas de outros times.
- **Competições**: 9 campeonatos fictícios por ano (suíço + playoffs, mata-mata, 2 Majors),
  ranking com pontos que decaem em 1 ano e define os convites.
- **Finanças**: patrocínios pela reputação, salários semanais, premiações.
- **Mundo vivo**: IA contrata e troca jogadores, novos talentos surgem todo ano, veteranos se aposentam.

## Estrutura

```
src/engine/   motor puro (sem interface), reaproveitado depois pelo app desktop
  types.ts      tipos de jogador, time, táticas e resultados
  equipment.ts  armas, preços, regras de economia, viés CT/TR por mapa
  economy.ts    decisão e execução de compras
  round.ts      simulação de um round (constantes de ajuste em TUNING)
  match.ts      mapa (metades, prorrogação), veto e série
  stats.ts      rating, ADR, KAST
src/game/     carreira: calendário, ranking, mercado, finanças, evolução
src/ui/       interface React (telas e replay 2D em canvas)
electron/     janela do app desktop
src/data/     base de times reais (aproximada e editável)
scripts/      play (narração), calibrate (calibração) e season (temporadas sem interface)
tests/        testes do motor
```

## Base de dados

Os elencos são **aproximados** (conhecimento até meados de 2026) e os atributos foram **estimados**.
Cada jogador é definido por nível geral, função e ajustes. Os atributos detalhados são derivados disso
em `src/data/teams.ts`. Nada foi extraído da HLTV. Se o jogo um dia for vendido, a base precisa ser
trocada por jogadores fictícios ou licenciados.

## Ideias para as próximas versões

- Decisões durante a partida (timeout, trocar tática entre rounds).
- Staff (coach, analista), academia e química entre jogadores.
- Editor de base de dados dentro do jogo.
- Layouts 2D mais detalhados dos mapas.
