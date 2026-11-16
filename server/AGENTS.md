# LangGraph server workspace

`server/` is the canonical backend inside the same repository as `mobile/`.
Keep frontend integration paths relative to this repository; do not create a nested Git repository.

## Development map

- Parent state and routing: `app/agent/state.py`, `app/agent/graph.py`.
- Role runtimes and fixed parallel preparation: `app/agent/subgraphs.py`, `app/agent/orchestration.py`.
- Role contracts, providers and budgets: `app/agent/contracts.py`, `app/agent/llm.py`, `app/agent/budget.py`.
- Direct clicker, completion, support and ACK handling: `app/service.py`, `app/store.py`.

## Preserve these contracts

- Agents propose; server code controls routing, approval and external writes.
- Validate the current plan ID, version, owner and support state before approval is applied.
- Resume the same approval thread. Keep side effects after approval and idempotent across retries.
- Return partial state updates. Parallel branches own separate result keys and join before planning.
- `enter_support()` is shared server code, not another agent.
- Completion reports refer to the plan approved at input time. Persist the same request ID for retries.
- Role tools are read-only and scoped to the role. Model calls and approval waits do not hold DB write transactions.

## Checks

Run from `server/` using Python 3.12 and the committed `uv.lock`:

```bash
uv sync --frozen
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run pytest -q
uv run python -m scripts.export_openapi --check
```

When API models change, regenerate `docs/contracts/openapi.json` and `mobile/src/api/schema.d.ts` together, then run mobile typecheck and lint. Commit source, tests and contract updates as one coherent change. Do not commit `.env`, databases, caches, or `.venv`.

See `../docs/development/langgraph-workspace.md` for startup and integration guidance.
