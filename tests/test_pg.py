"""PostgreSQL 16 parity. Skipped unless REQUIRE_PG=1 and DATABASE_URL points at Postgres."""

import os

import pytest

pytestmark = pytest.mark.pg

REQUIRE_PG = os.environ.get("REQUIRE_PG") == "1"
URL = os.environ.get("DATABASE_URL", "")


@pytest.fixture(scope="module")
def pg_repo(packets):
    if not REQUIRE_PG:
        pytest.skip("REQUIRE_PG is unset; PostgreSQL 16 parity runs with docker compose up --wait and REQUIRE_PG=1")
    if not URL.startswith("postgresql"):
        pytest.fail("REQUIRE_PG=1 but DATABASE_URL is not a postgresql URL")
    import sqlalchemy as sa

    from backend.app.db import Repository, make_engine, metadata

    engine = make_engine(URL)
    metadata.drop_all(engine)
    repo = Repository(engine)
    repo.init(packets)
    with engine.connect() as conn:
        version = conn.execute(sa.text("SHOW server_version")).scalar()
    assert version.startswith("16"), version
    yield repo
    metadata.drop_all(engine)


def test_pg_fk_and_checks(pg_repo):
    from sqlalchemy.exc import IntegrityError

    from backend.app.db import reviews, vendors

    with pytest.raises(IntegrityError):
        with pg_repo.engine.begin() as conn:
            conn.execute(reviews.insert().values(packet_id="VP-404", score_tenths=1, band="x", verified_quotes=0, injections_blocked=0, created_at="t"))
    with pytest.raises(IntegrityError):
        with pg_repo.engine.begin() as conn:
            conn.execute(vendors.insert().values(packet_id="VP-99", vendor="x", domain="real.com", data_class="public", adversarial=0))


def test_pg_matches_sqlite_results(pg_repo, questions, packets):
    from backend.app.db import Repository, make_engine
    from backend.app.review import review_packet

    lite = Repository(make_engine("sqlite+pysqlite:///:memory:"))
    lite.init(packets)
    for p in packets[:6]:
        r = review_packet(questions, {d["doc"]: d["text"] for d in p["documents"]}, p["claims"], p["data_class"])
        pg_repo.save_review(p["packet_id"], r)
        lite.save_review(p["packet_id"], r)
    strip = lambda rows: [(r["packet_id"], r["score_tenths"], r["band"]) for r in rows]  # noqa: E731
    assert strip(pg_repo.search_reviews("")) == strip(lite.search_reviews(""))
    assert strip(pg_repo.search_reviews("LeDgEr")) == strip(lite.search_reviews("LeDgEr"))
