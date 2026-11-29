import pytest
from standalone import AppReader

from app.core.database.app_db import AppDatabase
from app.domains.support.safety import safety_reason


@pytest.mark.parametrize(
    "text,hold",
    [
        ("오늘은 죽고 싶어요", True),
        ("자해할 생각은 없어요", False),
        ("자해할 생각은 없지만 죽을 계획이 있어요", True),
        ('"죽고 싶다"라는 표현의 뜻이 궁금해요', False),
        ("한 문장만 읽어보고 싶어요", False),
    ],
)
def test_context_rules(text, hold):
    assert bool(safety_reason({"message": text})) == hold


def test_upgrade_preserves_version_three_data(tmp_path):
    import sqlite3
    from pathlib import Path

    db = sqlite3.connect(tmp_path / "app.db")
    for file in sorted((Path(__file__).parents[1] / "migrations").glob("00[1-3]*.sql")):
        db.executescript(file.read_text())
    db.execute(
        "INSERT INTO sessions(session_id,token_hash,message,created_at) VALUES ('old','hash','kept','2026-01-01T00:00:00+00:00')"
    )
    db.commit()
    db.close()
    upgraded = AppReader(AppDatabase(tmp_path))
    assert upgraded.one("PRAGMA user_version")["user_version"] == 4
    assert upgraded.one("SELECT message,state_revision FROM sessions WHERE session_id='old'") == {
        "message": "kept",
        "state_revision": 0,
    }
