# CS2 Manager

Jogo de gestão de times de CS2 no estilo do gênero "football manager". Uso pessoal.

## Status: Fase 0, motor de partida

Simulação round a round, sem interface:

- **Veto** MD1/MD3/MD5 guiado pela força de cada time nos mapas, com escolha de lado.
- **Economia do CS2**: MR12, prorrogação MR3 com $12.500, bônus de derrota que começa em $1.900,
  recompensa por kill de cada arma, bônus de plant, limite de $16.000, armas mantidas por quem sobrevive
  e drops entre os jogadores.
- **Decisão de compra** (pistol, eco, force, full) conforme o estilo econômico do time.
- **Táticas**: TR (default, execute, rush, fake) contra CT (padrão, stack, agressivo, retake),
  com leitura do IGL, rotações, utilitária, trades, pós-plant, retake, saves e clutches.
- **Duelos** probabilísticos: atributos, arma, colete, viés de lado do mapa, forma do dia,
  momento e força do time no mapa.
- **Estatísticas**: K/D, ADR, KAST, first kills, clutches, multi-kills e rating (fórmula pública do Rating 1.0).

## Como rodar

```bash
npm install
npm run play -- furia vitality bo3        # série narrada
npm run play -- spirit mouz bo1 42 --feed # com kill feed, seed 42
npm run calibrate -- 4000                 # compara 4000 mapas com referências do CS2
npm test
```

Times disponíveis: `npm run play` sem argumentos.

## Estrutura

```
src/engine/   motor puro (sem interface), reaproveitado depois pelo app desktop
  types.ts      tipos de jogador, time, táticas e resultados
  equipment.ts  armas, preços, regras de economia, viés CT/TR por mapa
  economy.ts    decisão e execução de compras
  round.ts      simulação de um round (constantes de ajuste em TUNING)
  match.ts      mapa (metades, prorrogação), veto e série
  stats.ts      rating, ADR, KAST
src/data/     base de times reais (aproximada e editável)
scripts/      play (narração) e calibrate (calibração estatística)
tests/        testes do motor
```

## Base de dados

Os elencos são **aproximados** (conhecimento até meados de 2026) e os atributos foram **estimados**.
Cada jogador é definido por nível geral, função e ajustes. Os atributos detalhados são derivados disso
em `src/data/teams.ts`. Nada foi extraído da HLTV. Se o jogo um dia for vendido, a base precisa ser
trocada por jogadores fictícios ou licenciados.

## Próximas fases

1. **MVP jogável**: app desktop (Tauri + React), telas de elenco e táticas, partida ao vivo, temporada simples.
2. **Gestão**: mercado, contratos, finanças, treino, moral e evolução dos jogadores.
3. **Mundo**: calendário, ranking estilo VRS, IA de transferências, academia, notícias, olheiros e staff.
4. **Polimento**: visualização 2D, editor de base, balanceamento.
