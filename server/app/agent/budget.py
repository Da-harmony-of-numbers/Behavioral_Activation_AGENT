"""One request's shared inference budget; never stored in a graph checkpoint."""

import asyncio
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from time import monotonic

from ..errors import DomainError


@dataclass
class ExecutionBudget:
    max_calls: int = 6
    max_task_calls: int = 2
    max_concurrent: int = 2
    timeout_seconds: float = 35
    call_timeout_seconds: float = 14
    started_at: float = field(default_factory=monotonic)
    calls: int = 0
    task_calls: dict[str, int] = field(default_factory=dict)
    _lock: asyncio.Lock = field(default_factory=asyncio.Lock, init=False, repr=False)
    _semaphore: asyncio.Semaphore = field(init=False, repr=False)

    def __post_init__(self):
        if min(self.max_calls, self.max_task_calls, self.max_concurrent) < 1:
            raise ValueError("Inference limits must be positive")
        if min(self.timeout_seconds, self.call_timeout_seconds) <= 0:
            raise ValueError("Inference timeouts must be positive")
        self._semaphore = asyncio.Semaphore(self.max_concurrent)

    def remaining_seconds(self) -> float:
        return max(0.0, self.timeout_seconds - (monotonic() - self.started_at))

    def remaining_calls(self, task_id: str) -> int:
        return max(
            0,
            min(self.max_calls - self.calls, self.max_task_calls - self.task_calls.get(task_id, 0)),
        )

    @asynccontextmanager
    async def slot(self, task_id: str):
        """Reserve once a worker is available; cancellation always releases its slot."""
        remaining = self.remaining_seconds()
        if remaining <= 0:
            raise DomainError(
                "MODEL_TIMEOUT", "응답 준비 시간이 지났어요. 다시 시도해 주세요.", 504
            )
        try:
            # Waiting for a slot shares the request deadline with actual inference.
            async with asyncio.timeout(remaining), self._semaphore:
                async with self._lock:
                    if self.remaining_seconds() <= 0:
                        raise DomainError(
                            "MODEL_TIMEOUT", "응답 준비 시간이 지났어요. 다시 시도해 주세요.", 504
                        )
                    if not self.remaining_calls(task_id):
                        raise DomainError(
                            "MODEL_BUDGET_EXCEEDED",
                            "응답 준비 횟수에 도달했어요. 같은 요청으로 다시 시도해 주세요.",
                            503,
                        )
                    self.calls += 1
                    self.task_calls[task_id] = self.task_calls.get(task_id, 0) + 1
                yield min(self.call_timeout_seconds, self.remaining_seconds())
        except TimeoutError as exc:
            raise DomainError(
                "MODEL_TIMEOUT", "응답 준비 시간이 지났어요. 같은 요청으로 다시 시도해 주세요.", 504
            ) from exc
