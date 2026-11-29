"""Run the PLAN branch of the hosted Main Workflow with a synthetic session."""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def main():
    start = datetime.now(UTC) + timedelta(hours=1)
    with TemporaryDirectory(prefix="ba-plan-demo-") as folder:
        app = create_app(Settings(data_dir=Path(folder), habit_model=None))
        with TestClient(app) as client:

            def post(path, payload, id_field="request_id"):
                response = client.post(path, json={id_field: str(uuid4()), **payload})
                response.raise_for_status()
                return response.json()

            def decide(state, action, **fields):
                run = state["goal_workspace"]["run"]
                prompt = run["interrupts"][0]
                return post(
                    "/api/goals/resume",
                    {
                        "thread_id": run["thread_id"],
                        "interrupt_id": prompt["interrupt_id"],
                        "decision": {"action": action, **fields},
                    },
                )

            session = client.post("/api/sessions")
            session.raise_for_status()
            client.headers["Authorization"] = "Bearer " + session.json()["access_token"]
            post("/api/assessments", {"answers": [0] * 9})
            state = post(
                "/api/goals/start",
                {
                    "intent": "PLAN",
                    "profile": {"values": ["배움"]},
                    "tasks": [{"id": "read", "title": "발표 자료 읽고 요약하기", "minutes": 30}],
                    "windows": [
                        {
                            "start": start.isoformat(),
                            "end": (start + timedelta(hours=1)).isoformat(),
                        }
                    ],
                },
            )
            state = decide(state, "continue_safe")
            draft = state["goal_workspace"]["run"]["interrupts"][0]["draft"]
            print("계획 제안", [step["title"] for step in draft["steps"]])
            state = decide(state, "approve", draft_id=draft["id"], version=draft["version"])
            print("사용자 승인", state["goal_workspace"]["run"]["status"])
            for step in draft["steps"]:
                state = post(
                    "/api/goals/complete",
                    {
                        "plan_id": draft["id"],
                        "version": draft["version"],
                        "step_id": step["id"],
                        "occurred_at": datetime.now(UTC).isoformat(),
                    },
                    id_field="event_id",
                )
            print("완료 기록", len(state["goal_workspace"]["completions"]))


if __name__ == "__main__":
    main()
