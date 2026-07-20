# R2DN — Frontend (Next.js 15)

Frontend do sistema R2DN (RN Gerenciadora), migrado do `ProjetoCRU` (React+Vite+Firebase)
para a stack corporativa BPM: **Next.js 15 (App Router) + React 19 + Tailwind v4 + React Query + Axios**.

O **visual é portado fielmente** do `ProjetoCRU` (mesmas classes Tailwind, fontes Inter/Montserrat/JetBrains Mono,
mesmo `index.css`). A camada de dados Firebase/Firestore foi substituída pela API do backend R2DN,
acessada **sempre via BFF** (nunca direto do browser).

## Arquitetura

```
Componente → Hook (React Query) → Service → /api/proxy/... → [Next BFF] → Backend Express → PostgreSQL
```

- **BFF / Proxy:** `src/app/api/proxy/[...path]/route.js` repassa chamadas ao backend injetando o JWT.
- **Auth (cookies httpOnly):** `src/app/api/auth/{login,logout,me,refresh}/route.js`.
  O browser nunca vê o token — fica em cookie httpOnly (`r2dn_access` / `r2dn_refresh`).
- **Proteção de rotas:** `src/middleware.js` redireciona para `/auth/login` sem sessão.
- **Contextos:** `AuthContext` (sessão via `/api/auth/me`) e `PermissionContext`
  (`hasPermission('modulo:acao')` — espelho da regra RBAC do backend; segurança real é no backend).

## Estrutura

```
src/
├── middleware.js
├── app/
│   ├── layout.js  providers.js  globals.css  page.js
│   ├── api/auth/{login,logout,me,refresh}/route.js
│   ├── api/proxy/[...path]/route.js
│   ├── auth/login/page.js                 ← Login portado (visual idêntico)
│   └── (app)/                             ← grupo autenticado (Header + Sidebar)
│       ├── layout.js
│       ├── dashboard/page.js
│       ├── cotacoes/{page, novo, [id]}/   + components/CotacaoEditor.jsx
│       ├── controles/{page, novo, [id]}/  + components/ControleEditor.jsx
│       ├── configuracoes/{page, usuarios} + components/
│       └── pendencias/page.js
├── components/{layout, ui}
├── context/{AuthContext, PermissionContext}
├── lib/{api.js, backend.js, queryClient.js}
├── services/{auth,cotacoes,controles,configuracoes,usuarios,dashboard}Service.js
└── utils/{formatters, prazo}.js
```

## Como rodar

Pré-requisito: o **backend** R2DN rodando (default `http://localhost:3002`).

```bash
cp .env.local.example .env.local   # se aplicável; ver .env.local
npm install
npm run dev                         # sobe em http://localhost:3001
```

> A porta padrão foi ajustada para **3001** para não conflitar com o Vite do `ProjetoCRU` (3000).
> O backend a atinge apenas via `BACKEND_URL` (server-side). Ajuste em `.env.local`.

### Login inicial
Use o admin criado pelo `seed:admin` do backend. No ambiente atual:
- **E-mail:** `financeiro@rngerenciadora.com.br`
- **Senha:** definida no `.env` do backend (`ADMIN_SENHA`).

## Variáveis de ambiente (`.env.local`)
- `BACKEND_URL` — URL do backend R2DN (usada só no servidor Next).

## Notas
- Cotações/Controles usam contrato de domínio em **camelCase** (igual ao `types.ts` original).
- Estado de servidor via React Query (invalidation após mutação; sem `onSnapshot`).
- Removidos da origem: Firebase Auth, hashes SHA-256, senha em localStorage, credenciais no cliente.
