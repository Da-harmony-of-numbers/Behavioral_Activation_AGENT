from dataclasses import dataclass, field
from typing import Annotated, Any, Literal, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages

from .budget import ExecutionBudget


class PlanRef(TypedDict):
    plan_id: str
    plan_version: int


class RequestContext(TypedDict):
    operation_id: str
    intent: str
    payload: dict[str, Any]
    new_plan_id: str


class DomainContext(TypedDict):
    today_conditions: dict[str, Any]
    profile: dict[str, Any] | None
    plan: dict[str, Any] | None
    active_plan: dict[str, Any] | None
    support_hold: bool
    safety_epoch: int
    context_revision: int
    history_summary: dict[str, Any]
    settings: dict[str, Any]
    resting: bool


class SafetyResult(TypedDict):
    action: Literal["PASS", "HOLD"]
    reason: str | None
    checked_epoch: int


class GraphState(TypedDict, total=False):
    schema_version: Literal[1]
    session_id: str
    workflow_id: str
    request: RequestContext
    context: DomainContext
    messages: Annotated[list[AnyMessage], add_messages]
    safety: SafetyResult
    route: str
    value_summary: dict[str, Any] | None
    proposal: dict[str, Any] | None
    review: dict[str, Any] | None
    weekly: dict[str, Any] | None
    conversation_reply: str | None
    draft_ref: PlanRef | None
    decision: dict[str, Any] | None
    next_action: Literal["KEEP", "PLAN", "CONFIRM", "EXECUTE", "CANCEL", "SUPPORT"]
    committed_operation_ids: list[str]
    response_message: str
    error_code: str | None
    agent_results: dict[str, dict[str, Any]]


@dataclass
class RunContext:
    service: Any
    session_id: str
    request_id: str
    payload: dict[str, Any]
    intent: str
    thread_id: str
    new_plan_id: str
    calls: int = 0
    roles: dict[str, int] = field(default_factory=dict)
    budget: ExecutionBudget = field(default_factory=ExecutionBudget)
