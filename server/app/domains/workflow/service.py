from sqlite3 import Connection

from app.core.database.app_db import AppDatabase
from app.core.errors import Conflict
from app.core.helpers import now
from app.core.idempotency.goal_requests import GoalReceipt

from .engine.providers import DemoRoles
from .engine.runner import GoalWorkflow
from .repository import ConversationRepository
from .threads import ThreadService

CHAT = {"CHAT", "HABIT_CHAT"}


def recent_turns(messages: list[dict], limit: int = 12) -> list[dict]:
    """The latest finished turns of text and voice, oldest first. Interrupted replies are left out."""
    turns = [m for m in messages if m["role"] in {"user", "assistant"}]
    return [{"role": m["role"], "content": m["content"]} for m in turns[-limit:]]


class WorkflowService:
    def __init__(
        self,
        database: AppDatabase,
        conversations: ConversationRepository,
        threads: ThreadService,
        engine: GoalWorkflow,
    ):
        self.database = database
        self.conversations = conversations
        self.threads = threads
        self.engine = engine

    async def start(self, sid: str, payload: dict, receipt: GoalReceipt):
        # Record the thread before inference, so app restart can recover a timed-out run.
        thread = self.engine.thread_id(sid, payload["request_id"])
        self.threads.claim(sid, thread, payload)
        # A chat runs beside the plan. It must not replace a plan that is waiting for an answer.
        if payload["intent"] not in CHAT:
            self.threads.set_current(sid, thread)
        view = await self.engine.start(sid, payload)
        if payload["intent"] in CHAT and view["status"] == "REPLIED":
            self._save_messages(sid, payload, view["result"]["reply"])

    async def resume(self, sid: str, payload: dict, receipt: GoalReceipt):
        thread, decision = payload["thread_id"], payload["decision"]
        view = await self.engine.view(sid, thread)
        current = view["interrupts"][0]["interrupt_id"] if view["interrupts"] else None
        previous = receipt.before_interrupt
        # On a retry, the checkpoint may have moved on before its receipt was saved.
        # Don't apply the same decision to the next interrupt.
        advanced = previous and current != previous and view["status"] != "RUNNING"
        if not advanced:
            if not previous and current != payload["interrupt_id"]:
                raise Conflict("STALE_INTERRUPT")
            receipt.remember_interrupt(payload["interrupt_id"])
            if current and decision["action"] not in view["interrupts"][0]["actions"]:
                raise Conflict("INVALID_DECISION")
            await self.engine.resume(sid, thread, decision)
        self.threads.set_current(sid, thread)

    async def current_run(self, sid: str) -> tuple[dict | None, dict | None]:
        """Return the latest run and its request, unless the run expired with a support hold."""
        thread = self.threads.current(sid)
        if not thread:
            return None, None
        try:
            run = await self.engine.view(sid, thread)
        except Conflict as exc:
            if str(exc) != "WORKFLOW_EXPIRED":
                raise
            return None, None
        return run, self.threads.request(sid, thread)

    @property
    def provider(self) -> str:
        return "demo" if isinstance(self.engine.roles, DemoRoles) else "model"

    def messages(self, sid: str) -> list[dict]:
        with self.database.read() as db:
            return self.conversations.messages(db, sid)

    def recent_messages(self, sid: str, limit: int = 12) -> list[dict]:
        return recent_turns(self.messages(sid), limit)

    def save_utterances(self, sid: str, utterances: list[dict]):
        """Save final voice transcripts once each, keyed by the call's item ID."""
        with self.database.tx() as db:
            for item in utterances:
                message_id = f"{sid}:voice:{item['id']}"
                self.conversations.add(db, message_id, sid, item["role"], item["text"], now())

    def erase_messages(self, db: Connection, sid: str):
        self.conversations.erase(db, sid)

    def _save_messages(self, sid, payload, reply):
        with self.database.tx() as db:
            for role, content in [("user", payload["message"]), ("assistant", reply)]:
                message_id = f"{sid}:{payload['request_id']}:{role}"
                self.conversations.add(db, message_id, sid, role, content, now())
