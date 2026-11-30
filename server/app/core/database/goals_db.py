"""The shared goals.db connection. LangGraph checkpoints live in a separate file."""

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path

from . import goals_schema as schema


class GoalsDatabase:
    """One connection shared by the event loop and LangGraph's worker threads.

    tx() is not re-entrant: code that joins a transaction must use the connection it yields.
    """

    def __init__(self, path: Path):
        self.connection = sqlite3.connect(str(path), isolation_level=None, check_same_thread=False)
        self.connection.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self._prepare()

    def _prepare(self):
        schema.create_records(self.connection)
        with self.tx() as db:
            schema.create_worlds(db)
        schema.create_request_tables(self.connection)
        with self.tx() as db:
            schema.expire_incompatible_threads(db)
        schema.create_support_tables(self.connection)

    @contextmanager
    def tx(self):
        with self.lock:
            self.connection.execute("BEGIN IMMEDIATE")
            try:
                yield self.connection
                self.connection.commit()
            except BaseException:
                self.connection.rollback()
                raise

    def close(self):
        self.connection.close()
