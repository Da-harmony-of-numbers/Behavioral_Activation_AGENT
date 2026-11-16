"""Private task/result contracts; API response schemas stay unchanged."""

from typing import Any, Literal

from pydantic import Field

from ..models import StrictModel

AgentId = Literal["values_agent", "review_agent", "planner_agent", "companion_agent"]


class AgentTask(StrictModel):
    task_id: str
    operation_id: str
    agent_id: AgentId
    task_type: Literal["values", "review", "weekly", "plan", "chat"]
    input_revision: int = Field(ge=0)
    safety_epoch: int = Field(ge=0)
    source_refs: list[str]
    data: dict[str, Any]
    tool_data: dict[str, Any]


class AgentResult(StrictModel):
    task_id: str
    operation_id: str
    agent_id: AgentId
    input_revision: int = Field(ge=0)
    safety_epoch: int = Field(ge=0)
    source_refs: list[str]
    status: Literal["OK", "NEEDS_INPUT", "SKIPPED"]
    output: dict[str, Any] | None = None
    reason: str | None = None
