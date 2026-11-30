"""Create the bilingual Mermaid source from the Korean figure and registered Main Workflow nodes."""

import json
import re
from pathlib import Path


def main():
    diagrams = Path(__file__).resolve().parents[2] / "diagrams"
    native = json.loads((diagrams / "native/main-workflow.json").read_text())
    names = {node["id"] for node in native["nodes"] if not node["id"].startswith("__")}
    source = (diagrams / "sources/01_node_workflow.mmd").read_text()
    for name in sorted(names):
        pattern = rf'(?m)^(\s*{re.escape(name)}\[")([^"\n]+)("\])'
        source, count = re.subn(pattern, rf"\g<1>\g<2><br/>{name}\g<3>", source)
        if count != 1:
            raise ValueError(f"Expected one Korean label for {name}, found {count}")
    (diagrams / "sources/01_node_workflow_bilingual.mmd").write_text(source)


if __name__ == "__main__":
    main()
