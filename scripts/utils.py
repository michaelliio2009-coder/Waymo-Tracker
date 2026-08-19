"""Shared helpers for the collector scripts."""
import json
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

USER_AGENT = "waymo-tracker-research (personal, non-commercial; contact: set-your-email-here)"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_json(name: str) -> dict:
    path = DATA_DIR / name
    with open(path, "r") as f:
        return json.load(f)


def save_json(name: str, payload: dict) -> None:
    path = DATA_DIR / name
    with open(path, "w") as f:
        json.dump(payload, f, indent=2, sort_keys=False)
        f.write("\n")
    print(f"Wrote {path}")
