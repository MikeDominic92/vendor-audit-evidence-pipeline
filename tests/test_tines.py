"""Flat Tines story export."""

import json

from backend.app.tines import STAGES, build_story, serialize, validate_story

from .conftest import ROOT

STORY_PATH = ROOT / "tines" / "vendor_audit_evidence_pipeline.tines.json"


def test_committed_story_matches_builder():
    assert STORY_PATH.read_text(encoding="utf-8") == serialize(build_story())


def test_story_is_flat_and_valid():
    story = json.loads(STORY_PATH.read_text())
    assert validate_story(story) == []
    assert isinstance(story["schema_version"], int)
    assert story["send_to_stories"] == []
    assert not any("SendToStory" in a["type"] for a in story["agents"])
    assert len(STAGES) == 6


def test_placeholders_not_live_values():
    story = build_story()
    text = json.dumps(story)
    webhook = story["agents"][0]
    assert webhook["type"] == "Agents::WebhookAgent"
    assert len(webhook["options"]["path"]) == 32
    assert "<<RESOURCE.vendoraudit_api_base>>" in text
    assert "<<CREDENTIAL.vendoraudit_api_token>>" in text
    assert "@" not in text.replace("<<", "").replace(">>", "")


def test_validator_rejects_substories_and_emails():
    story = build_story()
    story["agents"].append({**story["agents"][1], "type": "Agents::SendToStoryAgent", "guid": "f" * 32})
    errs = validate_story(story)
    assert any("embedded" in e for e in errs)
    story = build_story()
    story["description"] = "contact ops@vendor.example.com"
    assert any("email" in e for e in validate_story(story))
    story = build_story()
    story["links"].append({"source": 0, "receiver": 99})
    assert any("links" in e for e in validate_story(story))
