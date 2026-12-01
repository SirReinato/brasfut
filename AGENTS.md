# AGENTS.md — Brasfut v1

> **🤖 LEIA ISTO PRIMEIRO.** Este arquivo é a fonte da verdade e o ponto de entrada obrigatório para qualquer modelo de IA ou agente autônomo (Cursor, Claude, Gemini, Copilot, Codex, ChatGPT etc.) que for analisar, criar ou modificar código neste projeto.
> Ele documenta a arquitetura, convenções, stack técnica (UI React + Motor Canvas 2D + Servidor WebSocket/SQLite), estrutura de pastas, regras operacionais, estratégia de testes híbrida, segurança e fluxo de tarefas. Leia-o **integralmente** antes de inspecionar ou alterar qualquer arquivo.

---

## ⚠️ REGRAS OBRIGATÓRIAS (ARQUIVO, GIT, GESTÃO & ESTRUTURAÇÃO)

### 1. Toda alteração estrutural DEVE atualizar este `AGENTS.md` no mesmo commit/tarefa

Considera-se "alteração estrutural" qualquer uma das seguintes ações (lista não exaustiva):

* Criar, renomear, mover ou remover arquivos e pastas em `src/`, `public/`, `tests/` ou na raiz.
* Criar, modificar ou remover **páginas, rotas, componentes, contexts, hooks, services, utils, módulos do motor (`src/game/`, `src/shared/`), endpoints/WS (`src/server/`) ou testes**.
* Adicionar, atualizar (major) ou remover **dependências** ou scripts no `package.json`.
* Adicionar ou alterar **variáveis de ambiente** (e espelhar no `.env.example`).
* Implementar ou alterar **regras de negócio**, física/regras do jogo, tabelas SQLite, contratos WebSocket/REST ou fluxos de deploy Docker.

**Como atualizar este arquivo após uma alteração estrutural:**
1. Atualize a seção correspondente neste documento (árvore de pastas, stack, variáveis, entidades, regras etc.).
2. Registre uma nova entrada na tabela de [Histórico de alterações deste arquivo](#-histórico-de-alterações-deste-arquivo) contendo data (`YYYY-MM-DD`) e resumo conciso do que mudou.
3. Se a alteração afetar o uso, controles ou deploy, atualize também o `README.md`.

> ⛔ **Atenção:** Se uma IA finalizar uma tarefa estrutural sem atualizar este arquivo e seu histórico, **a tarefa é considerada incompleta e inválida**.

---

### 2. Fluxo obrigatório de Git, SemVer e Deploy Isolado

* **Repositório remoto oficial:** `https://github.com/SirReinato/brasfut.git`
* **NUNCA desenvolva ou commite diretamente na branch `main`** no dia a dia.
* Toda nova funcionalidade, correção ou refatoração DEVE ser feita em branch dedicada:
  ```bash
  git checkout -b feature/nome-da-funcionalidade
  git checkout -b fix/nome-da-correcao
  git checkout -b refactor/nome-do-ajuste
  ```
* **Commits atômicos e semânticos (Conventional Commits):** `feat:`, `fix:`, `refactor:`, `style:`, `docs:`, `chore:`, `test:`, `sec:`.
* **Versionamento SemVer estrito (`v0.0.1` → `v1.0.0`):** Toda entrega de marco atualiza `"version"` no `package.json` e gera tag Git correspondente (`v0.1.0`, `v0.2.0` ... `v1.0.0`).
* **Push obrigatório ao concluir:** `git push -u origin <nome-da-branch>`.
* **Proibição de edição direta em `10.90.1.19`:** O servidor `user@10.90.1.19` é compartilhado por 4 devs e **não possui `npm`**. Todo desenvolvimento, lint, testes e segurança ocorrem na máquina local. No servidor `10.90.1.19`, apenas baixa-se a tag do GitHub e executa-se `docker compose up -d --build`.

> 🚀 **Exceção Única de Inicialização (`Initial Commit` na `main`):**
> A inicialização do projeto do zero (`chore: initial project setup`, versão `v0.0.1`) PODE ser commitada diretamente na `main`. A partir desse commit inaugural, a proibição de commits diretos na `main` é 100% rígida.

---

### 3. Gestão e Decomposição de Demandas em Issues (Linear MCP + Modo Copiável)

* **Projeto Linear oficial:** `Brasfut` (`P-SIR-9`, Time: `SirReinato` / `SIR`).
* Toda entrega ou refatoração deve ser decomposta em issues granulares, sequenciais e autossuficientes (título semântico, objetivo funcional, passo a passo técnico com arquivos exatos e critérios de aceitação).
* Quando o **Linear MCP** estiver ativo, criar/atualizar automaticamente as issues no projeto `P-SIR-9`.
* Fornecer também bloco pronto para cópia em respostas de planejamento caso outro agente sem Linear MCP assuma uma etapa.
* Manter o backlog atualizado sempre que requisitos ou decisões técnicas mudarem.

---

### 4. Proibição de Arquivos Markdown, Relatórios EGM e Testes na Raiz (`00-anything/`)

* **PROIBIDO** salvar drafts, specs, relatórios de subagentes/EGM (`concepts_brief.md`, `design_draft.md`, `critic_report.md`, `zoom_out_report.md` etc.) ou rascunhos na raiz.
* A raiz contém exclusivamente arquivos de governança e configuração (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `Dockerfile`, `docker-compose.yml` e dotfiles essenciais).
* Todos os artefatos de ideação, design e revisão DEVEM ficar dentro de:
  ```text
  00-anything/{sequencial_2_digitos} - {nome-da-implementacao} {data-yyyy-mm-dd}/
  ```
  * Atual: `00-anything/01 - design brasfut v1 2026-11-27/`
* `00-anything/` DEVE constar em `.gitignore`, `.dockerignore` e `tsconfig.json` (`exclude`).

---

### 5. Construção Literal e Respeito Estrito ao Escopo da Versão

* Implemente estritamente os requisitos especificados no design aprovado (`00-anything/01 - design brasfut v1 2026-11-27/design_draft.md`) e na issue do marco atual.
* **Não invente features fora do escopo da v1** (ex.: controle USB/gamepad, 3D/Three.js, 11x11, impedimento, laterais, pênaltis ou auto-cadastro público).

---

### 6. Dependência Obrigatória: `graphify` (Sincronização Contínua com `AGENTS.md`)

* O projeto DEVE ter `graphify` instalado (`npm install -D graphify`) com script `"graphify": "npx graphify"` no `package.json`.
* Toda alteração estrutural DEVE atualizar o mapa do `graphify` no mesmo ciclo/commit em que este `AGENTS.md` for atualizado.
* `graphify-out/` DEVE constar no `.gitignore`.

---

## 1. Visão geral

O **Brasfut v1** é um jogo de futebol arcade **5x5 em 2D com sensação 2.5D** (altura `z` da bola e sombra projetada), executado **100% no navegador** e hospedado em rede interna (LAN) no servidor `10.90.1.19:3055`.

* **Objetivo do projeto:** Oferecer partidas rápidas inspiradas no ritmo do Bomba Patch para a equipe interna na rede local, com dois times na v1 (**Azul Escuro** e **Branco**), controles exclusivos por teclado durante a partida, modo solo contra bot, salas LAN de até 5 jogadores (1v1 ou campeonato todos contra todos com rodadas paralelas e modo espectador/placar), login restrito gerenciado por administrador e histórico com recordes e jogos históricos.
* **Público-alvo:** Equipe interna na rede local (até 5 jogadores simultâneos por sala).
* **Status atual:** v1.1.0 reúne a evolução visual 2.5D implementada e validada nas issues SIR-237 a SIR-241.

---

### Evolução visual 2.5D após a v1.0.0

O marco aprovado é a **v1.1.0**. O objetivo é reconhecer a direção da corrida, o contato dos pés com o gramado e a trajetória da bola em uma câmera lateral elevada, com atletas de corpo inteiro e arte original inspirada no futebol de console dos anos 1990. O plano local está em `00-anything/03 - plano visual 2.5D 2026-12-01/plano.md`. As cinco issues abaixo pertencem ao projeto Brasfut no Linear e cada etapa depende da anterior.

| Issue | Entrega e arquivos previstos | Critério de aceite |
| --- | --- | --- |
| [SIR-237](https://linear.app/sirreinato/issue/SIR-237/designgame-validar-camera-lateral-elevada-e-silhuetas-em-uma-jogada) | Criar `prototipo.html` na pasta do plano. Mostrar um atacante azul, um defensor branco e um lançamento. Comparar câmera fixa de campo inteiro com recorte de cerca de 75% da largura. | Jogadores identificam atleta ativo, direção e ponto de queda em tamanho real. Registrar duas capturas e aprovar ângulo, enquadramento e tamanho mínimo antes de produzir o atlas. |
| [SIR-238](https://linear.app/sirreinato/issue/SIR-238/featgame-projetar-campo-traves-e-camera-em-canvas-2d) | Projetar campo, traves, linhas e sombras em `src/game/PitchProjection.ts` e `src/game/PitchRenderer.ts`. Cobrir a projeção em `tests/unit/projection.test.ts`. | Quatro escanteios e duas metas acessíveis, eixos do teclado coerentes após a troca de lado e sombra no mesmo ponto do chão ao variar apenas a altura da bola. |
| [SIR-239](https://linear.app/sirreinato/issue/SIR-239/featart-produzir-atlas-original-dos-atletas-e-animacao-de-corrida) | Produzir o atlas original `public/art/athletes.png`, selecionar poses em `src/game/AthleteSprites.ts` e animar no renderizador. Partir de cinco vistas-base espelhadas, uma pose parada e quatro de corrida por vista. | Oito direções reconhecíveis, pés firmes ao parar e uniformes Azul Escuro e Branco distinguíveis mesmo sobrepostos. |
| [SIR-240](https://linear.app/sirreinato/issue/SIR-240/featgame-integrar-bola-aerea-oclusao-cenario-e-indicadores) | Compor bola aérea, rede, postes, sombras e indicadores em `src/game/PitchRenderer.ts`. Carregar o atlas em `src/components/MatchCanvas/index.tsx` com representação alternativa durante carregamento ou falha. | Passe rasteiro, lançamento e bola na boca do gol aparecem à frente ou atrás das entidades corretas. Cursor ativo, candidato de Q/Tab, fôlego e carga de chute permanecem legíveis. |
| [SIR-241](https://linear.app/sirreinato/issue/SIR-241/testgame-validar-legibilidade-desempenho-e-entrega-da-apresentacao-25d) | Validar extremos e redimensionamento em `tests/unit/projection.test.ts`, montagem do Canvas em `tests/e2e/rotas.spec.ts` e os mesmos lances em Solo, LAN e espectador. | Medir 60 s com dez atletas no equipamento LAN em 720p e 1080p. Registrar p95 e quadros acima de 33 ms. Meta inicial de p95 ≤ 20 ms em tela de 60 Hz. Anexar capturas, resultados de lint/build/Vitest/Playwright e verificação local de rollback pela tag anterior. |

**Prévia da SIR-237.** A comparação local em `00-anything/03 - plano visual 2.5D 2026-12-01/prototipo.html` usa a mesma animação nas duas câmeras, com pausa, reinício e busca na linha do tempo. As capturas `comparacao-lancamento.png` e `comparacao-gol.png` ficam na mesma pasta. Renato aprovou a opção B, câmera móvel com 75% da largura do campo.

**Contrato de renderização.** O servidor simula o campo lógico de 1200×700. O cliente interpola os snapshots em coordenadas de mundo, projeta a cena no Canvas 2D e ordena os atletas pelos pés. A escala varia com a profundidade. A bola usa a altura `z` e a sombra usa o plano do gramado. A passada acompanha a distância percorrida por atleta e congela nas pausas. O HUD usa coordenadas de tela e as posições ficam no buffer mutável consumido por `requestAnimationFrame`.

**Decisões do protótipo.** A câmera B acompanha a posição da bola no chão, com zona morta, amortecimento e limites nas bordas. O recorte de 75% usa a lateral próxima como referência. As metas da etapa de arte seguem como elevação aparente entre 35° e 45°, atletas próximos de 36–48 px em 720p e bola distante com pelo menos 6 px de diâmetro. A estimativa preliminar é de 6–12 dias úteis, dependendo da produção de arte. A aprovação visual e os testes de entrega orientam a publicação do marco.


**Validação da SIR-241.** Em Chromium headless no equipamento local com Intel Core i5-1235U, foram medidos 60 s por cenário com dez atletas. Os intervalos entre frames vêm de `requestAnimationFrame`. O servidor e os clientes usaram WebSocket real por loopback.

| Modo | p95 em 720p | Quadros acima de 33 ms | p95 em 1080p | Quadros acima de 33 ms |
| --- | ---: | ---: | ---: | ---: |
| Solo | 16,7 ms | 0 | 16,7 ms | 0 |
| LAN 1v1 | 33,4 ms | 800 | 16,8 ms | 10 |
| Espectador | 33,4 ms | 477 | 16,8 ms | 30 |

Na repetição em 720p, mantendo os demais clientes conectados com o desenho do Canvas suspenso, LAN mediu p95 de 16,8 ms e espectador 16,7 ms, ambos com zero quadros acima de 33 ms. O Canvas foi exibido a cerca de 1040×607 px nos dois viewports. A matriz principal registra o custo de concentrar os clientes numa máquina e a repetição aproxima uma tela por estação. As capturas, roteiro e dados brutos estão no relatório local `00-anything/03 - plano visual 2.5D 2026-12-01/sir-241/relatorio.md`.

---


## Referência de jogabilidade da v1.1.0

A SIR-242 mediu o motor da tag `v1.1.0` (`09bee305f0824e938976a4d13287a9c7821107c7`). Os lances de `tests/unit/engine.test.ts` usam `FIXED_DT = 1/60 s`, posições de mundo e comandos por atleta, com 90 ticks por execução. O espelhamento aplica `x → 1200 - x`, inverte `dx` e troca o lado de ataque. Cada execução é repetida e comparada quadro a quadro. O teste em `tests/unit/rooms.test.ts` envia mensagens de input ao RoomManager e observa snapshots a 30 Hz em relógio simulado.

| Lance | Referência medida nos dois lados |
| --- | --- |
| Passe ao pé | Comando e saída no tick 1. Ala ganha posse e cursor no tick 7. |
| Ala em sprint transversal | Passe sai no tick 1. O ala não recebe e o atacante adversário ganha posse no tick 35. |
| Tabela A–B–A | Passe no tick 1, comando antecipado no 5 troca o cursor, recepção no 7, novo comando e devolução no 8, volta ao atacante no 14. |
| Giro de 90° com posse | O comando no tick 7 troca a velocidade de 307,0 unidades/s no eixo X para −307,0 no eixo Y em um tick. A bola muda cerca de 34,9 unidades entre os ticks 6 e 7. |
| Disputa simultânea | Ala azul ganha a posse no tick 7. Com a ordem de atletas invertida, o defensor branco ganha a mesma disputa no tick 7. |
| Lançamento | Saída no tick 1, pico de 61,8 unidades de altura e domínio do ala na descida no tick 40, a 19,3 unidades de altura. |
| Toque entre ticks | Entre snapshots 36 e 38, pressionar e soltar J/Z antes do tick 37 mantém o atacante ativo. Pressionar até passar pelo tick 37 seleciona o ala, pois a bola estava livre. |

Para imprimir as medições originais em JSON por lance no commit `fad574e`, definir `BRASFUT_GAMEPLAY_BASELINE=1` e rodar `npm run test:unit -- tests/unit/engine.test.ts tests/unit/rooms.test.ts -t SIR-242`. O roteiro e os registros locais ficam em `00-anything/04 - plano de jogabilidade 2026-12-01/`. Os números medem a simulação e a entrega de input ao RoomManager. A avaliação de fluidez em partida fica para a SIR-251.

---

### Comandos de teclado entre ticks

O pacote `match:input` usa `MatchInput`. Direção e corrida representam o estado mais recente. As flags de ação representam um toque, e a carga de chute representa a soltura. A fila por usuário e partida consome até uma ação por tick na ordem de chegada, com a direção e a corrida registradas no envio. A capacidade é de oito ações e o excedente é descartado. `reset: true` limpa movimento e ações pendentes na perda de foco. A fila é descartada em transições de fase, pausa, fim, troca de conexão ou de partida.

Na comparação da SIR-243, o toque curto e o toque mantido da SIR-242 selecionam o ala no snapshot 38 e mantêm a seleção no 40. Duas pressões entre os mesmos ticks selecionam o ala e depois retornam ao atacante. Para repetir, definir `BRASFUT_GAMEPLAY_BASELINE=1` e rodar `npm run test:unit -- tests/unit/rooms.test.ts -t SIR-243`.

---

### Aceleração, frenagem e giro — referência histórica da SIR-244

A SIR-244 limita a variação do vetor de velocidade a cada tick. Os coeficientes em `src/shared/constants.ts` são 3600 unidades de campo/s² para arrancada, 4800 para frenagem, 4200 para giro comum e 3300 para giro em sprint. A direção visual acompanha o movimento. Passe, chute e lançamento com direção explícita usam a mira do comando imediatamente. O carrinho conserva seu impulso e temporização próprios. Humano e IA usam o mesmo movimento.

No giro espelhado da SIR-242, o sprint com bola muda de eixo no tick 7. O motor anterior ia de (307,0; 0) a (0; −307,0) unidades/s no mesmo tick. A SIR-244 chega a (268,1; −38,9) no tick 7 e a (0; −307,0) no tick 14. O deslocamento da bola no tick do giro cai de 34,9 para 5,7 unidades. Sem bola, a velocidade-alvo chega em 4 ticks andando e em 6 no sprint. Soltar a direção em sprint para em 5 ticks, após 8,91 unidades. O giro de 90° andando avança 7,42 unidades na direção anterior, e inverter em sprint exige 14,12.

---

### Simulação, carga e cortes digitais (SIR-254 a SIR-258)

O servidor agenda os passos de 1/60 s por relógio monotônico, com até oito passos de recuperação por callback. A apresentação usa o relógio dos quadros do navegador e mira 60 FPS. O envio de snapshots segue a cada dois passos. O teste reproduz 3600 ticks em um minuto, diante de 3750 obtidos com o intervalo anterior.

Passe (`J/Z`) e chute (`K/X`) carregam em 200 e 320 ms. A fila mantém a ordem, direção e potência do comando. A aceleração e a frenagem mudam o módulo da velocidade. Um novo comando digital muda o ângulo em um tick. A condução segue por contatos espaçados.

O disparo de chute abre uma janela de 80 ms para pressionar `R` (colocado) ou `J/Z` (corte seco). `R` durante a carga também marca o colocado. O chute forte de fora da área ganha velocidade horizontal e usa impulso vertical menor. Corrida (`E/Shift/Espaço`) junto com `R` cancela a assistência e o toque preparado, mantendo o cursor no receptor. Perda de foco limpa cargas e janela pendente.

### Pressão, arbitragem e condição (SIR-259 a SIR-261)

`J/Z` aciona contenção do atleta ativo e `K/X` indica a dobra enquanto o adversário possui a bola. O servidor descarta a finalização ou o passe se a pressão começou na defesa. A dobra usa o companheiro de linha mais próximo do portador. O cursor continua no atleta ativo durante a pressão e segue a regra de troca por posse no desarme.

O regulamento opcional **Com arbitragem** pode ser escolhido no Solo e na criação de salas LAN. Carrinho lateral ou por trás em contato com o portador recebe cartão. Pela frente, o toque na bola deve preceder ou coincidir com o contato corporal. O segundo amarelo expulsa e persiste até o fim. A falta é cobrada do ponto da infração, também dentro da área, com cobrança automática em quatro segundos. O último cartão faz parte do snapshot recebido por jogadores e espectadores.

Cada atleta tem atributos base por função. O servidor gera uma semente por partida, da qual saem setas estáveis de −2 a +2. Cada grau ajusta os atributos em três pontos. Velocidade e força de chute ganham um bônus adicional a partir de 90. Equilíbrio de pelo menos 90 com vantagem de 12 pontos preserva a posse em contato comum quando o portador está em movimento. O snapshot transmite os perfis aos clientes e o painel de condição exibe as setas na saída de bola e sob consulta durante a partida.

### Validação da SIR-262

Os lances da SIR-242 continuam a referência determinística. No giro de 90°, a bola avança 3,00 unidades no tick 7 e muda de eixo no toque do tick 9. Em Chromium a 720p e loopback, as amostras de 60 s mediram p95 de 16,7 ms em Solo, 16,8 ms em LAN e 16,7 ms em espectador. O resultado detalhado fica em `00-anything/04 - plano de jogabilidade 2026-12-01/sir-262/relatorio.md`. Em 1080p, Solo e LAN ficaram em 16,8 e 16,7 ms. O espectador marcou 33,3 ms com três Canvases ativos e 16,7 ms na repetição com um Canvas ativo. A avaliação jogada segue pendente.

### Condução por toques

A SIR-245 integra posição e atrito da bola entre contatos, inclusive enquanto `ownerId` aponta para o condutor. `BallState.dribble` guarda a distância percorrida pelo atleta desde o toque. A cadência é de 14 unidades andando e 30 em sprint, com retomada antecipada se a bola estiver quase parada. O impulso soma 65 ou 170 unidades/s à velocidade do atleta e segue a direção pedida no contato. Cada toque exige que a bola esteja a até 26 unidades. Soltar a direção amortece a bola ao alcance. A bola exposta pode ser tomada sem carrinho ou ficar livre se passar de 52 unidades, mantendo o último time a tocar. Trocas de posse e reposições limpam o estado de condução.

No lance espelhado da SIR-242, a bola viaja 3,00 unidades no tick do giro, contra 34,92 na v1.1.0 e 5,70 na SIR-244. Ela segue a trajetória anterior até o contato no tick 9. Em trinta ticks em linha reta, o afastamento máximo medido foi de 16,92 unidades andando e 36,75 em sprint. O roteiro e as medições ficam em `00-anything/04 - plano de jogabilidade 2026-12-01/`.

---

### Passe rasteiro ao pé e em corrida

A SIR-246 mira a partir da posição real da bola. A direção pressionada define o cone de assistência. Na ausência de direção explícita, vale a orientação do atleta. O passe escolhe colegas a até 350 unidades e considera o alinhamento tanto na posição atual quanto na prevista, com preferência pela menor distância quando o alinhamento é semelhante. Se faltar um alvo no cone, a bola segue livre na direção escolhida. A previsão usa direção, velocidade e as regras normais de movimento, com os limites do campo e até 24 ticks de antecipação. O passe rasteiro usa a rolagem no chão, com velocidade inicial ajustada à distância e à movimentação do receptor.

No roteiro espelhado da SIR-242, o passe ao pé continua chegando ao ala parado e o domínio passa do tick 7 ao 11. Na corrida transversal, o adversário recolhia no tick 35. Com assistência, o ala recebe no tick 14, com a bola 2,65 unidades à frente no eixo da corrida. Um defensor posto na linha corta o mesmo passe no tick 6 em ambos os lados. Roteiro e medições ficam em `00-anything/04 - plano de jogabilidade 2026-12-01/`.

---

### Primeiro domínio e disputa

A SIR-247 compara a trajetória da bola e o deslocamento dos atletas ao longo de cada tick. O contato exige proximidade no plano e altura de até 28 unidades. A resolução escolhe apenas um candidato pelo instante do contato e pela distância. No empate exato, prefere o time do último toque e depois o ID do atleta para garantir a mesma decisão em qualquer ordem. Paredão e linha de fundo limitam o trecho analisado. O goleiro preserva a restrição da área e o carrinho conserva o empurrão quando vence o contato.

`BallState.reception` registra atleta, tick, altura e resultado do primeiro toque no motor. Direção neutra amortece e a direção comandada orienta. Velocidade relativa alta e comando contrário à trajetória aumentam o impacto. Acima do limite, a bola sobra livre e pode ser disputada pelos outros atletas imediatamente. O atleta que deixou escapar tem dez ticks de recuperação antes de disputar a bola novamente. O registro é limpo na troca de posse, no chute ou na reposição e pode ser substituído pelo contato seguinte.

No lançamento espelhado da SIR-242, o ala domina na descida no tick 44, a 1,86 unidade de altura. Na disputa simultânea, o ala azul ganha no tick 10 com a ordem normal ou invertida. Os dois lados foram verificados. Roteiro e medições ficam em `00-anything/04 - plano de jogabilidade 2026-12-01/`.

---

### Controle antecipado e primeiro toque

A SIR-248 registra o passador, a equipe e o receptor de linha previsto em `BallState.passFlight`. A bola tem até 60 ticks para chegar ao receptor previsto. O cursor acompanha o passe assistido e, com direção neutra, o atleta aproxima-se do ponto previsto. O comando explícito de direção permite ajustar a corrida e orientar o domínio.

Durante o passe aliado, `J/Z` prepara passe de primeira e soltar `K/X` prepara chute de primeira com a carga capturada. Só o receptor previsto pode consumir o comando no contato, até 18 ticks após a entrada. Sem mira direcional, a devolução aponta para o passador. `Q/Tab` limpa os comandos de recepção pendentes, troca o cursor e mantém a escolha manual durante aquele passe. Interceptação, desvio, bola parada e troca de partida descartam o contexto. Perder foco ou trocar a conexão invalida o comando do usuário.

Na tabela espelhada da SIR-242, o cursor chega ao ala no tick 1. O comando do tick 5 gera devolução no contato do tick 10, e o atacante recebe no 16. A SIR-242 exigia outro comando no tick 8 depois do domínio no 7.

---

### Apoio e cobertura da IA

A SIR-249 abre um apoio diagonal quando o portador está pressionado. A IA escolhe um atleta de linha pelo espaço da faixa de passe e pela distância até a posição de apoio. Durante o passe aliado, o receptor da IA procura o ponto previsto, e o passador avança até 42 unidades a partir da origem se a linha estiver livre. A defesa projeta a rolagem e envia um atleta à primeira posição alcançável. Os outros preservam a cobertura de seus papéis. A seleção respeita o atleta sob comando humano e a área do goleiro.

---

### Contatos confirmados no Canvas e no áudio

A SIR-250 registra o tipo, a sequência por partida, o tick, a fração do tick, o ponto da bola e o atleta relacionado em cada contato confirmado. O RoomManager inclui os contatos produzidos desde o último broadcast em `match:snapshot`. Solo, LAN e espectadores da partida recebem a mesma sequência. O buffer mutável de `useSocket.tsx` guarda contatos que chegam entre quadros. O Canvas usa o ponto real de contato na interpolação da bola e troca o cursor na mesma linha do tempo. A posição interpolada alimenta sombra, câmera e oclusão. O áudio toca uma vez por sequência após a interação que libera o áudio do navegador.

---

### Validação da jogabilidade

A SIR-251 compara a tag `v1.1.0` com o candidato `bc39e69` na mesma máquina, em produção local com Chromium headless. Cada janela mede 60 segundos com dez atletas. O candidato ficou em até 20 ms de p95 em Solo nas duas resoluções e LAN em 720p. Com todos os Canvases em uma máquina, espectador 720p, LAN 1080p e espectador 1080p mediram 33,4 ms, 33,3 ms e 49,9 ms. Os três casos mediram 16,7 ms e zero intervalos acima de 33 ms na repetição com um Canvas ativo. A referência ficou em até 16,8 ms no p95 das seis janelas.

Os casos de tabela, domínio orientado, sprint, interceptação e chute de primeira estão cobertos em Vitest. O Playwright verifica o fluxo de teclado e confirmação do contato até o áudio, inclusive a supressão de retransmissão. O relatório, os JSONs e as capturas estão em `00-anything/04 - plano de jogabilidade 2026-12-01/sir-251/`. A avaliação jogada e a aprovação do marco estão pendentes.

---

## 2. Stack técnica

| Camada | Tecnologia | Observações |
| :--- | :--- | :--- |
| **Build & Dev Tool** | **Vite** | ESM nativo; proxy local de `/api` e `/ws` para o servidor Node |
| **Linguagem** | **TypeScript** (`.ts` / `.tsx`) | Tipagem compartilhada entre cliente, motor e servidor (`src/shared/`) |
| **UI Framework** | **React** (v19+) | Telas, menus, lobby, tabela do campeonato, painel admin, histórico e HUD (<= 1Hz) |
| **Roteamento** | **react-router-dom** | `BrowserRouter`, `<Routes>`, `<Route>` e `<Outlet />` (`MainGeral`) |
| **Estilização (UI)** | **styled-components** | **REGRA ESTRITA: ZERO CSS EM `src/` + SUFIXO `Stl` OBRIGATÓRIO** em `src/pages/`, `src/components/` e `src/themes/`. |
| **Motor do Jogo** | **HTML5 Canvas 2D + Web Audio API** (`src/game/`) | **ISENTO de `styled-components` e React state.** Loop dedicado `requestAnimationFrame` a 60fps lendo buffer mutável de snapshots. |
| **Servidor Real-Time** | **Node.js 22+ (`ws`)** (`src/server/`) | Simulação autoritativa 60Hz, broadcast de snapshots 30Hz, API REST e static server em produção |
| **Banco de Dados** | **SQLite (`node:sqlite` / `DatabaseSync`)** | Módulo nativo do Node.js (zero `node-gyp`/C++), WAL ativo, persistido em `./data/brasfut.db` |
| **Orquestração Dev** | **concurrently** + **tsx** | `npm run dev` sobe servidor Node (`:3001`) e Vite (`:5173`) em comando único |
| **Deploy Produção** | **Docker Compose (`node:22-alpine`)** | Porta direta `3055` em `10.90.1.19` (sem tocar na porta `80` ou MySQL `:3306`) |
| **Testes Unitários** | **Vitest** | Física 2.5D, regras de rua, IA, rodadas paralelas, desempate e tags de Jogos Históricos |
| **Testes E2E** | **Playwright** (`@playwright/test`) | Fluxos de UI (Login, Admin, Lobby, Histórico) e smoke test do `<canvas>` |
| **Segurança & SAST** | **Semgrep + `npm audit`** | Executados localmente e no CI (nunca no servidor remoto) |
| **Mapeamento** | **graphify** | Atualizado em paridade com `AGENTS.md` |
| **Qualidade** | **ESLint** | Verificação estática obrigatória antes de concluir tarefas |

> 🚫 **Fronteira Obrigatória React vs. Canvas 2D:**
> 1. **Zero CSS em `src/`:** Nenhum import de `.css` (expurgar `App.css` e `index.css` ao iniciar o Vite).
> 2. **Zero estado de 60fps no React:** Posições `(x, y, z)` de atletas e bola NUNCA entram em `useState` ou `useContext`; ficam exclusivamente em buffers mutáveis consumidos por `src/game/PitchRenderer.ts`.

---

## 3. Comandos principais

| Comando | Descrição |
| :--- | :--- |
| `npm install` | Instala dependências localmente (Node >= 22) |
| `npm run dev` | Inicia servidor Node/WS (`:3001`) + Vite (`:5173`) unificados via `concurrently` |
| `npm run build` | Compila TypeScript e gera bundle de produção em `dist/` |
| `npm start` | Executa o servidor de produção servindo `dist/`, `/api/*` e `/ws` |
| `npm run lint` | Executa verificação estática do ESLint |
| `npm run test:unit` | Executa testes unitários determinísticos (Vitest) |
| `npm run test:e2e` | Executa testes funcionais E2E (Playwright headless) |
| `npm run graphify` | Atualiza o grafo arquitetural em `graphify-out/` |
| `npm audit` | Auditoria de CVEs em dependências |
| `npx semgrep scan --config auto` | Análise estática de segurança (SAST) |

---

## 4. Variáveis de ambiente

Arquivo local: `.env.local` (no `.gitignore`). Template versionado: `.env.example`.

| Variável | Camada | Utilidade | Exemplo |
| :--- | :--- | :--- | :--- |
| `PORT` | Server (Prod) | Porta HTTP/WS em produção Docker | `3055` |
| `SERVER_DEV_PORT` | Server (Dev) | Porta local do backend usada pelo proxy Vite | `3001` |
| `SQLITE_DB_PATH` | Server | Caminho do banco SQLite persistido | `./data/brasfut.db` |
| `INITIAL_ADMIN_USER` | Server | Usuário do admin inicial (seed se tabela `users` vazia) | `admin` |
| `INITIAL_ADMIN_PASS` | Server | Senha do admin inicial (nunca commitar valor real) | `change_me` |
| `COOKIE_SECURE` | Server | Flag `Secure` do cookie (`false` para HTTP LAN `10.90.1.19:3055`) | `false` |
| `VITE_APP_ENV` | Client | Ambiente (`development`, `production`) | `development` |

A interface, o health check e o WebSocket usam a versão declarada no `package.json`.

> ⚠️ **Princípio de Zero Segredos:** Nunca coloque senhas, chaves privadas ou `INITIAL_ADMIN_PASS` em variáveis `VITE_` ou em arquivos do cliente React.

---

## 5. Estrutura de pastas e arquivos

```text
brasFut/
├── 00-anything/                                  # Artefatos EGM, drafts e specs (ignorado no Git/Docker)
│   └── 01 - design brasfut v1 2026-11-27/
│       ├── concepts_brief.md
│       └── design_draft.md
├── AGENTS.md                                     # Fonte da verdade para agentes (este arquivo)
├── CLAUDE.md, GEMINI.md                          # Ponteiros para AGENTS.md
├── .github/copilot-instructions.md               # Ponteiro para AGENTS.md
├── README.md                                     # Documentação humana e guia de deploy Docker
├── package.json, tsconfig.json, tsconfig.server.json, .nvmrc # Config Node >= 22 e builds separados
├── vite.config.ts, vitest.config.ts              # Build frontend + testes unitários
├── playwright.config.ts, eslint.config.js        # Testes E2E + linting
├── Dockerfile, docker-compose.yml                # Deploy isolado node:22-alpine (:3055)
├── .gitignore, .dockerignore, .env.example       # Higiene de repositório e ambiente
├── index.html                                    # Entrada HTML do Vite
├── public/art/athletes.png                       # Atlas original dos uniformes Azul Escuro e Branco
├── data/                                         # Volume local SQLite (ignorado no Git)
├── tests/
│   ├── unit/                                     # Vitest (física 2.5D, regras, campeonato, tags)
│   └── e2e/                                      # Playwright (casca mestre, auth, admin, solo/canvas)
└── src/
    ├── main.tsx, App.tsx, vite-env.d.ts           # Bootstrap: ThemeProvider + GlobalStyled + AppRoutes
    ├── types/styled.d.ts                         # Tipagem DefaultTheme para styled-components
    ├── routes/AppRoutes.tsx                      # BrowserRouter + MainGeral (<Outlet />)
    ├── themes/
    │   ├── GlobalStyled.tsx                      # Reset CSS via createGlobalStyle
    │   └── theme.ts                              # Cores, 3 botões, tipografia, 2 gradientes
    ├── context/AuthContext.tsx                   # Estado global de sessão
    ├── services/api.ts                           # Cliente REST centralizado (credentials: include)
    ├── hooks/
    │   ├── useSocket.ts                          # WebSocket (/ws) + buffer mutável de snapshots
    │   └── useKeyboardControls.ts                # Teclado puro 8 direções (WASD/Setas + J/K/L ou Z/X/C)
    ├── components/
    │   └── MatchCanvas/index.tsx                 # Wrapper Canvas + HUD <=1Hz (*Stl)
    ├── pages/
    │   ├── Outlet/index.tsx                      # MainGeral (Header, <Outlet />, Footer fixos)
    │   ├── Login/index.tsx                       # Autenticação restrita
    │   ├── Home/index.tsx                        # Lobby: Solo vs Bot + Salas LAN
    │   ├── Room/index.tsx                        # Sala LAN: 1v1, Campeonato Paralelo, Espectador/Placar
    │   ├── Solo/index.tsx                        # Partida Solo 5x5 contra Bot
    │   ├── History/index.tsx                     # Rankings PvP vs Solo + Jogos Históricos
    │   └── Admin/index.tsx                       # Painel Admin (criar contas, reset senha, ativar/desativar)
    ├── game/                                     # Motor Canvas 2D + Web Audio (ISENTO de styled-components)
    │   ├── AthleteSprites.ts                     # Atlas, oito direções e passada por distância
    │   ├── PitchProjection.ts                    # Projeção lateral e câmera móvel de 75%
    │   ├── PitchRenderer.ts                      # Cena em camadas, oclusão, traves e indicadores
    │   └── SoundEffects.ts                       # Síntese de áudio arcade (Web Audio API)
    ├── shared/                                   # Código puro compartilhado (Client + Server + Vitest)
    │   ├── constants.ts                          # Campo 1200x700, times Azul Escuro e Branco, física
    │   ├── types.ts                              # Tipos de estado, snapshots, salas e protocolo WS
    │   ├── tournament.ts                         # Circle Method paralelo + critérios de desempate
    │   ├── historicTags.ts                       # Avaliador determinístico de Jogos Históricos
    │   └── engine/
    │       ├── physics.ts                        # Loop determinístico 60Hz (paredão, escanteio, pausa)
    │       └── ai.ts                             # IA posicional 5x5 (GK, DEF, ALA_N, ALA_S, ATA)
    └── server/                                   # Backend Node.js (REST + WS + SQLite)
        ├── version.ts                            # Versão do package.json para REST e WebSocket
        ├── index.ts                              # Bootstrap HTTP + WS + static server (dist/)
        ├── db.ts                                 # node:sqlite (DatabaseSync), schema, seed admin e queries
        ├── auth.ts                               # scryptSync, sessões, cookie HttpOnly e auth no WS upgrade
        ├── routes.ts                             # Endpoints /api/auth/*, /api/admin/*, /api/stats/*
        └── rooms.ts                              # Salas LAN, Solo via WS, partidas 60Hz paralelas e desconexão
```

---

## 6. Regras de negócio e jogo (v1)

1. **Times:** Apenas dois times na v1 — **Azul Escuro** (`#0b2545`) e **Branco** (`#f8f9fa`).
2. **Formato 5x5 e Regras de Rua:** O regulamento de rua é o padrão, sem impedimento, faltas, cartões ou pênaltis, **paredão lateral sólido** (sem lateral) e **linha de fundo aberta** (gol, escanteio com timer de 6 s ou tiro de meta com cobrança automática em 2 s).
3. **Duração:** Selecionável entre **5, 7 ou 10 minutos** (dois tempos com troca de lado).
4. **Controles (v1):** Apenas teclado na partida (`WASD`/Setas + `J/Z` passe/troca, `Q/Tab` troca de jogador sem a bola, `K/X` chute com barra de força, `L/C` lançamento/carrinho, `E/Shift/Espaço` corrida, `R` modificador, `P/Escape` pausa). Controle USB fica para fase futura.
5. **Campeonato com Rodadas Paralelas (3 a 5 jogadores):**
   * 3 jogadores: 3 rodadas (1 jogo + 1 folga).
   * 4 jogadores: 3 rodadas (**2 jogos simultâneos**, ninguém parado).
   * 5 jogadores: 5 rodadas (**2 jogos simultâneos** + 1 jogador de folga alternando entre assistir ao vivo ou ver placar/tabela).
   * Desempate: `Pontos → Saldo de Gols → Gols Pró → Confronto Direto`; empate duplo em 1º gera **Final Decisiva**.
6. **Pausa e Desconexão:**
   * Pausa manual efetiva apenas na próxima bola parada (escanteio, tiro de meta, gol ou intervalo).
   * Queda involuntária pausa a partida automaticamente e libera ao **host da sala** as opções: *Aguardar Reconexão*, *W.O. (3–0)* ou *Reiniciar Partida*.
7. **Estatísticas e Jogos Históricos:**
   * Rankings e recordes **Solo** e **PvP LAN** são estritamente separados.
   * Tags automáticas em jogos PvP sem W.O.: `VIRADA_HISTORICA` (déficit >= 2), `CHUVA_DE_GOLS` (total >= 8 ou empate >= 6), `GOLEADA` (diferença >= 5) e `FINAL_DECISIVA`.

---

## 7. Convenções de código

* **Sufixo `Stl` obrigatório:** Todo styled-component em `src/pages/`, `src/components/` e `src/themes/` DEVE terminar com `Stl` (ex.: `ContainerGeralStl`, `BotaoAcaoStl`, `HudPlacarStl`). Use props transitórias com `$` (`$isActive`, `$variant`).
* **Tema padronizado (`src/themes/theme.ts`):** Deve conter `colors`, os 3 botões (`primary`, `secondary`, `outline`), `typography` (`title`, `subtitle`, `body`, `caption`), os 2 gradientes (`primary`, `surface`), `spacing` e `borderRadius`.
* **Nomenclatura:** Páginas/Componentes em `PascalCase` com `index.tsx`; Hooks em `camelCase` (`use...`); Contexts com sufixo `Context`.

---

## 8. Estratégia de Testes (Vitest + Playwright Inteligente)

* **Vitest (`npm run test:unit`):** Obrigatório para toda regra determinística em `src/shared/` (física, paredão, escanteio, pausa em bola parada, rodadas paralelas, desempate e tags de Jogos Históricos).
* **Playwright (`npx playwright test`):** Obrigatório para fluxos críticos de UI (casca mestre `MainGeral`, login/redirecionamento, CRUD do Painel Admin, histórico e smoke test de montagem do `<canvas data-testid="match-canvas">` sem erros de console). Não criar testes Playwright para ajustes cosméticos de estilo ou textos estáticos.

| Parâmetro | Detecção da Máquina Atual (Atualizado em 2026-12-01) |
| :--- | :--- |
| **Sistema Operacional Detectado** | Windows (PowerShell) |
| **Node.js / npm Locais** | Node `v26.1.0` / npm `11.13.0` (Docker prod: `node:22-alpine`) |
| **Variável `PLAYWRIGHT_BROWSERS_PATH`** | `C:\Users\renato.lima\AppData\Local\ms-playwright` |
| **Componentes Validados no Ambiente** | `chromium-1248`, `chromium-1254`, `chromium-1255`, `chromium_headless_shell-*`, `ffmpeg-1013`, `winldd-1007` |
| **Reutilização Global Ativa** | Sim (evitar downloads duplicados em `node_modules`) |

---

## 9. Estratégia de Segurança

* Rodar `npm audit` e `npx semgrep scan --config auto` ao instalar novas libs, alterar autenticação/sessões ou criar novas variáveis de ambiente.
* Senhas com `crypto.scryptSync` + sal aleatório; sessões via cookie `HttpOnly` + `SameSite=Lax` (`COOKIE_SECURE` configurável via `.env` para HTTP LAN); validação obrigatória no HTTP e no handshake WebSocket.
* Proibido `dangerouslySetInnerHTML` sem sanitização e proibido segredos em `VITE_`.

---

## 10. Cuidados e armadilhas comuns

1. **60fps dentro do React:** Nunca coloque estado de física/posições da partida em `useState`/`useContext`; use `ref` mutável + `PitchRenderer`.
2. **Edição no servidor `10.90.1.19`:** Nunca edite código ou rode `npm` diretamente em `10.90.1.19`. Use apenas GitHub + Docker Compose na porta `:3055`.
3. **Cookies `Secure` em HTTP LAN:** Em `http://10.90.1.19:3055`, `COOKIE_SECURE=true` impede o login. Mantenha `COOKIE_SECURE=false` no `.env` da LAN.
4. **Arquivos soltos na raiz:** Todo relatório EGM, spec ou rascunho vai em `00-anything/{seq} - {nome} {data}/`.
5. **Esquecer `Stl`, `AGENTS.md` ou `graphify`:** Toda alteração estrutural exige atualização simultânea do `AGENTS.md` (com histórico) e do mapa `graphify`.

---

## 11. Checklist para agentes ao finalizar uma tarefa

* [ ] Nenhum rascunho, spec ou relatório EGM solto na raiz (todos em `00-anything/{seq} - {nome} {data}/`).
* [ ] 100% dos styled-components em `src/pages/`, `src/components/` e `src/themes/` terminam com `Stl` e não há nenhum import `.css` em `src/`.
* [ ] Motor do jogo (`src/game/`) isolado de React state (zero re-render a 60fps).
* [ ] `npm run dev` sobe backend e frontend unificados via `concurrently`.
* [ ] `npm run lint`, `npm run build` e `npm run test:unit` executados sem erros.
* [ ] `npx playwright test` executado com sucesso quando houver alteração de rotas, auth, admin ou fluxos críticos.
* [ ] `npm audit` verificado se houve novas dependências; zero segredos em `src/` ou `VITE_`.
* [ ] `npm run graphify` executado e `AGENTS.md` (incluindo histórico abaixo) atualizado.
* [ ] Branch dedicada (`feature/...`, `fix/...`) com commits semânticos enviada ao GitHub (`git push -u origin <branch>`), respeitada a exceção única de Initial Commit na `main`.

---

## 📜 Histórico de alterações deste arquivo

| Data | Responsável | Alteração Realizada |
| :--- | :--- | :--- |
| 2026-12-01 | Agente IA | Criação inicial do `AGENTS.md` do **Brasfut v1** adaptado do modelo base web para arquitetura híbrida (React + styled-components na UI, Canvas 2D + Web Audio no motor do jogo, servidor Node/WS + `node:sqlite`, Vitest + Playwright, SemVer, Linear `P-SIR-9` e deploy Docker em `10.90.1.19:3055`), além dos ponteiros `CLAUDE.md`, `GEMINI.md` e `.github/copilot-instructions.md`. |
| 2026-12-01 | Agente IA | **SIR-228 (v0.0.1):** Setup inicial do repositório (configs, scripts `concurrently`, `Dockerfile`/`docker-compose.yml`, `MainGeral`/`Home` genéricos, servidor `node:http` + `ws` `/api/health`, `vite-env.d.ts`, `styled.d.ts` e teste E2E Playwright inicial). |
| 2026-12-01 | Agente IA | **SIR-229:** Implementação de `src/shared/constants.ts`, `src/shared/types.ts` (tipos de estado, `MatchSnapshot` e protocolo WS) e `src/shared/engine/physics.ts` (física 2.5D 60Hz, paredão lateral, gol/escanteio/tiro de meta, pausa em bola parada e troca de lado). |
| 2026-12-01 | Agente IA | **SIR-230 (v0.1.0):** Implementação de `src/shared/engine/ai.ts`, `src/shared/tournament.ts`, `src/shared/historicTags.ts` e suíte Vitest (`tests/unit/engine.test.ts`, `tests/unit/tournament.test.ts`). |
| 2026-12-01 | Agente IA | **SIR-231:** Implementação de `src/server/db.ts` (`node:sqlite`, `WAL`, seed admin, `matches` anulável), `src/server/auth.ts` (`scryptSync`, SHA-256 sessions, rate limit), `src/server/routes.ts` (`/api/auth/*`, `/api/admin/*`, `/api/stats/summary`), auth no WS `upgrade` e `tests/unit/db.test.ts`. |
| 2026-12-01 | Agente IA | **SIR-232 (v0.4.0):** Implementação de `src/server/rooms.ts` (`RoomManager` com salas LAN, Solo via WS, partidas paralelas 60Hz, snapshots 30Hz, espectadores, pausa em bola parada, desconexão controlada pelo host) + integração em `src/server/index.ts` e `tests/unit/rooms.test.ts`. |
| 2026-12-01 | Agente IA | **SIR-233:** Implementação de `src/services/api.ts`, `src/context/AuthContext.tsx`, `src/hooks/useSocket.tsx`, `src/hooks/useKeyboardControls.ts`, `src/pages/Login/index.tsx`, rotas protegidas em `AppRoutes.tsx`, `MainGeral` com badge `WS: Online`/`Offline` e E2E Playwright com login + WS. |
| 2026-12-01 | Agente IA | **SIR-234:** Implementação de `src/game/PitchRenderer.ts` (Canvas 2D com altura `z`, sombras, mureta lateral e traves 2.5D), `src/game/SoundEffects.ts` (Web Audio API) e `src/components/MatchCanvas/index.tsx` (HUD <= 4Hz, `data-testid="match-canvas"`). |
| 2026-12-01 | Agente IA | **SIR-235:** Implementação das telas completas em `src/pages/Home`, `src/pages/Solo`, `src/pages/Room`, `src/pages/History` e `src/pages/Admin`, integração em `src/routes/AppRoutes.tsx` e atualização do E2E `tests/e2e/rotas.spec.ts`. |
| 2026-12-01 | Agente IA | **SIR-236 (v1.0.0):** E2E completo em `tests/e2e/rotas.spec.ts` (login, Admin CRUD, Histórico, Solo `<canvas>` e saída ao Lobby), correções de jogabilidade (passe, troca automática, `Q/Tab`, área do goleiro), auditorias `npm audit --omit=dev` (0 vulns) e `semgrep` (0 findings), atualização `graphify-out/` (517 nós) e release `v1.0.0`. |
| 2026-12-01 | Agente IA | Planejamento pós-v1.0.0 registrado nas issues SIR-237 a SIR-241, com dependências, arquivos previstos, critérios de aprovação visual e validação do marco proposto v1.1.0. |
| 2026-12-01 | Agente IA | **SIR-237:** Protótipo local das câmeras fixa e móvel, com animação sincronizada e duas capturas. Câmera B aprovada por Renato. |
| 2026-12-01 | Agente IA | **SIR-238:** Câmera lateral móvel de 75% da largura na lateral próxima, com zona morta, amortecimento e limites. Projeção compartilhada por marcações, traves, atletas, bola e sombras no Canvas. Testes de projeção em 	ests/unit/projection.test.ts. |
| 2026-12-01 | Agente IA | **SIR-239:** Atlas original em `public/art/athletes.png` com cinco vistas-base por uniforme, espelhamento para oito direções, pose parada e quatro quadros de corrida por vista. `AthleteSprites.ts` seleciona a pose pela direção do snapshot e pela distância interpolada, com pivô nos pés. O build Docker copia `public/`. Vitest cobre direções, passada e reposicionamento. |
| 2026-12-01 | Agente IA | **SIR-240:** Composição do Canvas com sombras e candidato de Q/Tab no gramado, atletas ordenados pelos pés interpolados e bola aérea ordenada por posição e altura. Rede ao fundo e segmentos de postes/travessa na cena. Cursor, fôlego e carga sobre o atleta. MatchCanvas inicializa o atlas compartilhado e o renderizador usa representação alternativa em caso de falha. |
| 2026-12-01 | Agente IA | **SIR-241:** Medições e capturas de Solo, LAN e espectador em 720p e 1080p. Vitest cobre redimensionamento e Playwright cobre Q/Tab, carga de chute e fallback do atlas a 390 px. |
| 2026-12-01 | Agente IA | **SIR-252 (v1.1.0):** Câmera móvel, atlas dos atletas, oclusão e indicadores reunidos na tag de entrega. A versão da interface, da API e do WebSocket vem do package.json. Deploy LAN via Docker Compose a partir da tag. |
| 2026-12-01 | Agente IA | **SIR-242:** Referência da v1.1.0 com seis lances espelhados e teste de input entre ticks. Resultados registrados na seção de jogabilidade e roteiro local em 00-anything. |
| 2026-12-01 | Agente IA | **SIR-243:** Ações do teclado são emitidas uma vez, enfileiradas com a direção do toque e consumidas em ordem. Cobertura de toques entre ticks, troca de conexão, troca de sala e cancelamento ao perder o foco. |
| 2026-12-01 | Agente IA | **SIR-244:** Aceleração, frenagem e giro vetorial em oito direções para humano e IA. Comparação do giro de 90° com os mesmos comandos da SIR-242. |
| 2026-12-01 | Agente IA | **SIR-245:** Condução por contatos espaçados, toques mais longos no sprint, disputa da bola exposta e retomada após parada. Giro de 90°, inversão, paredão e reposição verificados no Vitest. |
| 2026-12-01 | Agente IA | **SIR-246:** Passe rasteiro ao pé e antecipação limitada para colegas em corrida. Cone direcional, passe livre e interceptação verificados nos lances espelhados da SIR-242. |
| 2026-12-01 | Agente IA | **SIR-247:** Primeiro domínio amortecido, orientado ou com sobra conforme o contato. Lançamento e disputa simultânea da SIR-242 verificados com as ordens normal e invertida. |
| 2026-12-01 | Agente IA | **SIR-248:** Controle antecipado em passe, devolução e chute de primeira, janela do comando e cancelamento por interceptação ou troca manual. |
| 2026-12-01 | Agente IA | **SIR-249:** Apoio diagonal, continuidade do passador, interceptação projetada e cobertura por função, verificados em 2 contra 1 espelhado no 5x5. |
| 2026-12-01 | Agente IA | **SIR-250:** Contatos confirmados entre snapshots orientam som, trajetória e cursor no Canvas. Sequências verificadas em Solo, LAN e espectador. |
| 2026-12-01 | Agente IA | **SIR-251:** Comparação de desempenho em Solo, LAN e espectador e verificação Playwright da reprodução única do áudio. Avaliação jogada do candidato pendente. |
| 2026-12-01 | Agente IA | **SIR-253:** Tiro de meta com cobrança automática em 2 s e teste de expiração no tick 120. O escanteio usa 6 s. |
| 2026-12-01 | Agente IA | **SIR-254:** Relógio monotônico em passos fixos e apresentação limitada a 60 FPS. |
| 2026-12-01 | Agente IA | **SIR-255:** Potência de passe e chute no teclado, com barra de carga e preservação do primeiro toque. |
| 2026-12-01 | Agente IA | **SIR-256:** Cortes digitais imediatos em oito direções e verificação espelhada da condução. |
| 2026-12-01 | Agente IA | **SIR-257:** Finalizações de longa distância e chute colocado com janela de modificador. |
| 2026-12-01 | Agente IA | **SIR-258:** Super Cancel e corte seco de chute, com tratamento de fila e testes de teclado. |
| 2026-12-01 | Agente IA | **SIR-259:** Contenção, dobra e bloqueio de ação de ataque iniciada como pressão. |
| 2026-12-01 | Agente IA | **SIR-260:** Regulamento opcional com faltas, cartão e expulsão, exibido no Canvas. |
| 2026-12-01 | Agente IA | **SIR-261:** Perfis dos atletas, condição por partida e setas sincronizadas por snapshot. |
| 2026-12-01 | Agente IA | **SIR-262:** Regressões determinísticas e medições a 720p e 1080p em Solo, LAN e espectador. Avaliação jogada pendente. |
