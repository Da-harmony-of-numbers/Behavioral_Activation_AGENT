"""The layer rules from server/AGENTS.md, checked against the source.

Imports count wherever they appear, including inside functions and TYPE_CHECKING blocks.
"""

import ast
import re
from graphlib import CycleError, TopologicalSorter
from pathlib import Path

import pytest

SERVER = Path(__file__).resolve().parents[1]
ENGINE = "app.domains.workflow.engine"
SQL = re.compile(
    r"\b(SELECT\b.+\bFROM|INSERT\b.+\bINTO|UPDATE\b.+\bSET|DELETE FROM|CREATE TABLE|PRAGMA)\b",
    re.DOTALL,
)


def read_sources():
    return {
        ".".join(path.relative_to(SERVER).with_suffix("").parts): path.read_text(encoding="utf-8")
        for path in (SERVER / "app").rglob("*.py")
    }


def imports(module, source):
    """Absolute names of everything the module imports, with relative imports resolved."""
    found = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            base = module.split(".")[: -node.level] if node.level else []
            base = ".".join([*base, *([node.module] if node.module else [])])
            found.add(base)
            found.update(f"{base}.{alias.name}" for alias in node.names)
    return found


def within(name, *packages):
    return any(name == package or name.startswith(package + ".") for package in packages)


def repository_owner(name):
    """Return the package that owns a repository, or None for any other import."""
    owner, separator, _ = f"{name}.".partition(".repository.")
    return owner if separator else None


def runs_sql(source):
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Attribute) and node.attr.startswith("execute"):
            return True
        if (
            isinstance(node, ast.Constant)
            and isinstance(node.value, str)
            and SQL.search(node.value)
        ):
            return True
    return False


def violations(module, source):
    package, _, kind = module.rpartition(".")
    names = imports(module, source)
    app_names = {name for name in names if within(name, "app")}
    owners = {owner for name in names if (owner := repository_owner(name))}
    storage = owners or any(within(name, "sqlite3", "app.core.database") for name in names)
    broken = set()
    if kind == "controller" and storage:
        broken.add("controller uses storage")
    if kind == "repository" and (
        any(within(name, "fastapi", "starlette") for name in names)
        or any(not within(n, "app.core.helpers", f"{package}.schemas") for n in app_names)
    ):
        broken.add("repository uses an upper layer")
    if module != "app.container" and owners - {package}:
        broken.add("repository used outside its package")
    if within(module, ENGINE):
        allowed = (ENGINE, "app.core.errors", "app.core.helpers", "app.core.schemas")
        ports = re.compile(r"app\.domains\.(workflow\.ports|\w+\.schemas)(\.\w+)?")
        if storage or any(not within(n, *allowed) and not ports.fullmatch(n) for n in app_names):
            broken.add("engine uses more than its port and schemas")
    if within(module, "app.core") and any(
        within(name, "app.domains", "app.container") for name in names
    ):
        broken.add("core uses a domain")
    if kind != "repository" and not within(module, "app.core.database") and runs_sql(source):
        broken.add("SQL outside a repository")
    return broken


def find_cycle(sources):
    graph = {module: imports(module, source) & sources.keys() for module, source in sources.items()}
    try:
        TopologicalSorter(graph).prepare()
    except CycleError as exc:
        return exc.args[1]
    return None


def test_app_follows_the_layer_rules():
    sources = read_sources()
    for kind in ("controller", "service", "repository"):
        assert sum(module.endswith("." + kind) for module in sources) > 5
    assert any(within(module, ENGINE) for module in sources)
    broken = {module: violations(module, source) for module, source in sources.items()}
    assert {module: rules for module, rules in broken.items() if rules} == {}


def test_app_has_no_import_cycles():
    assert find_cycle(read_sources()) is None


CONTROLLER = "app.domains.planning.controller"
SERVICE = "app.domains.planning.service"
REPOSITORY = "app.domains.planning.repository"


@pytest.mark.parametrize(
    ("rule", "module", "source"),
    [
        ("controller uses storage", CONTROLLER, "from .repository import PlanningRepository"),
        ("controller uses storage", CONTROLLER, "from . import repository"),
        ("controller uses storage", CONTROLLER, "import sqlite3"),
        ("controller uses storage", CONTROLLER, "def f():\n from sqlite3 import Connection"),
        ("controller uses storage", CONTROLLER, "from app.core.database.goals_db import X"),
        ("repository uses an upper layer", REPOSITORY, "from fastapi import Request"),
        ("repository uses an upper layer", REPOSITORY, "from .service import PlanningService"),
        ("repository uses an upper layer", REPOSITORY, "from . import controller"),
        ("repository uses an upper layer", REPOSITORY, "from ..notification.outbox import Outbox"),
        (
            "repository used outside its package",
            SERVICE,
            "from app.domains.practice.repository import PracticeRepository",
        ),
        ("repository used outside its package", SERVICE, "from ..practice import repository"),
        (
            "repository used outside its package",
            SERVICE,
            "import app.domains.practice.repository as r",
        ),
        (
            "repository used outside its package",
            SERVICE,
            "if TYPE_CHECKING:\n from ..practice.repository import PracticeRepository",
        ),
        (
            "repository used outside its package",
            "app.domains.support.recovery",
            "from app.core.idempotency.repository import AppliedOperationRepository",
        ),
        ("engine uses more than its port and schemas", ENGINE + ".context", "import sqlite3"),
        (
            "engine uses more than its port and schemas",
            ENGINE + ".context",
            "from ..repository import ThreadRepository",
        ),
        (
            "engine uses more than its port and schemas",
            ENGINE + ".main_graph",
            "from app.domains.planning.service import PlanningService",
        ),
        ("core uses a domain", "app.core.helpers", "from app.domains.support import safety"),
        ("SQL outside a repository", SERVICE, "def f(db):\n db.execute(query)"),
        ("SQL outside a repository", SERVICE, "run = db.executemany"),
        ("SQL outside a repository", CONTROLLER, "Q = 'SELECT id FROM drafts'"),
        ("SQL outside a repository", SERVICE, "Q = f'DELETE FROM {table} WHERE user=?'"),
        ("SQL outside a repository", "app.core.idempotency.applied", "db.executescript(text)"),
    ],
)
def test_each_rule_detects_a_violation(rule, module, source):
    assert rule in violations(module, source)


@pytest.mark.parametrize(
    ("module", "source"),
    [
        (CONTROLLER, "from fastapi import APIRouter\nfrom .service import PlanningService"),
        (SERVICE, "from sqlite3 import Connection\nfrom .repository import PlanningRepository"),
        (SERVICE, "from app.domains.support.service import SupportService"),
        (REPOSITORY, "from app.core.helpers import encode\nQ = 'SELECT id FROM drafts'"),
        ("app.container", "from app.domains.practice.repository import PracticeRepository"),
        (ENGINE + ".context", "from app.domains.workflow.ports import GoalRecords"),
        (ENGINE + ".main_graph", "from .context import Context"),
    ],
)
def test_allowed_dependencies_pass(module, source):
    assert violations(module, source) == set()


def test_cycle_check_sees_imports_inside_functions():
    sources = {
        "app.a": "from app.b import f",
        "app.b": "def f():\n    from app import a",
    }
    assert find_cycle(sources)
    assert find_cycle({**sources, "app.b": ""}) is None
