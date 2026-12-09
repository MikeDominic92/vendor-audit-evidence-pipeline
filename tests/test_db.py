"""SQLite repository: STRICT tables, foreign keys ON, check constraints, ILIKE and NULLS LAST."""

import pytest
import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError, StatementError

from backend.app.db import Repository, make_engine, review_items, reviews, stamps, vendors
from backend.app.review import review_packet


@pytest.fixture()
def repo(packets):
    r = Repository(make_engine("sqlite+pysqlite:///:memory:"))
    r.init(packets)
    return r


def test_foreign_keys_pragma_is_on(repo):
    with repo.engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_tables_are_strict(repo):
    with repo.engine.connect() as conn:
        for t in ("vendors", "reviews", "review_items", "stamps", "oscal_archives"):
            sql = conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE name = ?", (t,)).scalar()
            assert sql.rstrip().endswith("STRICT"), t


def test_strict_rejects_wrong_types(repo):
    with pytest.raises((IntegrityError, StatementError, Exception)):
        with repo.engine.begin() as conn:
            conn.exec_driver_sql("INSERT INTO reviews (packet_id, score_tenths, band, verified_quotes, injections_blocked, created_at) VALUES ('VP-01', 'high', 'x', 1, 0, 'now')")


def test_fk_violation_raises(repo):
    with pytest.raises(IntegrityError):
        with repo.engine.begin() as conn:
            conn.execute(reviews.insert().values(packet_id="VP-404", score_tenths=10, band="x", verified_quotes=0, injections_blocked=0, created_at="t"))


def test_check_constraints(repo):
    with pytest.raises(IntegrityError):
        with repo.engine.begin() as conn:
            conn.execute(vendors.insert().values(packet_id="VP-99", vendor="Real Co", domain="real.com", data_class="public", adversarial=0))
    with pytest.raises(IntegrityError):
        with repo.engine.begin() as conn:
            conn.execute(reviews.insert().values(packet_id="VP-01", score_tenths=1001, band="x", verified_quotes=0, injections_blocked=0, created_at="t"))


def test_review_roundtrip_stamps_and_cascade(repo, questions, packets):
    p = packets[1]
    review = review_packet(questions, {d["doc"]: d["text"] for d in p["documents"]}, p["claims"], p["data_class"])
    for row in review["rows"]:
        row.setdefault("bucket", row["bucket"])
    rid = repo.save_review(p["packet_id"], review)
    assert len(repo.items(rid)) == 40
    exact = review["buckets"]["exact_match"][:2]
    assert repo.stamp(rid, exact, "auditor") == exact
    with pytest.raises(IntegrityError):
        with repo.engine.begin() as conn:
            conn.execute(stamps.insert().values(review_id=rid, question_id=exact[0], approver="dup", stamped_at="t"))
    with repo.engine.begin() as conn:
        conn.execute(vendors.delete().where(vendors.c.packet_id == p["packet_id"]))
    with repo.engine.connect() as conn:
        assert conn.execute(sa.select(sa.func.count()).select_from(review_items)).scalar() == 0
        assert conn.execute(sa.select(sa.func.count()).select_from(stamps)).scalar() == 0


def test_search_is_case_insensitive_and_ordered(repo, questions, packets):
    for p in packets[:4]:
        r = review_packet(questions, {d["doc"]: d["text"] for d in p["documents"]}, p["claims"], p["data_class"])
        repo.save_review(p["packet_id"], r)
    rows = repo.search_reviews("LEDGER")
    assert [r["domain"] for r in rows] == ["meridian-ledger.invalid"]
    allrows = repo.search_reviews("")
    scores = [r["score_tenths"] for r in allrows]
    assert scores == sorted(scores)
