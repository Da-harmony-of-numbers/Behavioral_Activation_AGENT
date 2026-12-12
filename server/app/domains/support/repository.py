class SupportRepository:
    """goals.db: support_reviews. scripts/record_support_review.py adds the rows."""

    def has_review(self, db, user, epoch, context_revision):
        return bool(
            db.execute(
                "SELECT 1 FROM support_reviews WHERE user=? AND epoch=? AND context_revision=?",
                (user, epoch, context_revision),
            ).fetchone()
        )

    def mark_returned(self, db, user, epoch):
        db.execute("UPDATE support_reviews SET returned=1 WHERE user=? AND epoch=?", (user, epoch))

    def returned_after(self, db, user, assessment_id):
        return bool(
            db.execute(
                "SELECT 1 FROM support_reviews WHERE user=? AND assessment=? AND returned=1",
                (user, assessment_id),
            ).fetchone()
        )

    def erase(self, db, user):
        db.execute("DELETE FROM support_reviews WHERE user=?", (user,))
