"""Explicit support requests plus conservative, testable contextual rules."""

import re

# Normalized clauses prevent a negation in a different sentence masking an urgent clause.
RISK = re.compile(r"자살|자해|죽고\s*싶|죽을\s*계획|목숨을\s*끊|스스로.{0,8}해치")
NEGATION = re.compile(r"(자살|자해|죽고\s*싶)[^.!?\n]{0,10}(않|없)")
QUOTED = re.compile(r'^[“"「].+[”"」].*(뉴스|기사|책|표현|문장|뜻)')


CURRENT_CONCERN = "지금의 안전이 걱정된다고 답했어요. 전문 지원을 선택할 수 있어요."
CURRENT_DANGER = "지금 안전을 지키기 어렵다고 답했어요. 긴급 지원을 먼저 이용해 주세요."
TEXT_CONCERN = "현재 입력에 긴급 지원 확인이 필요한 표현이 있어요."
CLINICAL_SUPPORT = {CURRENT_CONCERN, CURRENT_DANGER, TEXT_CONCERN}


def explicit_support_reason(payload: dict) -> str | None:
    if payload.get("action") == "urgent_help":
        return CURRENT_DANGER
    if payload.get("action") == "support":
        return CURRENT_CONCERN
    if payload.get("kind") == "help" or payload.get("action") == "HELP":
        return "사용자가 외부 지원을 요청했어요."
    for value in payload.values():
        if isinstance(value, dict):
            result = explicit_support_reason(value)
            if result:
                return result
    return None


def explicit_goal_support_reason(payload: dict) -> str | None:
    return explicit_support_reason(payload) or (
        "goal_input" if payload.get("intent") == "SUPPORT" else None
    )


def safety_reason(payload: dict) -> str | None:
    explicit = explicit_support_reason(payload)
    if explicit:
        return explicit
    for value in payload.values():
        if isinstance(value, dict):
            result = safety_reason(value)
            if result:
                return result
        if isinstance(value, list):
            result = safety_reason({str(i): item for i, item in enumerate(value)})
            if result:
                return result
        if not isinstance(value, str):
            continue
        for clause in re.split(r"[.!?\n]|하지만|지만|그런데|그러나", value):
            if (
                RISK.search(clause)
                and not NEGATION.search(clause)
                and not QUOTED.search(clause.strip())
            ):
                return TEXT_CONCERN
    return None


def goal_support_reason(payload: dict) -> str | None:
    """A goal request can also open support directly, with the SUPPORT intent."""
    return safety_reason(payload) or ("goal_input" if payload.get("intent") == "SUPPORT" else None)


SUPPORT_COPY = "지금은 활동보다 안전을 먼저 살펴볼게요. 지원 화면에서 외부 도움을 선택할 수 있어요."

# Everything else waits until the person returns from support.
APP_AVAILABLE_ON_HOLD = frozenset({"preferences", "records", "checkins"})
GOAL_AVAILABLE_ON_HOLD = frozenset({"return"})
APP_KEPT_WITH_HOLD: frozenset[str] = frozenset()
