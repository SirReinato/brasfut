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
- **Passe (segurar para força) / Trocar (sem bola):** `J` ou `Z`
- **Trocar Jogador (sem bola):** `Q` ou `Tab`
- **Chute (segurar para força):** `K` ou `X`
- **Lançamento / Carrinho:** `L` ou `C`
- **Corrida:** `E`, `Shift` ou `Espaço`
- **Chute colocado:** toque `R` durante a carga de chute ou até 80 ms após soltar
- **Super Cancel:** pressione corrida e `R` juntos para cancelar o toque preparado e assumir o movimento do receptor
- **Corte seco:** pressione `J/Z` enquanto carrega o chute ou até 80 ms após soltar e indique o lado do corte
- **Pausa (bola parada):** `P` ou `Esc`

Passe e chute usam a duração da tecla para definir a força. As barras enchem em 200 ms e 320 ms, respectivamente. Troca dedicada, lançamento e carrinho são registrados na pressão. Soltar o chute abre uma janela de 80 ms para o colocado ou o corte seco. Ao perder o foco, o jogo cancela a carga e os comandos pendentes.

O atleta acelera em linha reta. Ao mudar de direção, corta para um dos oito ângulos no próximo passo. Soltar o direcional aciona a frenagem. O chute forte de fora da área é mais rápido e baixo. O colocado busca o gol com uma trajetória mais alta e menor velocidade.

Andando, o atleta mantém a bola perto com toques curtos. Em sprint, adianta a bola, o que dá ao adversário a chance de interceptar sem carrinho. Solte a direção para amortecer a bola se ela estiver ao alcance. Se o toque já a levou adiante, alcance-a para recuperar a posse.

Em `J/Z`, a assistência serve ao pé de um colega parado ou à frente de quem corre. A direção pressionada escolhe o lado do passe, inclusive para trás. Se faltar um colega naquela direção, a bola segue livre.

Na recepção da bola, deixe a direção neutra para amortecer ou pressione a direção desejada para orientar o primeiro toque do atleta controlado. Uma bola forte pode escapar, especialmente ao mudar sua trajetória contra o movimento.

O cursor acompanha o receptor de um passe assistido. Durante a viagem da bola, use a direção para ajustar a recepção, solte `J/Z` para preparar um passe de primeira ou solte `K/X` para preparar um chute de primeira com a carga acumulada. Sem direção, o passe de primeira mira no passador. Use `Q/Tab` para cancelar o toque preparado e escolher outro atleta, ou combine corrida e `R` para cancelar a assistência mantendo o receptor ativo.

Sem a bola, segure `J/Z` para conter o adversário com o atleta ativo e `K/X` para trazer o segundo marcador. As duas teclas juntas pressionam com dois atletas. Soltar encerra a assistência de marcação.

Em Solo ou ao criar uma sala LAN, escolha **Com arbitragem** para cobrar faltas e aplicar cartões em carrinhos perigosos. A falta é cobrada no ponto da entrada, inclusive dentro da área. O segundo amarelo expulsa o atleta. **Regras de rua** é a opção padrão. As setas de condição ficam acima do campo e indicam o ajuste de equilíbrio, velocidade e força de chute para aquela partida.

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

O triângulo amarelo identifica o atleta ativo. O anel tracejado indica o candidato a Q/Tab quando o time está sem a bola. Acima do atleta ativo ficam o fôlego e, ao segurar J/Z ou K/X, a carga da ação.

O Playwright também verifica os comandos Q/Tab, a barra de carga e a entrada no Modo Solo em viewport de 390 px com o atlas indisponível. As medições da apresentação 2.5D estão na seção da SIR-241 do AGENTS.md.
