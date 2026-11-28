import json
from pathlib import Path
import unittest
import bootledger as b

root = Path(__file__).resolve().parents[1] / "examples"
def inventory(stage):
    return b.parse((root / (stage+".listing")).read_bytes())


class GateTests(unittest.TestCase):
    def setUp(self):
        self.policy = json.loads((root/"policy.json").read_text())
        self.base = inventory("baseline")

    def test_candidate(self):
        r=b.analyze(self.base,inventory("candidate"),self.policy)
        self.assertEqual((r["passed"],r["before"],r["after"],r["projected"]),(False,18432,83968,18432))
        self.assertEqual(r["moves"],[dict(path="/opt/controller/diagnostics.pack",bytes=65536)])

    def test_repaired(self):
        r=b.analyze(self.base,inventory("repaired"),self.policy)
        self.assertTrue(r["passed"])
        self.assertEqual(r["checks"][0]["after"]["path"],"/opt/controller/profiles/v2.cfg")

    def test_truncated(self):
        with self.assertRaises(ValueError):
            b.parse(b"Offset Size Name\n0 60 Image-header mountpoint=/")

    def test_mount_and_directory_alias(self):
        data=b"Offset Size Name\n0 60 Image-header mountpoint=/ifs\n60 150 Image-directory\n100 10 a/file\n---- 1 b -> a\nChecksums: image=0x1\n"
        e=b.parse(data)
        self.assertEqual(b.endpoint(e,"/ifs/b/file")["path"],"/ifs/a/file")
        self.assertEqual(e["/ifs/a/file"].size,16)

    def test_cycle(self):
        self.base["/l"]=b.Entry("link",target="/l")
        self.assertIn("loop",b.endpoint(self.base,"/l")["state"])

    def test_protects_alias_destination(self):
        self.policy.update(max_payload_bytes=0,deferrable_files=["/opt/controller/profiles/v1.cfg"])
        self.assertFalse(b.analyze(self.base,self.base,self.policy)["moves"])

    def test_scope_boundary(self):
        self.base["/opt/controller2/file"]=b.Entry("file",2**20)
        self.assertEqual(b.analyze(self.base,self.base,self.policy)["after"],18432)

    def test_exact_budget(self):
        self.policy["max_payload_bytes"]=18432
        self.assertTrue(b.analyze(self.base,self.base,self.policy)["passed"])

    def test_misspelled_scope_cannot_pass_empty(self):
        self.policy.update(scope="/opt/controler",required_files=[])
        with self.assertRaisesRegex(ValueError,"budget scope"):
            b.analyze(self.base,self.base,self.policy)

    def test_regular_file_is_not_a_scope(self):
        self.policy["scope"]="/opt/controller/calibration.tbl"
        with self.assertRaisesRegex(ValueError,"directory"):
            b.analyze(self.base,self.base,self.policy)
