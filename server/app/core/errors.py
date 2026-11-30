class DomainError(Exception):
    def __init__(self, code: str, message: str, status: int = 409):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


class Conflict(ValueError):
    """A goal command that no longer matches stored state. The text is the API error code."""


def workflow_unavailable() -> DomainError:
    return DomainError(
        "WORKFLOW_UNAVAILABLE",
        "기존 워크플로우가 제거되어 활동 제안과 승인 기능을 사용할 수 없어요.",
        503,
    )
