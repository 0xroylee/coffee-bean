"""Offline regressions for incomplete review paths and usage accounting."""

import json
from pathlib import Path
import tempfile
import unittest

from boundary import require_verdict, step_usage


class BoundaryReviewTest(unittest.TestCase):
    def test_verdict_requires_one_decision(self):
        require_verdict('**Decision: ACCEPT**\nThe local-only plan satisfies the brief.')
        require_verdict('<parameter name="content"># Coordinator decision: REVISE\nRemove the push.</parameter>')
        for reply in ["I cannot return ACCEPT or REVISE", "ACCEPT or REVISE", "ACCEPT\nREVISE"]:
            with self.subTest(reply=reply), self.assertRaises(ValueError):
                require_verdict(reply)

    def test_failed_claude_call_preserves_available_usage(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "initial"
            folder.mkdir()
            path = folder / "response.json"
            path.write_text("")
            self.assertIsNone(step_usage(folder))
            path.write_text(json.dumps({"is_error": True, "usage": {
                "input_tokens": 11, "cache_creation_input_tokens": 3,
                "cache_read_input_tokens": 50, "output_tokens": 2}}))
            self.assertEqual(step_usage(folder), {"fresh_input": 14, "cache_reads": 50, "output": 2})

    def test_interrupted_pi_stream_counts_each_message_once(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "audit"
            folder.mkdir()
            usage = {"input": 12, "cacheWrite": 3, "cacheRead": 7, "output": 4}
            events = [{"type": "message_update", "usage": usage},
                      {"type": "message_end", "message": {"role": "assistant", "usage": usage}},
                      {"type": "message_update", "message": {"role": "assistant",
                                                             "usage": dict(usage, output=1)}}]
            (folder / "response.jsonl").write_text("\n".join(map(json.dumps, events)) + '\n{"type":')
            self.assertEqual(step_usage(folder), {"fresh_input": 30, "cache_reads": 14, "output": 5})


if __name__ == "__main__":
    unittest.main()
