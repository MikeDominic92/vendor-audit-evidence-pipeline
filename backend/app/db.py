"""Dual-mode repository: SQLite (default, STRICT tables, foreign keys ON) or PostgreSQL 16.

DATABASE_URL selects the backend, e.g.
  sqlite+pysqlite:///./vendoraudit.db                       (default)
  postgresql+psycopg://vendoraudit:vendoraudit@localhost:5432/vendoraudit
"""

from __future__ import annotations

import os
from datetime import UTC, datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool

metadata = sa.MetaData()
STATUS_SQL = "'met','partial','not_met','insufficient_evidence'"
BUCKET_SQL = "'exact_match','human_review','insufficient'"

vendors = sa.Table(
    "vendors", metadata,
    sa.Column("packet_id", sa.Text, primary_key=True),
    sa.Column("vendor", sa.Text, nullable=False),
    sa.Column("domain", sa.Text, nullable=False, unique=True),
    sa.Column("data_class", sa.Text, nullable=False),
    sa.Column("adversarial", sa.Integer, nullable=False),
    sa.CheckConstraint("domain LIKE '%.invalid'", name="ck_vendor_domain_invalid_tld"),
    sa.CheckConstraint("data_class IN ('restricted','confidential','internal','public')", name="ck_vendor_data_class"),
    sqlite_strict=True,
)

reviews = sa.Table(
    "reviews", metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    sa.Column("packet_id", sa.Text, sa.ForeignKey("vendors.packet_id", ondelete="CASCADE"), nullable=False),
    sa.Column("score_tenths", sa.Integer, nullable=False),
    sa.Column("band", sa.Text, nullable=False),
    sa.Column("verified_quotes", sa.Integer, nullable=False),
    sa.Column("injections_blocked", sa.Integer, nullable=False),
    sa.Column("created_at", sa.Text, nullable=False),
    sa.CheckConstraint("score_tenths BETWEEN 0 AND 1000", name="ck_review_score_range"),
    sqlite_strict=True,
)

review_items = sa.Table(
    "review_items", metadata,
    sa.Column("review_id", sa.Integer, sa.ForeignKey("reviews.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("question_id", sa.Text, primary_key=True),
    sa.Column("status", sa.Text, nullable=False),
    sa.Column("bucket", sa.Text, nullable=False),
    sa.Column("gate_verdict", sa.Text, nullable=False),
    sa.Column("rejection_code", sa.Text, nullable=True),
    sa.Column("sme_owner", sa.Text, nullable=True),
    sa.CheckConstraint(f"status IN ({STATUS_SQL})", name="ck_item_status"),
    sa.CheckConstraint(f"bucket IN ({BUCKET_SQL})", name="ck_item_bucket"),
    sqlite_strict=True,
)

stamps = sa.Table(
    "stamps", metadata,
    sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
    sa.Column("review_id", sa.Integer, nullable=False),
    sa.Column("question_id", sa.Text, nullable=False),
    sa.Column("approver", sa.Text, nullable=False),
    sa.Column("stamped_at", sa.Text, nullable=False),
    sa.ForeignKeyConstraint(["review_id", "question_id"], ["review_items.review_id", "review_items.question_id"], ondelete="CASCADE"),
    sa.UniqueConstraint("review_id", "question_id", name="uq_stamp_once"),
    sqlite_strict=True,
)

archives = sa.Table(
    "oscal_archives", metadata,
    sa.Column("review_id", sa.Integer, sa.ForeignKey("reviews.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("document", sa.Text, nullable=False),
    sqlite_strict=True,
)


def database_url() -> str:
    return os.environ.get("DATABASE_URL", "sqlite+pysqlite:///./vendoraudit.db")


def make_engine(url: str | None = None) -> Engine:
    url = url or database_url()
    if url.startswith("sqlite"):
        kwargs: dict[str, Any] = {"connect_args": {"check_same_thread": False}}
        if ":memory:" in url or url.endswith("://"):
            kwargs["poolclass"] = StaticPool
        engine = sa.create_engine(url, **kwargs)

        @sa.event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _record):  # pragma: no cover - exercised via tests
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

        return engine
    return sa.create_engine(url, pool_pre_ping=True)


def now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class Repository:
    def __init__(self, engine: Engine):
        self.engine = engine

    def init(self, packets: list[dict]) -> None:
        metadata.create_all(self.engine)
        with self.engine.begin() as conn:
            existing = {r[0] for r in conn.execute(sa.select(vendors.c.packet_id))}
            rows = [
                {"packet_id": p["packet_id"], "vendor": p["vendor"], "domain": p["domain"], "data_class": p["data_class"], "adversarial": int(p["adversarial"])}
                for p in packets if p["packet_id"] not in existing
            ]
            if rows:
                conn.execute(vendors.insert(), rows)

    def dialect(self) -> str:
        return self.engine.dialect.name

    def save_review(self, packet_id: str, review: dict) -> int:
        with self.engine.begin() as conn:
            rid = conn.execute(reviews.insert().values(
                packet_id=packet_id,
                score_tenths=review["risk"]["score_tenths"],
                band=review["risk"]["band"],
                verified_quotes=review["verified_quotes"],
                injections_blocked=review["injections_blocked"],
                created_at=now_iso(),
            ).returning(reviews.c.id)).scalar_one()
            conn.execute(review_items.insert(), [
                {"review_id": rid, "question_id": r["question_id"], "status": r["status"], "bucket": r["bucket"],
                 "gate_verdict": r["gate_verdict"], "rejection_code": r["rejection_code"], "sme_owner": None}
                for r in review["rows"]
            ])
        return int(rid)

    def items(self, review_id: int) -> list[dict]:
        with self.engine.connect() as conn:
            rows = conn.execute(sa.select(review_items).where(review_items.c.review_id == review_id).order_by(review_items.c.question_id))
            return [dict(r._mapping) for r in rows]

    def stamp(self, review_id: int, question_ids: list[str], approver: str) -> list[str]:
        """Stamp verified rows only. Returns stamped ids; raises ValueError on unverifiable rows."""
        items = {i["question_id"]: i for i in self.items(review_id)}
        if not items:
            raise LookupError("review not found")
        bad = [q for q in question_ids if q not in items or items[q]["gate_verdict"] != "verified"]
        if bad:
            raise ValueError(f"only gate-verified rows can be stamped: {', '.join(bad)}")
        done = []
        with self.engine.begin() as conn:
            already = {r[0] for r in conn.execute(sa.select(stamps.c.question_id).where(stamps.c.review_id == review_id))}
            for q in question_ids:
                if q in already or q in done:
                    continue
                conn.execute(stamps.insert().values(review_id=review_id, question_id=q, approver=approver, stamped_at=now_iso()))
                done.append(q)
        return done

    def route_sme(self, review_id: int, question_id: str, owner: str) -> None:
        with self.engine.begin() as conn:
            res = conn.execute(review_items.update().where(
                (review_items.c.review_id == review_id) & (review_items.c.question_id == question_id)
            ).values(sme_owner=owner))
            if res.rowcount != 1:
                raise LookupError("review item not found")

    def archive(self, review_id: int, document: str) -> None:
        with self.engine.begin() as conn:
            conn.execute(archives.delete().where(archives.c.review_id == review_id))
            conn.execute(archives.insert().values(review_id=review_id, document=document))

    def search_reviews(self, vendor_query: str = "", limit: int = 50) -> list[dict]:
        q = (
            sa.select(reviews.c.id, reviews.c.packet_id, vendors.c.vendor, vendors.c.domain, reviews.c.score_tenths, reviews.c.band, reviews.c.created_at)
            .join(vendors, vendors.c.packet_id == reviews.c.packet_id)
            .order_by(reviews.c.score_tenths.asc().nulls_last(), reviews.c.id.asc())
            .limit(limit)
        )
        if vendor_query:
            pattern = f"%{vendor_query}%"
            q = q.where(vendors.c.vendor.ilike(pattern) | vendors.c.domain.ilike(pattern))
        with self.engine.connect() as conn:
            return [dict(r._mapping) for r in conn.execute(q)]
