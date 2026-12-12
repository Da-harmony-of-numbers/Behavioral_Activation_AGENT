from collections.abc import Callable
from sqlite3 import Connection

from app.core.database.app_db import AppDatabase

from .repository import AppliedOperationRepository


class AppliedOperations:
    """Applies an app.db change at most once. The change and its mark share one transaction."""

    def __init__(self, database: AppDatabase, repository: AppliedOperationRepository):
        self.database = database
        self.repository = repository

    def applied(self, sid: str, key: str) -> bool:
        with self.database.tx() as db:
            return bool(self.repository.find(db, sid, key))

    def apply(self, sid: str, key: str, result: dict, change: Callable[[Connection], None]):
        with self.database.tx() as db:
            if self.repository.find(db, sid, key):
                return
            change(db)
            self.repository.add(db, sid, key, result)

    def erase(self, db: Connection, sid: str):
        self.repository.erase(db, sid)
