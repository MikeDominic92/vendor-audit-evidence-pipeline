"""FastAPI service: the same deterministic engine the browser runs, plus persistence.

Run: uv run uvicorn backend.app.main:app --reload
"""

from __future__ import annotations

import json
from datetime import date
from typing import Any

from fastapi import FastAPI, HTTPException, Query

from . import data
from .crosswalk_engine import all_frameworks_readiness, compose_crosswalk
from .db import Repository, make_engine
from .evaluation import run_eval
from .extract import extract_claims
from .gate import run_gate
from .knowledge import DEFAULT_AS_OF, ask_ilma, lint_knowledge_cards
from .models import (
    ArchiveRequest, ExtractRequest, GateRequest, Health, KnowledgeAskRequest, KnowledgeLintRequest,
    ReviewRequest, ScoreRequest, SmeRouteRequest, StampRequest,
)
from .oscal import assessment_results
from .review import review_packet
from .scorer import score
from .tines import build_story


def _claims(models: list) -> list[dict]:
    return [m.model_dump() for m in models]


def create_app(database_url: str | None = None) -> FastAPI:
    app = FastAPI(title="VendorAuditAI", version="1.0.0", description="Verbatim quote gate, deterministic risk scoring, OSCAL 1.2.1 and flat Tines export.")
    repo = Repository(make_engine(database_url))
    repo.init(data.packets())
    app.state.repo = repo
    questions = data.questions()
    review_docs: dict[int, dict] = {}

    def packet_or_404(packet_id: str) -> dict:
        p = data.packet_by_id(packet_id)
        if p is None:
            raise HTTPException(404, f"unknown packet {packet_id}")
        return p

    @app.get("/api/v1/health", response_model=Health)
    def health() -> dict:
        return {"status": "ok", "database": repo.dialect(), "seed": data.SEED, "questions": len(questions), "packets": len(data.packets())}

    @app.get("/api/v1/questions")
    def get_questions() -> list[dict]:
        return questions

    @app.get("/api/v1/crosswalk")
    def get_crosswalk() -> dict:
        return data.crosswalk()

    @app.get("/api/v1/packets")
    def list_packets() -> list[dict]:
        return [{k: p[k] for k in ("packet_id", "vendor", "domain", "service", "data_class", "adversarial", "attacks")} for p in data.packets()]

    @app.get("/api/v1/packets/{packet_id}")
    def get_packet(packet_id: str) -> dict:
        return packet_or_404(packet_id)

    @app.post("/api/v1/extract")
    def extract(req: ExtractRequest) -> dict:
        return {"claims": extract_claims(questions, req.documents.as_dict())}

    @app.post("/api/v1/gate")
    def gate(req: GateRequest) -> dict:
        result = run_gate(questions, req.documents.as_dict(), _claims(req.claims))
        result["statuses"] = {r["question_id"]: r["status"] for r in result["rows"]}
        return result

    @app.post("/api/v1/score")
    def post_score(req: ScoreRequest) -> dict:
        return score(questions, req.statuses, req.data_class)

    @app.post("/api/v1/review")
    def review(req: ReviewRequest) -> dict:
        packet = packet_or_404(req.packet_id) if req.packet_id else None
        if packet is None and (req.documents is None or req.claims is None):
            raise HTTPException(422, "provide packet_id, or documents and claims")
        documents = req.documents.as_dict() if req.documents else data.documents_of(packet)
        claims = _claims(req.claims) if req.claims is not None else packet["claims"]
        data_class = req.data_class or (packet["data_class"] if packet else "restricted")
        result: dict[str, Any] = review_packet(questions, documents, claims, data_class)
        if req.persist:
            if packet is None:
                raise HTTPException(422, "persist requires a packet_id")
            rid = repo.save_review(packet["packet_id"], result)
            review_docs[rid] = {"packet": packet, "review": result}
            result["review_id"] = rid
        return result

    @app.post("/api/v1/stamps")
    def stamp(req: StampRequest) -> dict:
        try:
            done = repo.stamp(req.review_id, req.question_ids, req.approver)
        except LookupError as exc:
            raise HTTPException(404, str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc
        return {"review_id": req.review_id, "stamped": done}

    @app.post("/api/v1/sme-routes")
    def sme(req: SmeRouteRequest) -> dict:
        try:
            repo.route_sme(req.review_id, req.question_id, req.owner)
        except LookupError as exc:
            raise HTTPException(404, str(exc)) from exc
        return {"review_id": req.review_id, "question_id": req.question_id, "owner": req.owner}

    @app.get("/api/v1/reviews")
    def list_reviews(vendor: str = Query(default="", max_length=80)) -> list[dict]:
        return repo.search_reviews(vendor)

    @app.get("/api/v1/oscal/assessment-results/{packet_id}")
    def oscal(packet_id: str) -> dict:
        p = packet_or_404(packet_id)
        r = review_packet(questions, data.documents_of(p), p["claims"], p["data_class"])
        return assessment_results(questions, p, r)

    @app.post("/api/v1/oscal/archive")
    def archive(req: ArchiveRequest) -> dict:
        entry = review_docs.get(req.review_id)
        if entry is None:
            raise HTTPException(404, "review not found in this process; persist a review first")
        doc = assessment_results(questions, entry["packet"], entry["review"])
        repo.archive(req.review_id, json.dumps(doc, ensure_ascii=False))
        return {"review_id": req.review_id, "archived": True, "uuid": doc["assessment-results"]["uuid"]}

    @app.get("/api/v1/tines/story")
    def tines_story() -> dict:
        return build_story()

    @app.get("/api/v1/eval")
    def evaluation() -> dict:
        return run_eval(questions, data.packets())

    def reviewed_packet(packet_id: str | None) -> tuple[dict | None, dict | None]:
        if packet_id is None:
            return None, None
        packet = packet_or_404(packet_id)
        result = review_packet(questions, data.documents_of(packet), packet["claims"], packet["data_class"])
        return packet, result

    @app.get("/api/v1/frameworks")
    def get_frameworks(packet_id: str | None = None, include_controls: bool = False) -> dict:
        _, result = reviewed_packet(packet_id)
        catalog = data.frameworks_crosswalk()
        readiness = all_frameworks_readiness(catalog, result, include_controls=include_controls) if result else []
        return {**catalog, "packet_id": packet_id, "readiness": readiness}

    @app.get("/api/v1/frameworks/compose")
    def get_composition(source: str, target: str, packet_id: str | None = None, program: str | None = None) -> dict:
        _, result = reviewed_packet(packet_id)
        try:
            return compose_crosswalk(data.frameworks_crosswalk(), source, target, result, {"program": program})
        except KeyError as exc:
            raise HTTPException(404, f"unknown framework {exc.args[0]}") from exc

    @app.get("/api/v1/knowledge/cards")
    def get_knowledge_cards(as_of: date = date.fromisoformat(DEFAULT_AS_OF)) -> dict:
        cards = data.knowledge_cards()
        return {"cards": cards, "lint": lint_knowledge_cards(cards, data.frameworks_crosswalk(), as_of.isoformat())}

    @app.post("/api/v1/knowledge/lint")
    def lint_cards(req: KnowledgeLintRequest) -> dict:
        cards = [*data.knowledge_cards(), *req.cards]
        if req.card is not None:
            cards.append(req.card)
        return lint_knowledge_cards(cards, data.frameworks_crosswalk(), req.as_of.isoformat())

    @app.post("/api/v1/knowledge/ask")
    def ask(req: KnowledgeAskRequest) -> dict:
        packet, result = reviewed_packet(req.packet_id)
        return ask_ilma(req.query, data.knowledge_cards(), data.frameworks_crosswalk(), questions,
                        packet, result, req.as_of.isoformat())

    return app


app = create_app()
