"""Export native Graph API topology (xray=False & xray=True).
Run from server with: uv run python -m scripts.export_goal_graphs
"""

import json
from pathlib import Path

from langgraph.checkpoint.memory import InMemorySaver

from app.domains.workflow.engine.main_graph import build_main_graph


def main():
    out = Path(__file__).resolve().parents[2] / "diagrams/native"
    out.mkdir(parents=True, exist_ok=True)
    compiled = build_main_graph(InMemorySaver())
    for name, xray in [("main-workflow", False), ("main-workflow-xray", True)]:
        native = compiled.get_graph(xray=xray)
        (out / f"{name}.mmd").write_text(native.draw_mermaid(), encoding="utf-8")
        (out / f"{name}.json").write_text(
            json.dumps(native.to_json(), ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(name, len(native.nodes), "vertices", len(native.edges), "edges")


if __name__ == "__main__":
    main()
