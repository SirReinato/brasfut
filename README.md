# Brasfut

Jogo de futebol arcade 5x5 em 2D (sensação 2.5D) para navegador em rede local (LAN), hospedado via Docker em `10.90.1.19:3055`.

## Stack

- **Frontend UI:** React, TypeScript, Vite, `react-router-dom`, `styled-components` (`*Stl`, zero `.css` em `src/`)
- **Motor do Jogo:** HTML5 Canvas 2D + Web Audio API (`src/game/`)
- **Backend Real-Time:** Node.js 22+ (`node:http`, `ws`, `node:sqlite`)
- **Testes & Qualidade:** Vitest, Playwright, ESLint, Semgrep, `graphify`

## Comandos Locais

```bash
npm install          # Instala dependências
npm run dev          # Sobe backend (:3001) + frontend Vite (:5173) via concurrently
npm run build        # Compila TypeScript (client + dist-server) e gera dist/
npm start            # Executa build de produção (node dist-server/server/index.js)
npm run lint         # Verifica ESLint
npm run test:unit    # Executa testes unitários (Vitest)
npm run test:e2e     # Executa testes E2E (Playwright)
npm run graphify     # Atualiza mapa arquitetural em graphify-out/
```

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` (desenvolvimento) ou `.env` (Docker).

## Controles (Teclado)

- **Mover:** `W A S D` ou `Setas`
- **Passe / Trocar (sem bola):** `J` ou `Z`
- **Trocar Jogador (sem bola):** `Q` ou `Tab`
- **Chute (segurar para força):** `K` ou `X`
- **Lançamento / Carrinho:** `L` ou `C`
- **Corrida:** `Shift` ou `Espaço`
- **Pausa (bola parada):** `P` ou `Esc`

Toques rápidos em passe, troca, lançamento e carrinho são registrados na pressão da tecla. O chute é registrado ao soltar. Segurar uma tecla de ação enquanto muda a direção gera um único comando. Ao perder o foco, o jogo cancela comandos pendentes e a carga do chute.

O atleta reage no primeiro passo e acelera até a velocidade de corrida. Frear e inverter em sprint exigem espaço. Uma direção pressionada junto ao passe, chute ou lançamento orienta a ação imediatamente durante o giro.

Andando, o atleta mantém a bola perto com toques curtos. Em sprint, adianta a bola, o que dá ao adversário a chance de interceptar sem carrinho. Solte a direção para amortecer a bola se ela estiver ao alcance. Se o toque já a levou adiante, alcance-a para recuperar a posse.

Em `J/Z`, a assistência serve ao pé de um colega parado ou à frente de quem corre. A direção pressionada escolhe o lado do passe, inclusive para trás. Se faltar um colega naquela direção, a bola segue livre.

Na recepção da bola, deixe a direção neutra para amortecer ou pressione a direção desejada para orientar o primeiro toque do atleta controlado. Uma bola forte pode escapar, especialmente ao mudar sua trajetória contra o movimento.

O cursor acompanha o receptor de um passe assistido. Durante a viagem da bola, use a direção para ajustar a recepção, `J/Z` para preparar um passe de primeira ou solte `K/X` para preparar um chute de primeira com a carga acumulada. Sem direção, o passe de primeira mira no passador. Use `Q/Tab` para cancelar o toque preparado e escolher outro atleta.

O áudio acompanha os contatos confirmados da bola, inclusive no modo espectador. Clique ou pressione uma tecla na página para liberar o áudio no navegador.

A cobrança automática do tiro de meta leva 2 segundos. O escanteio é cobrado automaticamente após 6 segundos.

## Deploy em `10.90.1.19:3055`

O servidor `10.90.1.19` executa o projeto exclusivamente via Docker Compose (`COOKIE_SECURE=false` no `.env` para HTTP LAN):

```bash
git fetch --tags
git checkout --detach v1.1.0
docker compose up -d --build
```

A versão exibida na interface e retornada por `/api/health` vem do `package.json`. Para voltar à versão anterior, faça checkout de `v1.0.0` e execute novamente o Compose.

## Câmera da partida

A câmera lateral acompanha a posição da bola no gramado. O enquadramento cobre 75% da largura do campo na lateral mais próxima, com uma zona morta que evita deslocamentos a cada toque. As teclas de movimento seguem os eixos da tela quando os times trocam de lado.

Os atletas usam o atlas original em `public/art/athletes.png`. O Vite inclui o PNG no build e a imagem Docker inclui `public/` na etapa de compilação.

O triângulo amarelo identifica o atleta ativo. O anel tracejado indica o candidato a Q/Tab quando o time está sem a bola. Acima do atleta ativo ficam o fôlego e, ao segurar K/X, a carga de chute.

O Playwright também verifica os comandos Q/Tab, a barra de carga e a entrada no Modo Solo em viewport de 390 px com o atlas indisponível. As medições da apresentação 2.5D estão na seção da SIR-241 do AGENTS.md.
