# Common server workspace

`server/` remains the backend beside `mobile/`.
The previous LangGraph implementation has been removed; do not restore it as an implicit fallback.

- `app/main.py`: FastAPI routes and lifecycle.
- `app/service.py`: shared event handling, explicit WORKFLOW_UNAVAILABLE responses.
- `app/store.py`, `app/db.py`: persisted business data and short transactions.
- `app/safety.py`: shared support rules independent of an agent runtime.
- `app/guidance.py`: structured form input; former model-dependent actions are unavailable.

Preserve request idempotency, ownership, approval intervals, support priority and effects ACK behavior.
Keep database migrations and existing user data. Do not commit .env, databases, caches or virtual environments.

Run from server: `uv sync --frozen`, `uv run ruff check app tests scripts`,
`uv run ruff format --check app tests scripts`, `uv run pytest -q`,
`uv run python -m scripts.export_openapi --check`.

If public API models change, regenerate docs/contracts/openapi.json and mobile/src/api/schema.d.ts together.
