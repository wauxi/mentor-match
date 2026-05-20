"""
Compare rule-based vs AI ranking using LLM-as-a-judge.

Setup:
    pip install -r scripts/embeddings/requirements.txt
    # In .env.local:
    #   SUPABASE_SERVICE_ROLE_KEY=eyJ...
    #   GITHUB_TOKEN=ghp_...    (Personal Access Token with models:read)

Usage:
    python scripts/embeddings/evaluate.py

Output:
    - scripts/embeddings/judge_cache.json  (judged pairs, reused on re-runs)
    - scripts/embeddings/metrics.csv       (per-menti scores + summary)
    - prints summary table
"""

import json
import math
import os
import re
import time
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from openai import OpenAI
from supabase import create_client

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env.local", encoding="utf-8", override=True)


def _clean(name: str) -> str:
    raw = os.environ[name]
    val = raw.strip().strip('"').strip("'")
    try:
        val.encode("ascii")
    except UnicodeEncodeError:
        bad = [(i, c) for i, c in enumerate(val) if ord(c) > 127]
        preview = ", ".join(f"pos {i}: {c!r}" for i, c in bad[:5])
        raise SystemExit(
            f"[fatal] {name} contains non-ASCII characters ({preview}). "
            f"Open .env.local, ensure no trailing comments/spaces on the line "
            f"and re-save the file as UTF-8."
        )
    return val


SUPABASE_URL = _clean("VITE_SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = _clean("SUPABASE_SERVICE_ROLE_KEY")
GITHUB_TOKEN = _clean("GITHUB_TOKEN")

JUDGE_MODEL = "openai/gpt-4o-mini"
GITHUB_MODELS_ENDPOINT = "https://models.github.ai/inference"
TOP_K = 10           # candidates considered per algorithm
EVAL_K = 5           # precision@K / NDCG@K

CACHE_PATH = Path(__file__).parent / "judge_cache.json"
METRICS_PATH = Path(__file__).parent / "metrics.csv"


# ──────────────────────── Rule-based scoring (port of src/utils/matching.js) ────────────────────────

WEIGHTS = {"category": 30, "tags": 25, "goal": 20, "level": 15, "format": 10}
LEVEL_MAP = {
    "junior": 1, "beginner": 1, "trainee": 1,
    "middle": 2, "intermediate": 2,
    "senior": 3, "lead": 4, "principal": 5,
}


def norm(s):
    return (s or "").strip().lower()


def to_list(v):
    if isinstance(v, list):
        return v
    if not v:
        return []
    return [x.strip() for x in str(v).split(",") if x.strip()]


def jaccard(a, b):
    if not a and not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def _normalize_format(v):
    v = norm(v)
    if not v:
        return None
    if v == "regular": return "online"
    if v == "case_review": return "offline"
    if v == "one_time": return "any"
    if v in {"online", "offline", "hybrid", "any"}:
        return v
    return None


def format_compat(a, b):
    x = _normalize_format(a)
    y = _normalize_format(b)
    if not x or not y:
        return 0.5
    if x == "any" or y == "any":
        return 1.0
    if x == "hybrid" or y == "hybrid":
        return 1.0
    return 1.0 if x == y else 0.0


def goal_text(p):
    return norm(p.get("request")) or norm(p.get("goal")) or norm(" ".join(to_list(p.get("goals"))))


def goal_keywords(text):
    words = re.split(r"\s+", text)
    out = []
    for w in words:
        w = re.sub(r"[^a-zа-я0-9+#]", "", w, flags=re.IGNORECASE)
        if len(w) >= 3:
            out.append(w)
    return out


def rule_score(me, cand):
    same_cat = bool(norm(me.get("industry"))) and norm(me.get("industry")) == norm(cand.get("industry"))
    category_score = 1.0 if same_cat else 0.0

    my_tags = {norm(t) for t in to_list(me.get("tags")) if norm(t)}
    c_tags = {norm(t) for t in to_list(cand.get("tags")) if norm(t)}
    tag_score = jaccard(my_tags, c_tags)

    kws = goal_keywords(goal_text(me))
    blob = norm(f"{cand.get('bio', '')} {cand.get('request', '')} {cand.get('goal', '')} {' '.join(to_list(cand.get('tags')))}")
    matched = sum(1 for k in kws if k in blob)
    goal_score = min(1.0, matched / min(len(kws), 3)) if kws else 1.0

    my_lvl = LEVEL_MAP.get(norm(me.get("current_level")), 2)
    c_lvl = LEVEL_MAP.get(norm(cand.get("current_level")), 2)
    delta = c_lvl - my_lvl
    if delta in (1, 2): level_score = 1.0
    elif delta == 0: level_score = 0.6
    elif delta == 3: level_score = 0.5
    elif delta >= 4: level_score = 0.25
    else: level_score = 0.0

    fmt_score = format_compat(me.get("format"), cand.get("format"))

    raw = (category_score * WEIGHTS["category"]
           + tag_score * WEIGHTS["tags"]
           + goal_score * WEIGHTS["goal"]
           + level_score * WEIGHTS["level"]
           + fmt_score * WEIGHTS["format"])
    return round(min(100.0, raw)), same_cat


def rule_rank(me, candidates):
    scored = []
    for c in candidates:
        s, same_cat = rule_score(me, c)
        scored.append((s, same_cat, c))
    # category-relevant first, then by score
    scored.sort(key=lambda x: (not x[1], -x[0]))
    return [c for _, _, c in scored]


# ──────────────────────── AI scoring ────────────────────────


def cosine(a, b):
    a, b = np.asarray(a, dtype=np.float32), np.asarray(b, dtype=np.float32)
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


def parse_vector(v):
    """Supabase returns pgvector as a string like '[0.1,0.2,...]'."""
    if isinstance(v, list):
        return v
    if isinstance(v, str):
        return json.loads(v)
    return v


def ai_rank(me, candidates):
    """Asymmetric matching:
    - mentee searching mentors: me.intent ↔ cand.expertise
    - mentor searching mentees: me.expertise ↔ cand.intent
    """
    if me["role"] == "mentee":
        my_field, cand_field = "intent_embedding", "expertise_embedding"
    else:
        my_field, cand_field = "expertise_embedding", "intent_embedding"

    me_emb_raw = me.get(my_field)
    if me_emb_raw is None:
        return []
    me_emb = parse_vector(me_emb_raw)

    scored = []
    for c in candidates:
        c_raw = c.get(cand_field)
        if c_raw is None:
            continue
        sim = cosine(me_emb, parse_vector(c_raw))
        scored.append((sim, c))
    scored.sort(key=lambda x: -x[0])
    return [c for _, c in scored]


# ──────────────────────── LLM-as-a-judge ────────────────────────


JUDGE_PROMPT = """Ты эксперт по подбору менторов в IT/продуктовой среде.
Оцени, релевантен ли ментор запросу ученика.

УЧЕНИК:
Имя: {me_name}
Индустрия: {me_industry}
Уровень: {me_level}
Цель: {me_goal}
Запрос: {me_request}
Навыки/интересы: {me_tags}

МЕНТОР:
Имя: {c_name}
Индустрия: {c_industry}
Уровень: {c_level}
Чем помогает: {c_goal}
Описание: {c_request}
Навыки: {c_tags}

Релевантен ли этот ментор для запроса ученика? Учитывай семантику запроса, не только пересечение слов.
Ответ строго в формате JSON: {{"relevant": 0 или 1, "reason": "одна короткая фраза"}}"""


def load_cache():
    if CACHE_PATH.exists():
        return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    return {}


def save_cache(cache):
    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def judge(client, me, cand, cache):
    key = f"{me['id']}__{cand['id']}"
    if key in cache:
        return cache[key]

    prompt = JUDGE_PROMPT.format(
        me_name=me.get("name") or "",
        me_industry=me.get("industry") or "—",
        me_level=me.get("current_level") or "—",
        me_goal=me.get("goal") or "—",
        me_request=me.get("request") or "—",
        me_tags=", ".join(to_list(me.get("tags"))) or "—",
        c_name=cand.get("name") or "",
        c_industry=cand.get("industry") or "—",
        c_level=cand.get("current_level") or "—",
        c_goal=cand.get("goal") or "—",
        c_request=cand.get("request") or "—",
        c_tags=", ".join(to_list(cand.get("tags"))) or "—",
    )

    max_attempts = 6
    for attempt in range(max_attempts):
        try:
            resp = client.chat.completions.create(
                model=JUDGE_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.0,
                response_format={"type": "json_object"},
            )
            content = resp.choices[0].message.content
            data = json.loads(content)
            relevant = int(data.get("relevant", 0))
            reason = str(data.get("reason", ""))[:200]
            result = {"relevant": relevant, "reason": reason}
            cache[key] = result
            save_cache(cache)
            return result
        except Exception as e:
            msg = str(e)
            is_429 = "Too many" in msg or "429" in msg or "rate" in msg.lower()
            backoff = 30 if is_429 else 4
            backoff *= (attempt + 1)
            print(f"  ! judge attempt {attempt+1}/{max_attempts} failed for {key}: {e[:120] if isinstance(e, str) else msg[:120]}  → sleep {backoff}s")
            time.sleep(backoff)
    # give up — DO NOT cache failure (we want to retry next run)
    return {"relevant": 0, "reason": "judge_failed"}


# ──────────────────────── Metrics ────────────────────────


def precision_at_k(ranking, labels, k):
    top = ranking[:k]
    if not top:
        return 0.0
    return sum(1 for c in top if labels.get(c["id"], 0) == 1) / len(top)


def hit_at_1(ranking, labels):
    if not ranking:
        return 0
    return 1 if labels.get(ranking[0]["id"], 0) == 1 else 0


def ndcg_at_k(ranking, labels, k):
    dcg = 0.0
    for i, c in enumerate(ranking[:k]):
        rel = labels.get(c["id"], 0)
        if rel > 0:
            dcg += rel / math.log2(i + 2)
    ideal = sum(sorted(labels.values(), reverse=True)[:k])
    ideal_dcg = sum(r / math.log2(i + 2) for i, r in enumerate(sorted(labels.values(), reverse=True)[:k]) if r > 0)
    return dcg / ideal_dcg if ideal_dcg > 0 else 0.0


# ──────────────────────── Main ────────────────────────


def main():
    sb = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    client = OpenAI(
        base_url=GITHUB_MODELS_ENDPOINT,
        api_key=GITHUB_TOKEN,
    )

    rows = (
        sb.table("profiles")
        .select("id,name,role,bio,industry,tags,goals,current_level,goal,request,format,commitment,intent_embedding,expertise_embedding")
        .eq("onboarding_completed", True)
        .execute()
        .data
    )
    mentees = [p for p in rows if p["role"] == "mentee"]
    mentors = [p for p in rows if p["role"] == "mentor"]
    print(f"Loaded {len(mentees)} mentees, {len(mentors)} mentors")

    # ── Sanity check: one ping before we burn through rate limits ──
    try:
        client.chat.completions.create(
            model=JUDGE_MODEL,
            messages=[{"role": "user", "content": "ping"}],
            max_tokens=5,
        )
        print("[diag] ✅ GitHub Models token works")
    except Exception as e:
        msg = str(e)
        if "401" in msg or "Unauthorized" in msg or "Bad credentials" in msg:
            raise SystemExit(
                "\n[fatal] GitHub Models rejected the token (401 Unauthorized).\n"
                "  Most likely cause: classic PATs do NOT work for GitHub Models.\n"
                "  Create a fine-grained PAT at https://github.com/settings/personal-access-tokens/new\n"
                "  with permission: Account → Models → Read-only.\n"
                "  Token must start with 'github_pat_...' (not 'ghp_...').\n"
                "  Then replace GITHUB_TOKEN in .env.local and re-run."
            )
        raise

    cache = load_cache()

    results = []
    for menti in mentees:
        if not menti.get("intent_embedding"):
            print(f"skip {menti['name']} — no intent embedding")
            continue

        rule_top = rule_rank(menti, mentors)[:TOP_K]
        ai_top = ai_rank(menti, mentors)[:TOP_K]

        union_ids = {c["id"] for c in rule_top} | {c["id"] for c in ai_top}
        union = [m for m in mentors if m["id"] in union_ids]

        print(f"\n— {menti['name']} ({menti.get('industry')}, {menti.get('current_level')})")
        print(f"   judging {len(union)} candidates …")
        labels = {}
        for cand in union:
            verdict = judge(client, menti, cand, cache)
            labels[cand["id"]] = verdict["relevant"]
            mark = "✓" if verdict["relevant"] else "·"
            print(f"     {mark} {cand['name']:30s} — {verdict['reason']}")

        rule_p = precision_at_k(rule_top, labels, EVAL_K)
        ai_p = precision_at_k(ai_top, labels, EVAL_K)
        rule_n = ndcg_at_k(rule_top, labels, EVAL_K)
        ai_n = ndcg_at_k(ai_top, labels, EVAL_K)
        rule_h = hit_at_1(rule_top, labels)
        ai_h = hit_at_1(ai_top, labels)

        results.append({
            "menti": menti["name"],
            "rule_p5": rule_p, "ai_p5": ai_p,
            "rule_ndcg5": rule_n, "ai_ndcg5": ai_n,
            "rule_hit1": rule_h, "ai_hit1": ai_h,
        })

    # ── Summary ──
    def avg(key):
        return sum(r[key] for r in results) / len(results) if results else 0.0

    print("\n" + "=" * 64)
    print(f"{'Metric':<14}{'Rule':>12}{'AI':>12}{'Δ':>12}")
    print("-" * 64)
    for label, k_rule, k_ai in [
        ("Precision@5",  "rule_p5",    "ai_p5"),
        ("NDCG@5",       "rule_ndcg5", "ai_ndcg5"),
        ("Hit@1",        "rule_hit1",  "ai_hit1"),
    ]:
        r, a = avg(k_rule), avg(k_ai)
        delta = (a - r)
        print(f"{label:<14}{r:>12.3f}{a:>12.3f}{delta:>+12.3f}")
    print("=" * 64)

    # ── CSV ──
    if results:
        headers = list(results[0].keys())
        lines = [",".join(headers)]
        for r in results:
            lines.append(",".join(str(r[h]) for h in headers))
        METRICS_PATH.write_text("\n".join(lines), encoding="utf-8")
        print(f"\nSaved {METRICS_PATH.name}")
        print(f"Saved {CACHE_PATH.name}")


if __name__ == "__main__":
    main()
