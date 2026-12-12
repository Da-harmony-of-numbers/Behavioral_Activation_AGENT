import logging

from app.core.errors import DomainError
from app.domains.support.safety import SUPPORT_COPY
from app.domains.support.service import SupportService
from app.domains.workflow.engine.providers import RoleProvider

from .demo import CompanionDemo
from .schemas import CompanionDraft, CompanionRequest, Quote, QuoteRequest

log = logging.getLogger(__name__)

ROLE = "a warm character writer for a gentle behavioral activation village game"
DRAFT_TASK = (
    "Invent one friendly village NPC who would naturally keep the user company in the "
    "approved mission. name: a short Korean given name or nickname (at most 6 characters). "
    "role: a Korean village role tied to the mission (at most 12 characters). "
    "greeting: one gentle Korean sentence that invites a very small start without pressure, "
    "guilt, medical claims or promised rewards. Pick hair, outfit and prop that fit the role."
)
QUOTE_TASK = (
    "Write today's one short Korean saying (at most 50 characters) about the mission, spoken "
    "by this NPC. Warm and encouraging, no pressure, guilt, medical advice or promised rewards. "
    "Do not attribute it to a real person."
)


class CompanionService:
    """Mission companions. Nothing is stored; the app keeps the companions it receives."""

    def __init__(self, roles: RoleProvider, support: SupportService):
        self.roles, self.support = roles, support
        self.demo = CompanionDemo()

    async def draft(self, sid: str, body: CompanionRequest) -> CompanionDraft:
        self._open(sid)
        data = {"mission": body.title, "area": body.area}
        output = await self._ask(DRAFT_TASK, data, CompanionDraft)
        return output or self.demo.draft(body)

    async def quote(self, sid: str, body: QuoteRequest) -> Quote:
        self._open(sid)
        data = {"mission": body.title, "role": body.role, "day": body.day.isoformat()}
        output = await self._ask(QUOTE_TASK, data, Quote)
        return output or self.demo.quote(body)

    def _open(self, sid: str):
        # During a support hold the app hides missions, so their companions stay quiet too.
        if self.support.on_hold(sid):
            raise DomainError("SUPPORT_HOLD", SUPPORT_COPY)

    async def _ask(self, task, data, schema):
        try:
            return await self.roles.generate(ROLE, task, data, schema)
        except Exception as error:  # noqa: BLE001 - any model failure falls back to the rules
            log.info("companion fallback: %s", error)
            return None
