"""Record an external clinician's follow-up reference on the server, bound to one support episode."""

import argparse
import sqlite3
from pathlib import Path


def record(directory: Path, user: str, epoch: int, reference: str):
    if not reference.strip():
        raise ValueError("A follow-up reference is required")
    # mode=rw prevents accidentally creating an empty database at a mistyped path.
    with sqlite3.connect(
        (directory / "app.db").resolve().as_uri() + "?mode=rw", uri=True
    ) as common:
        row = common.execute(
            "SELECT support_hold,epoch,context_revision FROM sessions WHERE session_id=?", (user,)
        ).fetchone()
        screen = common.execute(
            "SELECT id FROM assessments WHERE session_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1",
            (user,),
        ).fetchone()
    if not row or row[:2] != (1, epoch):
        raise ValueError("No current support episode matches that session and epoch")
    with sqlite3.connect(
        (directory / "goals.db").resolve().as_uri() + "?mode=rw", uri=True
    ) as goals:
        goals.execute(
            "INSERT OR REPLACE INTO support_reviews(user,epoch,context_revision,assessment,reference) VALUES(?,?,?,?,?)",
            (user, epoch, row[2], screen[0] if screen else None, reference.strip()),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("session")
    parser.add_argument("epoch", type=int)
    parser.add_argument("reference", help="External review reference only, without clinical notes")
    args = parser.parse_args()
    record(args.directory, args.session, args.epoch, args.reference)
