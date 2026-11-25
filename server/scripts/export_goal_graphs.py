"""Export native Graph API topology. Run from server with uv run python -m scripts.export_goal_graphs."""

import json
from pathlib import Path

from langgraph.checkpoint.memory import InMemorySaver

from goal_workflow.graph import build_graph, build_preparation
from goal_workflow.habit_graph import build_habit_graph


def main():
    out = Path(__file__).resolve().parents[2] / "diagrams/native"
    out.mkdir(parents=True, exist_ok=True)
    for name, graph in [
        ("habit-workflow", build_habit_graph(InMemorySaver())),
        ("workflow", build_graph(InMemorySaver())),
        ("preparation", build_preparation()),
    ]:
        native = graph.get_graph()
        (out / f"{name}.mmd").write_text(native.draw_mermaid())
        (out / f"{name}.json").write_text(
            json.dumps(native.to_json(), ensure_ascii=False, indent=2)
        )
        print(name, len(native.nodes), "vertices", len(native.edges), "edges")


if __name__ == "__main__":
    main()
