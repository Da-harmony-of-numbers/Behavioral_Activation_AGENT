"""Retain Korean manual diagram labels and append exact registered node IDs."""

import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

SVG = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG)
ET.register_namespace("html", "http://www.w3.org/1999/xhtml")


def main():
    root = Path(__file__).resolve().parents[2] / "diagrams"
    native = json.loads((root / "native/workflow.json").read_text())
    names = {n["id"] for n in native["nodes"] if not n["id"].startswith("__")}
    tree = ET.parse(root / "svg/01_node_workflow.svg")
    found = set()
    for group in tree.iter(f"{{{SVG}}}g"):
        match = re.fullmatch(r"flowchart-(.+)-\d+", group.get("id", ""))
        if not match or match[1] not in names:
            continue
        name = match[1]
        label = next(c for c in group if c.tag == f"{{{SVG}}}g" and c.get("class") == "label")
        korean = "".join(label.itertext()).strip()
        group.remove(label)
        for text, y, size in [(korean, -7, 25), (name, 20, 15)]:
            ET.SubElement(
                group,
                f"{{{SVG}}}text",
                {
                    "x": "0",
                    "y": str(y),
                    "font-size": str(size),
                    "text-anchor": "middle",
                    "dominant-baseline": "central",
                    "data-node-name": name,
                },
            ).text = text
        found.add(name)
    if found != names:
        raise RuntimeError(f"Diagram/code node mismatch: {found ^ names}")
    tree.write(root / "svg/01_node_workflow_bilingual.svg", encoding="unicode")
    print(f"Preserved Korean labels and appended {len(found)} registered node names")


if __name__ == "__main__":
    main()
