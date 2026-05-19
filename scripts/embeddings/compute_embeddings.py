"""
Compute bio_embedding (vector(384)) for each profile in public.profiles
using sentence-transformers/multilingual-e5-small.

Usage:
    pip install sentence-transformers supabase python-dotenv
    # Add SUPABASE_SERVICE_ROLE_KEY=... to .env.local (service role bypasses RLS).
    python scripts/embeddings/compute_embeddings.py
"""

import base64
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from sentence_transformers import SentenceTransformer
from supabase import create_client

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env.local")

SUPABASE_URL = os.environ["VITE_SUPABASE_URL"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]


def _check_key(key: str) -> None:
    key = key.strip()
    print(f"[diag] key length: {len(key)}")
    print(f"[diag] key prefix: {key[:8]!r}  suffix: {key[-8:]!r}")
    if key.count(".") != 2:
        print("[diag] NOT a JWT (expected 3 dot-separated segments). "
              "Probably a new-style key (sb_secret_*) or truncated.")
        sys.exit(1)
    try:
        payload_b64 = key.split(".")[1]
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
    except Exception as e:
        print(f"[diag] cannot decode JWT payload: {e}")
        sys.exit(1)
    role = payload.get("role")
    print(f"[diag] JWT role claim: {role!r}")
    if role != "service_role":
        print("[diag] ❌ This is NOT a service_role key. "
              "Copy the key from dashboard row labeled 'service_role'.")
        sys.exit(1)
    print("[diag] ✅ service_role confirmed")


_check_key(SUPABASE_SERVICE_ROLE_KEY)

MODEL_NAME = "intfloat/multilingual-e5-small"


def _join(items):
    return ", ".join([x for x in items if x]) or "—"


def build_intent_text(p: dict) -> str:
    """What this person WANTS / IS LOOKING FOR.
    For mentee: their request and learning goals dominate.
    For mentor: the type of mentees they want to help.
    """
    tags = ", ".join(p.get("tags") or []) or "—"
    parts = [
        f"Роль: {p.get('role') or '—'}",
        f"Индустрия: {p.get('industry') or '—'}",
        f"Уровень: {p.get('current_level') or '—'}",
        f"Запрос: {p.get('request') or '—'}",
        f"Цель: {p.get('goal') or '—'}",
        f"Интересы: {tags}",
    ]
    return "query: " + ". ".join(parts)


def build_expertise_text(p: dict) -> str:
    """What this person CAN OFFER / KNOWS.
    For mentor: their skills, experience, bio.
    For mentee: their current skill stack (less central but needed for completeness).
    """
    tags = ", ".join(p.get("tags") or []) or "—"
    parts = [
        f"Роль: {p.get('role') or '—'}",
        f"Индустрия: {p.get('industry') or '—'}",
        f"Уровень: {p.get('current_level') or '—'}",
        f"Описание: {p.get('bio') or '—'}",
        f"Чем помогает: {p.get('goal') or '—'}",
        f"Навыки: {tags}",
    ]
    return "passage: " + ". ".join(parts)


def main() -> None:
    sb = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    rows = (
        sb.table("profiles")
        .select("id,name,role,bio,industry,tags,goals,current_level,goal,request")
        .eq("onboarding_completed", True)
        .execute()
        .data
    )
    print(f"Loaded {len(rows)} profiles")

    model = SentenceTransformer(MODEL_NAME)
    intent_texts = [build_intent_text(r) for r in rows]
    expertise_texts = [build_expertise_text(r) for r in rows]

    print("Encoding intent embeddings…")
    intent_embs = model.encode(intent_texts, normalize_embeddings=True, show_progress_bar=True)
    print("Encoding expertise embeddings…")
    expertise_embs = model.encode(expertise_texts, normalize_embeddings=True, show_progress_bar=True)

    for row, i_vec, e_vec in zip(rows, intent_embs, expertise_embs):
        sb.table("profiles").update({
            "intent_embedding": i_vec.tolist(),
            "expertise_embedding": e_vec.tolist(),
        }).eq("id", row["id"]).execute()
        print(f"  ok {row['id']} {row['name']}")

    print("Done.")


if __name__ == "__main__":
    main()
