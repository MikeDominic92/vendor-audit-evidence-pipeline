"""Deterministic identifiers shared with frontend/src/engine/ids.ts.

OSCAL constrains UUIDs to RFC 4122 version 4 or 5, so assessment results use
real UUIDv5 (SHA-1, fixed namespace). Tines GUIDs and placeholder URL paths are
the first 32 hex chars of SHA-1 over a seeded name, so the browser exporter and
this module emit identical files.
"""

from __future__ import annotations

import hashlib
import re
import uuid

NAMESPACE = uuid.uuid5(uuid.NAMESPACE_URL, "https://github.com/MikeDominic92/vendor-audit-evidence-pipeline")
SEED = 20261207


def uuid5(name: str) -> str:
    return str(uuid.uuid5(NAMESPACE, name))


def hex32(name: str) -> str:
    return hashlib.sha1(f"vendoraudit:{SEED}:{name}".encode("utf-8")).hexdigest()[:32]


LABEL_RX = re.compile(r"^([A-Z]{2})-(\d+)(?:\((\d+)\))?$")


def label_to_oscal_id(label: str) -> str:
    """'IA-2(1)' -> 'ia-2.1'. OSCAL catalog ids are lowercase with dotted enhancements."""
    m = LABEL_RX.match(label)
    if not m:
        raise ValueError(f"not a SP 800-53 label: {label!r}")
    fam, num, enh = m.group(1).lower(), int(m.group(2)), m.group(3)
    return f"{fam}-{num}" + (f".{int(enh)}" if enh else "")
