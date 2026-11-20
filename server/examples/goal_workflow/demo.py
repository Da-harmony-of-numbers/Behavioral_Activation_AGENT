"""Run without an API key; use a temporary directory so each run is reproducible."""

import asyncio
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver

from goal_workflow import DemoRoles, GoalWorkflow, SQLiteStore


async def main():
    start = datetime.now(UTC) + timedelta(hours=1)
    with TemporaryDirectory(prefix="ba-goal-demo-") as folder:
        store = SQLiteStore(Path(folder) / "app.db")
        async with AsyncSqliteSaver.from_conn_string(str(Path(folder) / "checkpoints.db")) as cp:
            # Synthetic demo input only. The host supplies its real input safety policy.
            workflow = GoalWorkflow(store, cp, DemoRoles(), safety_check=lambda _: False)
            waiting = await workflow.start(
                "demo-user",
                {
                    "request_id": "demo-plan",
                    "profile": {"values": ["배움"], "routines": ["저녁에 책 읽기"]},
                    "tasks": [{"id": "read", "title": "발표 자료 읽고 요약하기", "minutes": 30}],
                    "windows": [
                        {
                            "start": start.isoformat(),
                            "end": (start + timedelta(hours=1)).isoformat(),
                        }
                    ],
                },
            )
            draft = waiting["interrupts"][0]["draft"]
            print("1. 계획 제안:", waiting["status"])
            # This explicit decision stands in for the demo user's approval button.
            confirmed = await workflow.resume(
                "demo-user",
                waiting["thread_id"],
                {
                    "action": "approve",
                    "draft_id": draft["id"],
                    "version": draft["version"],
                },
            )
            print("2. 사용자 승인:", confirmed["status"])
            for i, step in enumerate(draft["steps"]):
                result = store.complete(
                    "demo-user",
                    f"demo-complete-{i}",
                    draft["id"],
                    draft["version"],
                    step["id"],
                    datetime.now(UTC).isoformat(),
                )
                print("3. 완료 보고:", json.dumps(result, ensure_ascii=False))
            print("4. 누적 결과:", json.dumps(store.history("demo-user"), ensure_ascii=False))
        store.close()


if __name__ == "__main__":
    asyncio.run(main())
