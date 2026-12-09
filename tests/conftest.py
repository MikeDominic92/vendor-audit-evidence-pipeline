import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

from backend.app import data  # noqa: E402


@pytest.fixture(scope="session")
def questions():
    return data.questions()


@pytest.fixture(scope="session")
def packets():
    return data.packets()


@pytest.fixture(scope="session")
def qmap(questions):
    return {q["id"]: q for q in questions}


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from backend.app.main import create_app

    return TestClient(create_app("sqlite+pysqlite:///:memory:"))
