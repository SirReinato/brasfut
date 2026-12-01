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

## Deploy em `10.90.1.19:3055`

O servidor `10.90.1.19` executa o projeto exclusivamente via Docker Compose:

```bash
git checkout <tag>
docker compose up -d --build
```
