import unittest
from startup_review import review

def run(lines, policy=None):
    text = "[+script] boot = {\n" + "\n".join(lines) + "\n}\n"
    return review(text,policy or {"/dev/ser1":"driver"})

class StartupTests(unittest.TestCase):
    def test_default_timeout_and_attributes(self):
        r=run(["[+session] A=1 /proc/boot/driver &","reopen /dev/ser1"])
        self.assertTrue(r["passed"])
        self.assertEqual(r["checks"][0]["timeout"],"5.0")

    def test_adjacent_preview_rechecked(self):
        r=run(["waitfor /dev/ser1 1.5","driver &"])
        self.assertFalse(r["passed"])
        self.assertTrue(r["preview"]["passed"])

    def test_no_move_across_side_effect(self):
        r=run(["waitfor /dev/ser1","display_msg waiting","driver"])
        self.assertIsNone(r["preview"])

    def test_shell_text_does_not_launch_provider(self):
        r=run(['ksh -c "driver &"',"waitfor /dev/ser1"])
        self.assertEqual(r["checks"][0]["state"],"provider missing")

    def test_missing_readiness(self):
        self.assertEqual(run(["driver"])["checks"][0]["state"],"readiness check missing")

    def test_every_reported_wait_is_checked(self):
        r=run(["waitfor /dev/ser1","driver","waitfor /dev/ser1"])
        self.assertEqual([c["state"] for c in r["checks"]],["wait precedes provider","ordered"])

    def test_no_preview_for_reopen(self):
        self.assertIsNone(run(["reopen /dev/ser1","driver"])["preview"])

    def test_partial_repair_still_holds(self):
        r=run(["waitfor /dev/ser1","driver"],{"/dev/ser1":"driver","/dev/disk":"diskdriver"})
        self.assertFalse(r["preview"]["passed"])

    def test_reject_unsupported_wait(self):
        with self.assertRaises(ValueError):
            run(["driver","waitfor $DEVICE"])

    def test_skip_non_script(self):
        r=review("x = {\ndriver\n}\n[+script] y = {\nwaitfor /dev/ser1\n}\n",{"/dev/ser1":"driver"})
        self.assertFalse(r["passed"])

    def test_includes_require_expansion(self):
        for directive in ["[+include] drivers.inc", "[optional +include] drivers.inc"]:
            with self.assertRaisesRegex(ValueError,"expanded buildfile"):
                review(directive+"\n[+script] y = {\ndriver\nwaitfor /dev/ser1\n}\n",{"/dev/ser1":"driver"})
