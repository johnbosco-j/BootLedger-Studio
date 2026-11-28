import json
from pathlib import Path
import re
import unittest


class WalkthroughTests(unittest.TestCase):
    def test_all_repair_combinations(self):
        html=(Path(__file__).resolve().parents[1]/"START-HERE.html").read_text()
        states=json.loads(re.search(r'<script type="application/json" id="results">(.*?)</script>',html,re.S)[1])
        self.assertEqual(len(states),8)
        for mask,state in enumerate(states):
            self.assertEqual(state["passed"],mask==7)
            self.assertEqual(state["bytes"]<=state["budget"],bool(mask & 1))
            self.assertEqual(state["profile"]["state"]=="file",bool(mask & 2))
            self.assertEqual(state["startup"]["state"]=="ordered",bool(mask & 4))
