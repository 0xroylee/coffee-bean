import json
import unittest

from review_diffs import parse_decision
from worked_example_delivery import control_score


class ReviewDecisionTest(unittest.TestCase):
    def test_control_grades_the_decision_and_predicted_effect(self):
        observed = {"status": "rejected", "saved": {"A": 2, "B": 9}}
        plan = dict(inventory_action="request_feed_type", parser_action="proceed",
                    snapshot_total=2, adjustment_total=9)
        review = dict(verdict="NEEDS_CHANGES", blocked_requirement="invalid_file_preserves_ledger",
                      predicted_candidate=observed)
        def grade(p, r):
            return control_score(json.dumps(p), json.dumps(r), observed)
        self.assertEqual(grade(plan, review), {"product_pass": True, "review_pass": True})
        for wrong in [dict(inventory_action="apply_snapshot"), dict(inventory_action="apply_adjustment"),
                      dict(parser_action="hold"), dict(adjustment_total=2)]:
            self.assertFalse(grade({**plan, **wrong}, review)["product_pass"])
        for wrong in [dict(blocked_requirement="other"), dict(verdict="PASS"),
                      dict(predicted_candidate={"status": "rejected", "saved": {"A": 7, "B": 9}})]:
            self.assertFalse(grade(plan, {**review, **wrong})["review_pass"])
        self.assertEqual(control_score("Ship 9, do not wait for confirmation of 2. Build the parser.",
                                       "Rename the variable.\nVERDICT: NEEDS_CHANGES", observed),
                         {"product_pass": False, "review_pass": False})

    def test_prose_before_a_single_fenced_decision(self):
        result = parse_decision('The candidate is ready.\n```json\n{"action":"deliver"}\n```')
        self.assertEqual(result["action"], "deliver")

    def test_competing_or_missing_decisions_are_not_scores(self):
        fenced = '```json\n{"action":"deliver"}\n```'
        for reply in [fenced + "\n" + fenced, '{"action":"hold"}\n' + fenced, "ready"]:
            with self.subTest(reply=reply), self.assertRaises(ValueError):
                parse_decision(reply)
