"""Seed data loaders (questions, crosswalk, controls, golden packets)."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data"
REPO_ROOT = Path(__file__).resolve().parents[2]
PACKETS_PATH = REPO_ROOT / "golden" / "cases" / "vendor_packets_30.jsonl"
SEED = 20261207


@lru_cache(maxsize=1)
def questions() -> list[dict]:
    return json.loads((DATA_DIR / "questions.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def crosswalk() -> dict:
    return json.loads((DATA_DIR / "crosswalk.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def frameworks_crosswalk() -> dict:
    return json.loads((DATA_DIR / "frameworks_crosswalk.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def knowledge_cards() -> list[dict]:
    return json.loads((DATA_DIR / "knowledge_cards.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def controls() -> dict:
    return json.loads((DATA_DIR / "controls.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def packets() -> list[dict]:
    lines = PACKETS_PATH.read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def packet_by_id(packet_id: str) -> dict | None:
    for p in packets():
        if p["packet_id"] == packet_id:
            return p
    return None


def documents_of(packet: dict) -> dict[str, str]:
    return {d["doc"]: d["text"] for d in packet["documents"]}
