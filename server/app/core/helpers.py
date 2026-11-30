"""Identifiers, timestamps and the JSON encodings stored in SQLite."""

import json
from datetime import UTC, datetime
from typing import Any
from uuid import NAMESPACE_URL, uuid4, uuid5


def now() -> str:
    return datetime.now(UTC).isoformat()


def uid() -> str:
    return str(uuid4())


def stable(*parts) -> str:
    return str(uuid5(NAMESPACE_URL, ":".join(str(x) for x in parts)))


def request_id(payload: dict) -> str:
    return str(payload.get("request_id") or payload.get("event_id"))


def dump(value: Any) -> str:
    """app.db format. Saved request fingerprints depend on this exact output."""
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)


def encode(value: Any) -> str:
    """goals.db format. Fingerprints, thread IDs and role_cache keys depend on this exact output."""
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
