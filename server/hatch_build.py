from pathlib import Path

from hatchling.builders.hooks.plugin.interface import BuildHookInterface


class PersonaBuildHook(BuildHookInterface):
    """Ship the same persona documents for wheel, sdist and wheel-from-sdist builds."""

    def initialize(self, version, build_data):
        root = Path(self.root)
        for role in ("action-shaping", "reflection"):
            filename = f"{role}-agent-persona.md"
            target = f"app/domains/workflow/engine/personas/{filename}"
            # In an unpacked sdist, the documents are already regular package data.
            if not (root / target).is_file():
                source = root.parent / "docs" / "architecture" / filename
                build_data["force_include"][str(source)] = target
