# Goal workflow server workspace

`server/` is the backend beside `mobile/`. All server code is in the `app/` package, with one folder per domain.

```
app/
  main.py            FastAPI app, lifespan, error handlers, routers
  container.py       composition root: wires databases -> repositories -> services
  core/
    config, errors, helpers (IDs, clock, stored JSON formats), schemas, dependencies
    database/        app.db + migrations; goals.db connection, schema and upgrades
    idempotency/     request pipelines: app_requests (app.db), goal_requests (goals.db)
  domains/
    session/         create, authenticate, preferences; onboarding.py saves each step and decides the next
                     lifecycle.py creates and deletes sessions
    support/         safety.py (input policy), support hold; recovery.py returns from support
    wellbeing/       check-ins, PHQ-9, readiness
    activity/        retained plans and records; retired endpoints (WORKFLOW_UNAVAILABLE)
    notification/    effects + ACK, schedules; outbox.py saves output commands
    planning/        drafts, approval, habits, mission days, calendar
    practice/        step completion, rewards, experiences, reviews
    world/           plaza.py and earth.py rules; begin, link, depart
    workflow/        start and resume, threads; ports.py and adapter.py connect the graph
      engine/        LangGraph code: Main Workflow, its optional PLAN subgraph, role providers
    voice/           WebRTC call setup, shared text transcripts and support checks
    workspace/       read model for GET /api/state and /api/export
```

## Layer rules

`tests/test_architecture.py` checks the import and SQL rules.

- **Controller:** HTTP only. It passes one service method to a request pipeline, or calls a service directly. No SQL or repositories.
- **Service:** business rules and transactions. No SQL. It can call other domains' services, but never their repositories. Methods that take `db` join the caller's transaction; the others open their own.
- **Repository:** SQL and row mapping. It writes only its own tables, though its reads can use others. It always uses the caller's connection and imports only `core.helpers` and its own schemas.
- **Pipelines:** each runs its checks in a fixed order, then the operation. Don't copy that sequence into a domain. `support/safety.py` lists the commands that still work during a support hold.
- **Engine:** uses only the `GoalRecords` port and schemas, never a database, repository or service.
- **Wiring:** only `container.py` connects these parts. `core/` never imports a domain, and modules must not import each other in a cycle.

`GoalsDatabase.tx()` is not re-entrant. Code that joins a goals.db transaction must use the `db` it's given.
Draft approval, step completion and world link/depart each use one transaction that covers every table they change.
`state_revision` counts UPDATE statements, so merging or splitting them changes the API response.
`helpers.dump` and `helpers.encode` are stored formats. Keep their output unchanged.

## Operational rules

Preserve request idempotency, ownership, approval intervals, support priority and effects ACK behavior.
Support handling is server code.
PHQ-9 screening, safety checks and support holds run only when `BA_CARE_CHECKS=true` (default off). Tests turn it on in `tests/conftest.py`.
Onboarding ends with the first approved plan. Derive it from approved plans; never store a separate flag.
Onboarding notes are only checked for safety. Never save them in the profile.
Keep migrations 001–004 and existing user data. Never commit .env, databases, caches or virtual environments.
The goal runtime uses goals.db and goal-checkpoints.db; app.db remains the session/support authority.
Run one server worker for this SQLite prototype. Do not restore the retired activity runtime.

Run from server: `uv sync --frozen`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest -q`,
`uv run python -m scripts.export_openapi --check`.

If public API models change, regenerate docs/contracts/openapi.json and mobile/src/api/schema.d.ts together.
Function names set the published operation IDs, and docstrings on handlers and models would appear in the contract.
If graph topology changes, regenerate diagrams/native with scripts.export_goal_graphs.

## Player avatar voice

- Wire the voice service in `app/container.py`. Keep `BA_OPENAI_API_KEY` or `OPENAI_API_KEY` on the server. Use a synthetic account for a live call.
- `POST /api/voice/calls` checks session ownership and the support hold, then exchanges the browser SDP for a Realtime answer. Configure the model, voice and transcription with `BA_REALTIME_MODEL`, `BA_REALTIME_VOICE` and `BA_REALTIME_TRANSCRIPTION`.
- `POST /api/voice/utterances` checks the user's transcript for support signals and writes final turns to the shared conversation. Deduplicate by session and Realtime item ID. Exclude interrupted replies from subsequent model context.
- Use the mock Realtime transport in automated tests. Keep live calls explicit and separate from CI. Never log keys, credential headers, SDP bodies, audio or transcripts.
