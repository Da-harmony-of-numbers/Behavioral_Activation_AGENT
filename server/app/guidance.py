"""One question at a time, explicit choices and confirmed free-text conditions."""

import json
from typing import Any, Literal
from uuid import UUID

from pydantic import ValidationError

from .agent.llm import invoke_model
from .agent.safety import safety_reason
from .agent.state import RunContext
from .db import dump
from .errors import DomainError
from .models import Profile, StrictModel
from .store import uid


class GuidanceAnswer(StrictModel):
    request_id: UUID
    question_id: UUID
    action: Literal[
        "VALUE", "GOAL", "TIME", "PLACE", "FREE_TEXT", "CONFIRM", "EDIT", "PROPOSE", "HELP"
    ]
    value: str | int | None = None


class Question(StrictModel):
    question_id: str
    stage: str
    prompt: str
    input_kind: Literal["choice", "text", "confirmation", "activity", "support"]
    choices: list[dict[str, Any]]
    conditions: dict[str, Any]
    target_plan: dict[str, Any] | None = None


QUESTIONS = {
    "VALUE": (
        "오늘은 어떤 쪽에 작은 시간을 내고 싶나요?",
        "choice",
        [
            {"label": a, "action": "VALUE", "value": b}
            for a, b in [
                ("몸 돌보기", "health"),
                ("주변 정리", "space"),
                ("사람과 연결", "relationships"),
                ("즐거움", "enjoyment"),
                ("배움", "learning"),
                ("마음 돌보기", "mind"),
            ]
        ],
    ),
    "GOAL": ("그 안에서 해보고 싶은 일을 짧게 알려줄래요?", "text", []),
    "TIME": (
        "지금 편하게 낼 수 있는 시간은 어느 정도인가요?",
        "choice",
        [{"label": f"{n}분", "action": "TIME", "value": n} for n in [1, 5, 10, 20]],
    ),
    "PLACE": (
        "지금 어디에서 해볼 수 있나요?",
        "choice",
        [{"label": a, "action": "PLACE", "value": a} for a in ["집", "학교", "바깥"]],
    ),
    "CONFIRM": (
        "이렇게 이해했어요. 지금 여건과 맞나요?",
        "confirmation",
        [{"label": "맞아요", "action": "CONFIRM"}, {"label": "다시 입력", "action": "EDIT"}],
    ),
    "READY": (
        "이 여건에 맞는 작은 활동을 골라볼까요?",
        "choice",
        [{"label": "활동 제안받기", "action": "PROPOSE"}],
    ),
    "ACTIVITY": ("현재 활동 카드에서 선택해 주세요.", "activity", []),
    "SUPPORT": ("지원 화면에서 외부 도움을 선택할 수 있어요.", "support", []),
}


class GuidanceService:
    def __init__(self, service):
        self.service = service

    def validate_profile(self, data):
        try:
            return Profile.model_validate(data)
        except ValidationError as exc:
            raise DomainError(
                "INVALID_CONDITIONS", "선택한 시간과 입력 내용을 다시 확인해 주세요.", 422
            ) from exc

    def get(self, sid):
        context = self.service.store.context(sid)
        row = self.service.db.one("SELECT * FROM guidance WHERE session_id=?", (sid,))
        if context["support_hold"]:
            return self.format(uid(), "SUPPORT", {}, context["plan"])
        if row:
            data = json.loads(row["data_json"])
            if data["revision"] == context["context_revision"]:
                return self.format(row["question_id"], row["stage"], data, context["plan"])
        data = {
            "conditions": context["profile"] or {},
            "candidate": None,
            "revision": context["context_revision"],
        }
        stage = (
            "ACTIVITY"
            if context["plan"] and context["plan"]["status"] in {"DRAFT", "CONFIRMED"}
            else self.next_stage(data)
        )
        return self.save(sid, stage, data, context["plan"])

    def next_stage(self, data):
        c = data["conditions"]
        for stage, key in [
            ("VALUE", "values"),
            ("GOAL", "goal"),
            ("TIME", "available_minutes"),
            ("PLACE", "place"),
        ]:
            if not c.get(key):
                return stage
        return "READY"

    def format(self, qid, stage, data, plan=None):
        prompt, kind, choices = QUESTIONS[stage]
        return Question(
            question_id=qid,
            stage=stage,
            prompt=prompt,
            input_kind=kind,
            choices=choices,
            conditions=data.get("candidate") or data.get("conditions", {}),
            target_plan={k: plan[k] for k in ("plan_id", "plan_version")} if plan else None,
        ).model_dump(mode="json")

    def save(self, sid, stage, data, plan=None, db=None):
        qid = uid()
        if db:
            db.execute(
                "INSERT OR REPLACE INTO guidance VALUES (?,?,?,?)", (sid, qid, stage, dump(data))
            )
        else:
            with self.service.db.tx() as conn:
                conn.execute(
                    "INSERT OR REPLACE INTO guidance VALUES (?,?,?,?)",
                    (sid, qid, stage, dump(data)),
                )
        return self.format(qid, stage, data, plan)

    async def answer(self, sid, payload):
        rid = payload["request_id"]
        action = payload["action"]
        # Replayed answers return their original result, even after the question moved on.
        async with self.service.request_locks[(sid, "guidance:" + rid)]:
            if self.service.store.session(sid)["support_hold"]:
                return self.get(sid)
            existing = self.service.db.one(
                "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
                (sid, "guidance:" + rid),
            )
            if existing:
                saved = json.loads(existing["result_json"])
                if saved["input"] != payload:
                    raise DomainError(
                        "REQUEST_ID_REUSED", "다른 입력에는 새 요청 번호를 사용해 주세요."
                    )
                return saved["output"]
            dispatch = self.service.db.one(
                "SELECT result_json FROM applied_operations WHERE session_id=? AND operation_key=?",
                (sid, "guidance-dispatch:" + rid),
            )
            if dispatch:
                pending = json.loads(dispatch["result_json"])
                if pending["input"] != payload:
                    raise DomainError(
                        "REQUEST_ID_REUSED", "다른 입력에는 새 요청 번호를 사용해 주세요."
                    )
                await self.service.handle(sid, pending["endpoint"], pending["body"])
                result = self.get(sid)
                with self.service.db.tx() as db:
                    self.service.store.mark(
                        sid, "guidance:" + rid, {"input": payload, "output": result}, db
                    )
                return result
            if safety_reason(payload):
                self.service.enter_support(sid, "외부 지원 확인이 필요한 입력이 있어요.")
                return self.get(sid)
            question = self.get(sid)
            if question["question_id"] != payload["question_id"] or question["stage"] == "SUPPORT":
                raise DomainError("STALE_QUESTION", "현재 질문을 다시 확인해 주세요.")
            row = self.service.db.one("SELECT * FROM guidance WHERE session_id=?", (sid,))
            data = json.loads(row["data_json"])
            stage = row["stage"]
            value = payload.get("value")
            if action == "FREE_TEXT":
                if not isinstance(value, str) or not value.strip() or len(value) > 2000:
                    raise DomainError("INVALID_INPUT", "짧은 문장으로 입력해 주세요.", 422)
                ctx = RunContext(self.service, sid, rid, payload, "CONDITIONS", "", uid())
                candidates = await invoke_model(ctx, "conditions", {"text": value})
                candidates = {k: v for k, v in candidates.items() if v is not None}
                if "value" in candidates:
                    candidates["values"] = [candidates.pop("value")]
                data["candidate"] = {**data["conditions"], **candidates}
                stage = "CONFIRM"
            elif action == "CONFIRM" and stage == "CONFIRM":
                data["conditions"] = data["candidate"]
                data["candidate"] = None
                stage = self.next_stage(data)
            elif action == "EDIT" and stage == "CONFIRM":
                data["candidate"] = None
                stage = self.next_stage(data)
            elif action == stage and action in {"VALUE", "GOAL", "TIME", "PLACE"}:
                key = {
                    "VALUE": "values",
                    "GOAL": "goal",
                    "TIME": "available_minutes",
                    "PLACE": "place",
                }[action]
                c = {**data["conditions"], key: [value] if action == "VALUE" else value}
                # Validate a partial form against the same bounds as intake.
                self.validate_profile(
                    {
                        "values": ["health"],
                        "goal": "임시",
                        "available_minutes": 10,
                        "place": "집",
                        **c,
                    }
                )
                data["conditions"] = c
                stage = self.next_stage(data)
            elif action == "PROPOSE" and stage == "READY":
                profile = self.validate_profile(data["conditions"]).model_dump(mode="json")
                current = self.service.store.context(sid)
                endpoint = "visits" if current["profile"] else "intake"
                body = (
                    {"request_id": rid, "choice": "return"}
                    if current["profile"]
                    else {"request_id": rid, "profile": profile}
                )
                plan = current["plan"]
                if plan and plan["status"] == "DRAFT":
                    endpoint = "decisions"
                    body = {
                        "request_id": rid,
                        "plan_id": plan["plan_id"],
                        "plan_version": plan["plan_version"],
                        "decision": "revise",
                        "adjustment": "CHANGE",
                        "alternative_index": None,
                        "note": "확인한 여건 반영",
                    }
                elif plan and plan["status"] == "CONFIRMED":
                    endpoint = "adjustments"
                    body = {
                        "request_id": rid,
                        "plan_id": plan["plan_id"],
                        "plan_version": plan["plan_version"],
                        "choice": "CHANGE",
                        "barrier": "확인한 여건 반영",
                    }
                with self.service.db.tx() as db:
                    self.service.store.check_context(
                        sid,
                        {
                            "safety_epoch": current["safety_epoch"],
                            "context_revision": data["revision"],
                        },
                        db,
                    )
                    q = db.execute(
                        "SELECT question_id FROM guidance WHERE session_id=?", (sid,)
                    ).fetchone()
                    if not q or q[0] != payload["question_id"]:
                        raise DomainError("STALE_QUESTION", "현재 질문을 다시 확인해 주세요.")
                    if current["profile"]:
                        db.execute(
                            "UPDATE sessions SET profile_json=?,context_revision=context_revision+1 WHERE session_id=?",
                            (dump(profile), sid),
                        )
                    self.service.store.mark(
                        sid,
                        "guidance-dispatch:" + rid,
                        {"input": payload, "endpoint": endpoint, "body": body},
                        db,
                    )
                await self.service.handle(sid, endpoint, body)
                result = self.get(sid)
                with self.service.db.tx() as db:
                    self.service.store.mark(
                        sid, "guidance:" + rid, {"input": payload, "output": result}, db
                    )
                return result
            else:
                raise DomainError("INVALID_CHOICE", "현재 질문에 표시된 선택지를 골라주세요.", 422)
            with self.service.db.tx() as db:
                current = self.service.store.session(sid, db)
                current_q = db.execute(
                    "SELECT question_id FROM guidance WHERE session_id=?", (sid,)
                ).fetchone()[0]
                if (
                    current["support_hold"]
                    or current["context_revision"] != data["revision"]
                    or current_q != payload["question_id"]
                ):
                    raise DomainError(
                        "STALE_QUESTION", "여건이 바뀌었어요. 현재 질문을 다시 확인해 주세요."
                    )
                result = self.save(sid, stage, data, db=db)
                self.service.store.mark(
                    sid, "guidance:" + rid, {"input": payload, "output": result}, db
                )
            return result
