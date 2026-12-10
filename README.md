# Portfolio

Personal portfolio built with Next.js 16 (App Router) and React 19, with a grounded Claude-backed
chat assistant at `/api/chat`. The assistant answers only from the knowledge base in `kb/`.

## Quickstart

Needs Node 22 (see `.nvmrc`). No environment variables are required: the site builds and renders
without them, and the chat widget falls back to a static reply.

```bash
nvm use && npm ci && npm run dev     # http://localhost:3000
```

Docker alternative:

```bash
docker build -t portfolio . && docker run --rm -p 3000:3000 portfolio
```

Production mode (`NODE_ENV=production`, which the Docker image sets) rejects `/api/chat` calls from any origin not listed in `ALLOWED_ORIGINS`; only localhost is accepted outside production. When running the container locally, pass the origin, for example `-e ALLOWED_ORIGINS=http://localhost:3000`.

## Environment variables (all optional)

Copy `.env.local.example` to `.env.local`. Server-side only.

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Enables live answers from `/api/chat`. Without it the chat falls back. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limit and question quota. Optional locally (in-memory); required in production, where chat fails closed (503) without them. |
| `ALLOWED_ORIGINS` | Comma-separated exact origins allowed to call `/api/chat` in production. |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm test` | All offline tests (`tests/**/*.test.mjs`, Node test runner) |
| `npm run test:chat` | Chat route tests only |
| `npm run eval:offline` | Chat eval set with scripted answers, no network |
| `npm run eval:live` | Same eval set against the real model (needs `ANTHROPIC_API_KEY`) |
| `npm run check:kb` | Gate for `kb/` and `content/` (banned names, sources, evidence) |
| `npm run lint` | ESLint (eslint-config-next, jsx-a11y) |
| `npm run check:bundle` | First-load JS budget per route (`scripts/budget.json`) and lazy-island guard |
| `npm run check:secrets` | No key or token in `.next/static` (run after a build) |
| `node scripts/make-covers.mjs` | Project card covers into `public/work/<slug>/` |
| `node scripts/build-kb.mjs` | Regenerate `lib/kb.generated.js` from `kb/` |

## Layout

- `app/(v3)/` home page (`/`), layout, CSS, dev-only `/probe`; `app/api/chat/` for `/api/chat`; `app/robots.js` and `app/sitemap.js`
- `components/home/` site sections, dock, chat and UI primitives (`components/home/ui/`)
- `lib/` content loaders, chat guards, claim check, generated KB bundle
- `content/` page copy (work, experience, education) as Markdown
- `kb/` knowledge base the chatbot reads
- `evals/` chat eval cases, graders and runner
- `tests/` offline tests; `tests/CATALOG.md` lists each test and what it catches
- `scripts/` KB build and check scripts
- `public/` logos and project diagrams (light and dark)
- `docs/` redesign spec and tickets; build notes in `docs/NOTES.md`

## CI

`.github/workflows/ci.yml` runs on pushes to `main`, on pull requests and on manual dispatch (`workflow_dispatch`). One job, in order: `npm ci`, `npm test`, `npm run eval:offline`, `npm run check:kb`, `npm run build` (with `GITHUB_DATA=fixture`), `npm run lint`, `npm audit --omit=dev --audit-level=high`, `npm run check:bundle`, `npm run check:secrets`. No secrets are needed.

## Build notes and tooling

- Build notes and decisions: `docs/NOTES.md`
- Claude Code tooling: `CLAUDE.md`, `.claude/agents/`, `.claude/skills/`
