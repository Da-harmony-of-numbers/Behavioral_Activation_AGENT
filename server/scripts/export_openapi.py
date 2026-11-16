"""Export the actual FastAPI contract for mobile type generation."""

import argparse
import json
from pathlib import Path

from app.main import create_app

target = Path(__file__).parents[2] / "docs" / "contracts" / "openapi.json"
content = json.dumps(create_app().openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n"
parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
if args.check:
    if not target.exists() or target.read_text() != content:
        raise SystemExit("OpenAPI contract changed; run: uv run python -m scripts.export_openapi")
else:
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content)
    print(target)
