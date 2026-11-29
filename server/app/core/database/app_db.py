"""Short synchronous app.db transactions; no transaction spans an await."""

import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from app.core.errors import DomainError

MIGRATIONS = Path(__file__).resolve().parents[3] / "migrations"


class AppDatabase:
    """Opens a new connection for each transaction and for each group of reads."""

    def __init__(self, directory: Path):
        directory.mkdir(parents=True, exist_ok=True)
        self.path = directory / "app.db"
        with closing(self.connect()) as db:
            db.execute("PRAGMA journal_mode=WAL")
            version = db.execute("PRAGMA user_version").fetchone()[0]
            for path in sorted(MIGRATIONS.glob("*.sql")):
                if int(path.name.split("_")[0]) > version:
                    db.executescript("BEGIN IMMEDIATE;\n" + path.read_text() + "\nCOMMIT;")

    def connect(self):
        db = sqlite3.connect(self.path, timeout=0.25)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    @contextmanager
    def read(self):
        with closing(self.connect()) as db:
            yield db

    @contextmanager
    def tx(self):
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except sqlite3.OperationalError as exc:
            db.rollback()
            raise DomainError(
                "DATABASE_BUSY", "잠시 후 같은 요청으로 다시 시도해 주세요.", 503
            ) from exc
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()
