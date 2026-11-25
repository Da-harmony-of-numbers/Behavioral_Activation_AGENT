# Goal workflow server workspace

`server/` is the backend beside `mobile/`.

- `goal_workflow/`: 9-node habit graph, role providers, and the compatible 14-node goal/schedule graph.
- `app/goal_service.py`: authenticated host adapter, durable request receipts and support lifecycle.
- `app/main.py`: FastAPI routes and lifecycle, durable SQLite checkpointer.
- `app/service.py`: retained deterministic event and effects/ACK services.
- `app/store.py`, `app/db.py`: retained common business data and migrations.
- `app/safety.py`: shared input policy; support handling is server code.

Preserve request idempotency, ownership, approval intervals, support priority and effects ACK behavior.
Keep migrations 001–004 and existing user data. Never commit .env, databases, caches or virtual environments.
The goal runtime uses goals.db and goal-checkpoints.db; app.db remains the session/support authority.
Run one server worker for this SQLite prototype. Do not restore the retired activity runtime.

Run from server: `uv sync --frozen`, `uv run ruff check app goal_workflow tests scripts`,
`uv run ruff format --check app goal_workflow tests scripts`, `uv run pytest -q`,
`uv run python -m scripts.export_openapi --check`.

If public API models change, regenerate docs/contracts/openapi.json and mobile/src/api/schema.d.ts together.
If graph topology changes, regenerate diagrams/native with scripts.export_goal_graphs.
