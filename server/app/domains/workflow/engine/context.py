"""What the nodes of both graphs can use at run time."""

import asyncio
import hashlib
from collections.abc import Callable
from dataclasses import dataclass

from pydantic import ValidationError

from app.core.helpers import encode
from app.domains.workflow.ports import GoalRecords

from .providers import RoleProvider


@dataclass
class Context:
    user: str
    thread: str
    records: GoalRecords
    roles: RoleProvider
    safety_check: Callable[[dict], bool]
    max_rounds: int = 4

    async def infer(self, role, task, data, schema):
        key = hashlib.sha256(
            encode([self.user, self.thread, role, task, data]).encode()
        ).hexdigest()
        cached = self.records.cache(key)
        if cached is not None:
            return schema.model_validate(cached).model_dump(mode="json")
        for attempt in range(2):
            try:
                result = await asyncio.wait_for(self.roles.generate(role, task, data, schema), 35)
                result = schema.model_validate(result).model_dump(mode="json")
                return self.records.cache(key, result)
            except (TimeoutError, ValidationError):
                if attempt:
                    raise
