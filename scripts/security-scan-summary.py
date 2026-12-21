"""Classify Git history scanner matches without emitting credential values.

Run only on ephemeral CI scratch files. Never print Match, Secret, Message, or
the raw report. Do not treat unknown findings as false positives.
"""
import base64
import collections
import json
import re
import sys

PUBLIC_SRI = {
    "52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV",
    "ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H",
}

# Exact public browser-storage names, verified at their declaration and
# localStorage/sessionStorage call sites. These are not stored credentials.
# Scope to rule, file, variable, and complete literal; never exclude a prefix.
PUBLIC_STORAGE_IDENTIFIERS = {
    ("app.js", "PKCE_KEY", "jp-analysis-pkce-v1"),
}

# Public PokeAPI source revision, verified in the upstream PokeAPI/pokeapi commit.
POKE_SOURCE_REVISION = "de6760be38b60a3024f1d9054330ff265f0dc619"
# Exact SHA-256 fingerprints of public card gameplay data, not credentials.
# The catalog function computes these from canonical gameplay via SHA-256.
CARD_EFFECT_FINGERPRINTS = {
    "425830e41cbc8c5b1b050624c2bde88249c5b1a1db018c732934ce31410b0ea3",
    "eca26a5566484f02fdb80d19eec761e67930752464dec3395cc920848e11a2d3",
}
CARD_EFFECT_COMPARISON_FILE = "supabase/migrations/20261204024807_verified_crushing_hammer_wording_v220.sql"
# Exact SHA-256 gameplay fingerprint used by the reviewed Taiwan-to-Japan
# print bridge in the international research function.
CARD_EFFECT_EDGE_FUNCTION_FILE = "supabase/functions/international-research/index.ts"
CARD_EFFECT_EDGE_FUNCTION_FINGERPRINT = "c37bde7f85670940c70f7e4d2dca7b0c7368a8e0d46a9f48b2dfdb68adac65b6"

def classify(item):
    secret = str(item.get("Secret", "")).strip().strip("'\"")
    match = str(item.get("Match", ""))
    if re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{20,}", secret):
        return "public_supabase_publishable"
    if re.fullmatch(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", secret):
        try:
            payload = secret.split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
            if claims.get("iss") == "supabase" and claims.get("role") == "anon":
                return "public_supabase_anon"
        except (ValueError, TypeError, AttributeError):
            pass
    if secret.removeprefix("sha384-") in PUBLIC_SRI and re.search(r"(?:integrity|SRI|sha384-)", match, re.I):
        return "public_sri_digest"
    if item.get("RuleID") == "generic-api-key":
        for file_name, variable, value in PUBLIC_STORAGE_IDENTIFIERS:
            if item.get("File") == file_name and secret == value:
                # Only a complete assignment to the reviewed storage variable.
                pattern = re.escape(variable) + r"\s*=\s*(['\"])" + re.escape(value) + r"\1[;\s]?"
                if re.fullmatch(pattern, match.strip()):
                    return "public_browser_storage_identifier"
    if item.get("RuleID") == "generic-api-key":
        if (item.get("File") == "supabase/schema/v110_research_seed.sql"
                and secret == POKE_SOURCE_REVISION
                and re.fullmatch(r"PokeAPI\s*:\s*" + re.escape(secret) + r"['\"]?", match.strip())):
            return "public_source_revision"
        if (item.get("File") == CARD_EFFECT_COMPARISON_FILE
                and secret in CARD_EFFECT_FINGERPRINTS
                and re.fullmatch(r"(?:j|k)\.effect_key\s*=\s*'" + re.escape(secret) + r"'", match.strip())):
            return "public_card_effect_digest"
        if (item.get("File") == CARD_EFFECT_EDGE_FUNCTION_FILE
                and secret == CARD_EFFECT_EDGE_FUNCTION_FINGERPRINT
                and re.search(r"""verified\?\.effect_key\s*===\s*["']""" + re.escape(secret) + r"""["']""", match)):
            return "public_card_effect_digest"
    return "unreviewed"

def diagnostic_shape(item):
    """Fixed aggregate categories only; never output a path, match or value."""
    secret = str(item.get("Secret", "")).strip()
    if re.fullmatch(r"[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}", secret):
        shape = "deck_code_shape"
    elif re.fullmatch(r"[a-fA-F0-9]{40}", secret):
        shape = "hex40"
    elif re.fullmatch(r"[a-fA-F0-9]{64}", secret):
        shape = "hex64"
    elif secret.startswith("eyJ"):
        shape = "jwt_like"
    elif secret.startswith("sb_"):
        shape = "supabase_like"
    else:
        shape = "other"
    path = str(item.get("File", ""))
    if path.startswith("baseball"):
        scope = "baseball"
    elif path.startswith("supabase/") or path.endswith(".sql"):
        scope = "database"
    elif path.startswith(".github/"):
        scope = "workflow"
    elif path.endswith((".js", ".html", ".ts")):
        scope = "web_code"
    else:
        scope = "other"
    return scope + "_" + shape

def main(path):
    with open(path, encoding="utf-8") as f:
        rows = json.load(f)
    if not isinstance(rows, list):
        raise ValueError("unexpected scanner report")
    category = collections.Counter()
    unresolved = collections.Counter()
    distinct = set()
    diagnostic = collections.defaultdict(set)
    # Report only counts by controlled categories or scanner rule names.
    for item in rows:
        label = classify(item)
        category[label] += 1
        if label == "unreviewed":
            rule = str(item.get("RuleID", "other"))
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", rule):
                rule = "other"
            unresolved[rule] += 1
            secret = str(item.get("Secret", ""))
            if secret:
                distinct.add(secret)
                diagnostic[diagnostic_shape(item)].add(secret)
    print("Security scan summary (counts only):")
    print("TOTAL_MATCHES=" + str(len(rows)))
    for label, n in sorted(category.items()):
        print(label + "=" + str(n))
    print("UNREVIEWED_DISTINCT_VALUES=" + str(len(distinct)))
    for rule, n in sorted(unresolved.items()):
        print("UNREVIEWED_RULE " + rule + "=" + str(n))
    for label, values in sorted(diagnostic.items()):
        print("UNREVIEWED_SHAPE " + label + "=" + str(len(values)))
    return 1 if unresolved else 0

if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1]))
    except Exception:
        # No traceback: malformed report contents may contain private values.
        print("Security report processing failed; no raw report data printed.")
        sys.exit(2)
