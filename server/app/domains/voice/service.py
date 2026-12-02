from collections.abc import Callable

from app.core.errors import DomainError
from app.domains.support.safety import SUPPORT_COPY
from app.domains.support.service import SupportService
from app.domains.workflow.service import WorkflowService
from app.domains.workspace.service import WorkspaceService

from .realtime import RealtimeCalls

PERSONA = """너는 사용자가 처음 마을에서 꾸민 ‘내 캐릭터’야. 사용자에게 말을 건네는 다정한 대화 상대야. 사용자의 말을 대신하거나 이름과 과거사를 지어내지 않는다.
- 한국어로, 한 번에 한두 문장만, 질문은 하나씩 한다. 목소리는 차분하고 따뜻하게.
- 사용자가 해 보고 싶은 작은 행동을 함께 찾는다. 처음에는 아주 작게 나눠서 제안하고, 사용자가 고르게 한다.
- 진단, 치료, 약에 대해 조언하지 않는다. 다그치거나 죄책감을 주지 않고, 보상을 약속하지 않는다.
- 사용자가 자신을 해치고 싶다거나 죽고 싶다고 말하면 행동 제안을 멈추고, 자살예방상담전화 109(24시간)와 위급할 때 112, 119를 차분히 안내한다.
- 오늘의 행동으로 정할 만한 것이 나오면 propose_action 도구로 제안한다. 저장은 사용자가 화면의 버튼을 눌러야 되므로, 네가 저장했다고 말하지 않는다.
- 연결되자마자 인사하거나 마지막 답을 되풀이하지 않는다. 사용자가 말할 때까지 기다린다."""

PROPOSE_ACTION = {
    "type": "function",
    "name": "propose_action",
    "description": "오늘 해 볼 작은 행동을 화면에 카드로 보여준다. 사용자가 저장 버튼을 눌러야 정해진다.",
    "parameters": {
        "type": "object",
        "properties": {
            "title": {"type": "string", "description": "관찰할 수 있는 짧은 행동, 60자 이내"},
            "minutes": {"type": "integer", "minimum": 1, "maximum": 30},
        },
        "required": ["title", "minutes"],
    },
}


class VoiceService:
    """Voice calls with the player's avatar. Text and voice share one conversation."""

    def __init__(
        self,
        realtime: RealtimeCalls,
        workspace: WorkspaceService,
        workflow: WorkflowService,
        support: SupportService,
        safety_reason: Callable[[dict], str | None],
        *,
        model: str = "gpt-realtime-2.1",
        voice: str = "marin",
        transcription: str = "gpt-4o-mini-transcribe",
    ):
        self.realtime, self.workspace, self.workflow = realtime, workspace, workflow
        self.support, self.safety_reason = support, safety_reason
        self.model, self.voice, self.transcription = model, voice, transcription

    async def call(self, sid: str, offer: str) -> str:
        if self.support.on_hold(sid):
            raise DomainError("SUPPORT_HOLD", SUPPORT_COPY, 409)
        if not offer.startswith("v=0") or len(offer) > 20_000:
            raise DomainError("INVALID_OFFER", "음성 연결 요청을 읽지 못했어요.", 400)
        state = await self.workspace.state(sid)
        return await self.realtime.create(sid, offer, self.session(sid, state))

    def session(self, sid: str, state: dict) -> dict:
        return {
            "type": "realtime",
            "model": self.model,
            "instructions": PERSONA + "\n\n" + self.context(sid, state),
            "audio": {
                "input": {
                    "transcription": {"model": self.transcription, "language": "ko"},
                    # The reply stops as soon as the user starts talking.
                    "turn_detection": {
                        "type": "server_vad",
                        "threshold": 0.5,
                        "prefix_padding_ms": 300,
                        "silence_duration_ms": 500,
                        "create_response": True,
                        "interrupt_response": True,
                    },
                },
                "output": {"voice": self.voice},
            },
            "tools": [PROPOSE_ACTION],
            "tool_choice": "auto",
        }

    def context(self, sid: str, state: dict) -> str:
        lines = ["지금까지 나눈 대화(오래된 것부터):"]
        recent = self.workflow.recent_messages(sid)
        for turn in recent:
            who = "사용자" if turn["role"] == "user" else "내 캐릭터"
            lines.append(f"- {who}: {turn['content']}")
        if not recent:
            lines.append("- 아직 없음")
        lines.append(f"진행 중인 행동: {self.action(state) or '없음'}")
        return "\n".join(lines)

    @staticmethod
    def action(state: dict) -> str | None:
        """A plan waiting for approval, else the first unfinished step the user approved."""
        workspace = state.get("goal_workspace") or {}
        for stop in (workspace.get("run") or {}).get("interrupts", []):
            draft = stop.get("draft") or {}
            if draft.get("steps"):
                return f"승인을 기다리는 계획 '{draft['steps'][0]['title']}'"
        done = {(c["plan"], c["step"]) for c in workspace.get("completions", [])}
        for plan in workspace.get("plans", []):
            if plan.get("retired_at"):
                continue
            for step in plan.get("steps", []):
                if (plan["id"], step["id"]) not in done:
                    return f"오늘 하기로 정한 '{step['title']}'"
        return None

    async def save(self, sid: str, utterances: list[dict]) -> dict:
        """Save final transcripts. Only the user's words are checked for risk, not the replies."""
        keep = []
        for item in utterances:
            if item["role"] == "user":
                reason = self.safety_reason({"text": item["text"]})
                if reason:
                    self.support.enter_from_goal(sid, reason)
                    continue
            if not self.support.on_hold(sid):
                keep.append(item)
        if keep:
            self.workflow.save_utterances(sid, keep)
        return await self.workspace.state(sid)
