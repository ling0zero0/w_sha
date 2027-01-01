# Repository Guidelines

## Project Structure & Module Organization

This repository is a pnpm workspace for a LAN Werewolf game.

- `apps/web/`: React and Vite client. UI code lives in `src/`; browser-ready images belong in `public/assets/`.
- `apps/server/`: Fastify and Socket.IO server. Room state, network selection, runtime controls, and socket handlers live in `src/`.
- `packages/shared/`: Zod schemas, shared types, and client/server event contracts. Add cross-boundary payload definitions here before using them in either app.
- `tests/e2e/`: Playwright workflows spanning the host and mobile player views.
- `docs/`: product requirements, game rules, architecture, and the staged roadmap. This folder is local-only and git-ignored; it is not published to GitHub.
- `assets/source/`: source artwork awaiting integration; do not reference it directly from production UI.
- `assets/screenshots/`: README UI screenshots referenced by `README.md`.
- `config/`: Biome, TypeScript base/e2e, and Playwright configs; scripts pass their paths explicitly.
- `tools/`: Windows double-click entry points (start, stop, package).
- `scripts/`: grouped into `verify/`, `package/`, `assets/`, `dev/`, and `lib/`.

Keep unit and integration tests next to their implementation as `*.test.ts` or `*.test.tsx`. End-to-end Playwright tests use `*.spec.ts` under `tests/e2e/`. Avoid committing generated `dist/`, Playwright output, or dependency directories.

## Documentation Authority and Global Constraints

- This file is the repository-wide source for engineering workflow, code style, and verification expectations. `docs/` is intentionally local-only and Git-ignored. Keep that boundary unless the user explicitly changes the repository publishing policy.
- Use the current document for each domain. `docs/product.md` defines product scope, `docs/game-rules.md` defines gameplay semantics, `docs/architecture.md` defines technical and privacy boundaries, and `docs/design-system.md` defines visual rules. `apps/web/src/styles/tokens.css` and `corepack pnpm verify:design` enforce the visual values in code.
- `docs/overall-optimization-plan.md` sets current project priorities. `docs/superpowers/plans/2026-11-28-project-roadmap.md` records the execution status. `docs/release-acceptance.md` is the evidence record for package, automation, and real-device checks.
- Research notes, dated plans, audit snapshots, and files under `docs/archive/` are background material. They do not override current domain documents or this file. In particular, `docs/roadmap.md` and `docs/archive/ui-ux-history.md` are historical planning material.
- Keep changes within the approved scope in `docs/product.md`. Changes to gameplay semantics require an explicit update to `docs/game-rules.md` before implementation. Do not add online services, parallel rooms, voice, or runtime dependencies without an approved product-scope decision.
- Preserve server-enforced authorization and information isolation. Tests for privacy-sensitive behavior must inspect server or network payloads, not only rendered UI.
- Preserve existing user changes in the worktree. Do not use reset, checkout, or clean operations to discard them.
- Treat code, schemas, and executable scripts as evidence of implemented behavior. If they disagree with an approved product or gameplay document, record the mismatch and resolve it explicitly. Do not infer approval to change gameplay semantics from implementation drift.
- When updating documentation, identify whether a statement is current behavior, an approved requirement, a proposal, or a historical record. Date verification results and distinguish automation from physical-device acceptance. Keep repeated requirements in one authoritative document and link to it elsewhere.
- Any behavioral change must update the relevant authoritative document and include focused tests. Preserve the server-side privacy boundary and existing persisted-data compatibility. Data-model changes require migration and recovery coverage.

## Build, Test, and Development Commands

Run commands from the repository root with Node.js 22.13.0 or newer:

- `corepack pnpm install`: install workspace dependencies.
- `corepack pnpm dev`: start the server and Vite client together.
- `corepack pnpm typecheck`: type-check shared, server, and web packages.
- `corepack pnpm test`: run all Vitest suites.
- `corepack pnpm test:e2e`: run Playwright with managed dev servers.
- `corepack pnpm build`: create production builds for all packages.
- `corepack pnpm check`: run type checks, Vitest, and production builds.
- `corepack pnpm check:all`: run the complete check plus Playwright.

## Coding Style & Naming Conventions

Use TypeScript with two-space indentation, semicolons, and double quotes. Use `PascalCase` for React components and classes, `camelCase` for functions and variables, and descriptive kebab-case filenames such as `phase-clock.ts`. Name shared schemas `...Schema` and derive types with `z.infer`. TypeScript unused-local and unused-parameter checks are enabled workspace-wide. Biome formatting and lint checks are run through `corepack pnpm quality`; when touching a file, format and lint that file even if it is outside the current curated quality list.

## Testing Guidelines

Use Vitest for schema, domain, HTTP, and Socket.IO behavior. Test public outcomes, authorization boundaries, reconnect behavior, and secret-data leakage. Use Playwright for complete multi-client workflows. Every behavioral change should include focused tests. Run `corepack pnpm check:all` before review when the full browser suite is available, and report any skipped environment-dependent checks accurately.

## Commit & Pull Request Guidelines

History currently uses Conventional Commit-style subjects, for example `chore: establish project baseline`. Continue with concise forms such as `feat: add player reconnect` or `fix: reject stale join tokens`.

Pull requests should explain the behavior changed, identify the roadmap stage, list verification commands, and note security or information-disclosure implications. Include screenshots for host or player UI changes and document any real-device LAN testing performed.
