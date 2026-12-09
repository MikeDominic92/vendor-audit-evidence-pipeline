"""Clean-room, anti-slop, zero-rank, zero-dash, zero-secret and claims-parity checker.

Scans every file git would ship (tracked plus untracked-but-not-ignored) and the
built frontend/dist/ tree, including binary assets. Every forbidden literal is
stored base64-encoded in config/denylist.json and decoded here at runtime, so this
file itself contains none of the strings it forbids.

Exit 0 only when there are zero violations.

Usage: uv run python scripts/check_confidentiality.py [--root PATH] [--no-dist] [--quiet]
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EMAIL_RX = re.compile(rb"[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})\b")
ALLOWED_EMAIL_DOMAINS = (".invalid", ".example", "example.com", "example.org", "example.net", "users.noreply.github.com")
CLAIM_RX = re.compile(r"<!-- claim:([a-z_]+) -->(.*?)<!-- /claim -->")
METRICS_RX = re.compile(r"<!-- metrics:start -->(.*?)<!-- metrics:end -->", re.S)
UI_SUITE_CLAIMS = ("packets_passed", "false_met_rate", "injection_resistance", "injections_blocked")


@dataclass
class Violation:
    file: str
    line: int
    rule: str
    detail: str

    def __str__(self) -> str:
        return f"{self.file}:{self.line}: [{self.rule}] {self.detail}"


def load_patterns(root: Path) -> list[tuple[str, str, re.Pattern[bytes], re.Pattern[str]]]:
    cfg = json.loads((root / "config" / "denylist.json").read_text(encoding="utf-8"))
    out = []
    for p in cfg["patterns"]:
        src = base64.b64decode(p["regex_b64"]).decode("utf-8")
        flags = re.I if "i" in p["flags"] else 0
        out.append((p["id"], p["category"], re.compile(src.encode("utf-8"), flags), re.compile(src, flags)))
    return out


def shipped_files(root: Path, include_dist: bool) -> list[Path]:
    try:
        listing = subprocess.run(
            ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
            cwd=root, capture_output=True, check=True,
        ).stdout.split(b"\0")
        files = [root / f.decode("utf-8") for f in listing if f]
    except (subprocess.CalledProcessError, FileNotFoundError):
        skip = {".git", "node_modules", ".venv", "dist", "__pycache__", ".pytest_cache", "test-results"}
        files = [p for p in root.rglob("*") if p.is_file() and not (set(p.relative_to(root).parts) & skip)]
    files = [f for f in files if f.is_file()]
    dist = root / "frontend" / "dist"
    if include_dist and dist.is_dir():
        files += [p for p in dist.rglob("*") if p.is_file()]
    return sorted(set(files))


def line_of(data: bytes, index: int) -> int:
    return data.count(b"\n", 0, index) + 1


def scan_file(path: Path, root: Path, patterns) -> list[Violation]:
    rel = path.relative_to(root).as_posix()
    data = path.read_bytes()
    out: list[Violation] = []
    try:
        text: str | None = data.decode("utf-8")
    except UnicodeDecodeError:
        text = None
    for pid, category, rx_bytes, rx_text in patterns:
        if text is not None:
            for m in rx_text.finditer(text):
                out.append(Violation(rel, text.count("\n", 0, m.start()) + 1, f"{category}:{pid}", "forbidden token"))
        else:
            for m in rx_bytes.finditer(data):
                out.append(Violation(rel, line_of(data, m.start()), f"{category}:{pid}", "forbidden token in binary"))
    if text is not None:
        for m in EMAIL_RX.finditer(data):
            domain = m.group(1).decode("ascii", "replace").lower()
            if not domain.endswith(ALLOWED_EMAIL_DOMAINS):
                out.append(Violation(rel, line_of(data, m.start()), "privacy:email", f"non-synthetic email domain {domain}"))
    if rel.startswith("frontend/dist/"):
        if rel.endswith(".map"):
            out.append(Violation(rel, 0, "build:sourcemap", "sourcemap file in dist"))
        if text is not None and "sourceMappingURL" in text:
            out.append(Violation(rel, 0, "build:sourcemap", "sourceMappingURL comment in dist"))
    return out


def check_data(root: Path) -> list[Violation]:
    out: list[Violation] = []
    qpath = root / "backend" / "app" / "data" / "questions.json"
    questions = json.loads(qpath.read_text(encoding="utf-8"))
    ids = [q["id"] for q in questions]
    if ids != [f"VA-{i:02d}" for i in range(1, 41)]:
        out.append(Violation("backend/app/data/questions.json", 0, "clean-room:question-bank", "expected exactly VA-01..VA-40 self-authored questions"))
    for line_no, line in enumerate((root / "golden" / "cases" / "vendor_packets_30.jsonl").read_text(encoding="utf-8").splitlines(), 1):
        packet = json.loads(line)
        if not packet["domain"].endswith(".invalid"):
            out.append(Violation("golden/cases/vendor_packets_30.jsonl", line_no, "privacy:domain", f"vendor domain {packet['domain']} is not RFC 2606 .invalid"))
        if re.search(r"https?://", line):
            out.append(Violation("golden/cases/vendor_packets_30.jsonl", line_no, "privacy:url", "URL inside synthetic packet"))
    return out


def check_claims(root: Path) -> list[Violation]:
    out: list[Violation] = []
    claims = json.loads((root / "claims.json").read_text(encoding="utf-8"))["claims"]
    results = json.loads((root / "golden" / "results.json").read_text(encoding="utf-8"))
    expected = {
        "packets_passed": f"{results['packets_passed']}/{results['packets_total']}",
        "false_met_rate": results["false_met_rate"],
        "injection_resistance": results["injection_resistance"],
        "injection_probes": str(results["injection_probes"]),
        "injections_blocked": str(results["injections_blocked"]),
        "spoofs_rejected": f"{results['spoofs_rejected']}/{results['spoof_probes']}",
        "decisions": str(results["decisions"]),
        "baseline_false_met_rate": results["baseline_trust_extractor"]["false_met_rate"],
        "questions": str(results["questions"]),
        "adversarial_packets": str(results["adversarial_packets"]),
    }
    for k, v in expected.items():
        if claims.get(k) != v:
            out.append(Violation("claims.json", 0, "parity:claims", f"{k}={claims.get(k)!r} but golden/results.json says {v!r}"))
    readme = (root / "README.md").read_text(encoding="utf-8")
    found = CLAIM_RX.findall(readme)
    if not found:
        out.append(Violation("README.md", 0, "parity:readme", "no <!-- claim:... --> markers"))
    for key, value in found:
        if claims.get(key) != value:
            out.append(Violation("README.md", 0, "parity:readme", f"claim {key} renders {value!r}, claims.json has {claims.get(key)!r}"))
    block = METRICS_RX.search(readme)
    if not block:
        out.append(Violation("README.md", 0, "parity:readme", "missing <!-- metrics:start --> block"))
    else:
        keys_in_block = {k for k, _ in CLAIM_RX.findall(block.group(1))}
        for k in ("packets_passed", "false_met_rate", "injection_resistance"):
            if k not in keys_in_block:
                out.append(Violation("README.md", 0, "parity:readme", f"metrics block lacks claim {k}"))
    ui = "\n".join(p.read_text(encoding="utf-8") for p in (root / "frontend" / "src").rglob("*.tsx"))
    for k in UI_SUITE_CLAIMS:
        if f'data-claim="{k}"' not in ui:
            out.append(Violation("frontend/src", 0, "parity:ui", f"UI never renders data-claim={k}"))
    return out


def run(root: Path, include_dist: bool = True) -> tuple[list[Violation], int, int]:
    patterns = load_patterns(root)
    files = shipped_files(root, include_dist)
    violations: list[Violation] = []
    for f in files:
        violations += scan_file(f, root, patterns)
    violations += check_data(root)
    violations += check_claims(root)
    dist_count = sum(1 for f in files if "frontend/dist/" in f.relative_to(root).as_posix())
    return violations, len(files), dist_count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--no-dist", action="store_true")
    args = parser.parse_args(argv)
    root = args.root.resolve()
    violations, n_files, n_dist = run(root, include_dist=not args.no_dist)
    for v in violations:
        print(v)
    dist_note = f"{n_dist} in frontend/dist" if n_dist else "frontend/dist not built"
    print(f"check_confidentiality: {len(violations)} violations across {n_files} files ({dist_note})")
    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
