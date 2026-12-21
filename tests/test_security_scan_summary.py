"""Exercise only synthetic reports and verified public storage names."""
import importlib.util
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

spec = importlib.util.spec_from_file_location("summary", Path(__file__).resolve().parents[1] / "scripts/security-scan-summary.py")
summary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(summary)

class ScanSummaryTest(unittest.TestCase):
    def test_exact_reviewed_storage_assignments(self):
        self.assertTrue(summary.PUBLIC_STORAGE_IDENTIFIERS)
        for path, variable, value in summary.PUBLIC_STORAGE_IDENTIFIERS:
            row = {"RuleID": "generic-api-key", "File": path, "Secret": value, "Match": variable + '="' + value + '"'}
            self.assertEqual(summary.classify(row), "public_browser_storage_identifier")
            for change in ({"File": "unreviewed.js"}, {"RuleID": "another-rule"}, {"Secret": value + "x"}, {"Match": 'secret="' + value + '"'}):
                self.assertEqual(summary.classify({**row, **change}), "unreviewed")

    def test_public_catalog_fingerprints(self):
        row = {"RuleID": "generic-api-key", "File": "supabase/schema/v110_research_seed.sql", "Secret": summary.POKE_SOURCE_REVISION, "Match": "PokeAPI:" + summary.POKE_SOURCE_REVISION + "'"}
        self.assertEqual(summary.classify(row), "public_source_revision")
        self.assertEqual(summary.classify({**row, "File": "another.sql"}), "unreviewed")
        self.assertEqual(summary.classify({**row, "Match": "secret=" + summary.POKE_SOURCE_REVISION}), "unreviewed")
        for value in summary.CARD_EFFECT_FINGERPRINTS:
            row = {"RuleID": "generic-api-key", "File": summary.CARD_EFFECT_COMPARISON_FILE, "Secret": value, "Match": "j.effect_key='" + value + "'"}
            self.assertEqual(summary.classify(row), "public_card_effect_digest")
            self.assertEqual(summary.classify({**row, "File": "another.sql"}), "unreviewed")
            self.assertEqual(summary.classify({**row, "Match": "service_key='" + value + "'"}), "unreviewed")
            self.assertEqual(summary.classify({**row, "Secret": "f" * 64, "Match": "j.effect_key='" + "f" * 64 + "'"}), "unreviewed")

    def test_reviewed_edge_function_card_effect_fingerprint(self):
        value = summary.CARD_EFFECT_EDGE_FUNCTION_FINGERPRINT
        row = {
            "RuleID": "generic-api-key",
            "File": summary.CARD_EFFECT_EDGE_FUNCTION_FILE,
            "Secret": value,
            "Match": 'if(verified?.effect_key==="' + value + '")anchors=await db("rpc/intl_editor_jp_anchors",{p_market:"TW",p_id:"14395"});',
        }
        self.assertEqual(summary.classify(row), "public_card_effect_digest")
        self.assertEqual(summary.classify({**row, "Match": ""}), "public_card_effect_digest")
        for change in (
            {"File": "supabase/functions/other/index.ts"},
            {"RuleID": "another-rule"},
            {"Secret": "f" * 64},
            {"Match": 'if(service_key==="' + value + '")'},
        ):
            self.assertEqual(summary.classify({**row, **change}), "unreviewed")

    def test_unknown_still_fails_and_is_not_printed(self):
        unknown = "synthetic_test_unknown_123456789"
        rows = [{"RuleID": "generic-api-key", "File": "private-name.js", "Secret": unknown, "Match": 'key="' + unknown + '"'}]
        with tempfile.TemporaryDirectory() as tmp:
            report = Path(tmp) / "report.json"
            report.write_text(json.dumps(rows), encoding="utf-8")
            out = io.StringIO()
            with redirect_stdout(out):
                self.assertEqual(summary.main(report), 1)
            self.assertNotIn(unknown, out.getvalue())
            self.assertNotIn("private-name.js", out.getvalue())
            self.assertIn("UNREVIEWED_DISTINCT_VALUES=1", out.getvalue())
            self.assertIn("UNREVIEWED_SHAPE web_code_other=1", out.getvalue())
