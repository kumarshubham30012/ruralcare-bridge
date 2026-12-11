# RuralCare Bridge — Coding Standards

## 1. General Engineering Rules

- **Phase discipline (`AGENTS.md`):** Work one phase at a time; inspect existing files before editing; never rewrite working files needlessly.
- **TypeScript strictness:** Both client (`tsconfig.app.json`) and server (`server/tsconfig.json`) use `"strict": true`, `noUnusedLocals`, `noUnusedParameters`, and zero `any` types unless explicitly justified with a comment and runtime guard.
- **Zero secrets in frontend:** Never reference server secrets, database URLs, or private keys in `src/` or `VITE_*` variables (`AGENTS.md`).
- **Maintain documentation & comments:** Preserve existing comments/docstrings unrelated to changes; document non-obvious *why* (especially sync invariants and safety boundaries), not obvious *what*.

---

## 2. Frontend Conventions (`src/`)

- **Framework:** React 19 functional components + TypeScript + Tailwind CSS.
- **Component structure:**
  - Keep components small and single-purpose; separate UI presentation from IndexedDB/API side effects (`src/offline/`, `src/api/`, `src/hooks/`).
  - Every interactive button/input intended for rural patients or frontline workers must meet minimum `44x44px` touch targets, visible focus rings, and plain-language labels (`RESEARCH_NOTES.md` §2 **[VERIFY]**, §4).
- **Offline safety in UI:**
  - Never block form submission on network requests for offline-capable flows; write to IndexedDB outbox first and surface synchronous feedback (`Saved Offline` / `Pending Sync`).
  - Always label AI sections **`Draft`** and simulated video/audio sections **`SIMULATED`**.
- **Validation & types:** Share canonical TypeScript DTOs and Zod schemas (or aligned types) between client validation and API expectations.

---

## 3. Backend Conventions (`server/src/`)

- **Architecture:** Thin Express route handlers -> input validation (Zod) -> service layer -> parameterized PostgreSQL repository layer (`pg`).
- **Database safety:**
  - **Always** use parameterized queries (`$1, $2...`). Never concatenate user input into SQL strings.
  - Wrap multi-step sync operations, conflict creation, and consultation finalization in explicit `BEGIN ... COMMIT / ROLLBACK` transactions.
  - Never issue `UPDATE` or `DELETE` against `clinical_observations` or `audit_logs` in application services.
- **Auth & RBAC:**
  - Every non-public route must apply `requireAuth` and explicit `requireRole([...])` middleware before accessing database resources.
  - Doctor clinical endpoints must additionally enforce `requireVerifiedDoctor`.
- **Error handling:** Centralized Express error middleware returning consistent JSON `{ error: { code, message, details? } }` without leaking stack traces or SQL internals in production mode.

---

## 4. Naming & Git Conventions

- **Files:** `PascalCase.tsx` for React components; `camelCase.ts` for utilities, hooks, services, and routes; `NNN_description.sql` (e.g., `001_initial_schema.sql`) for sequential PostgreSQL migrations.
- **Identifiers:** `snake_case` in PostgreSQL columns/tables and JSON wire payloads where matching DB entities (or consistent documented mapping), `camelCase` in TypeScript variables/functions.
- **Commits & Reporting (`AGENTS.md`):**
  - Keep commits scoped to a single phase or logical fix.
  - Never commit `.env`, `node_modules/`, `dist/`, or real personal/patient data.
  - Every phase completion report must list: exact files changed, commands actually run, real test results observed, and open issues.
