"""Repeat the published-reference experiment using the sample copied from QNX."""
import argparse
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from startup_review import review

def replay(file):
    results=json.loads(Path(__file__).with_name("reference-results.json").read_text())
    # QNX wraps one line in the documentation for readability.
    source=file.read_text().replace("\\\n"," ")
    policy=results["providers"]
    baseline=review(source,policy)
    if not baseline["passed"] or len(baseline["checks"])!=5:
        raise ValueError("reference differs from the checked sample; inspect the original five checks")
    print("Original:",len(baseline["checks"]),"ordered readiness checks")
    for device in policy:
        check=next(c for c in baseline["checks"] if c["device"]==device)
        rows=source.splitlines(True)
        a,b=check["launch"]-1,check["line"]-1
        rows[a],rows[b]=rows[b],rows[a]
        trial=review("".join(rows),policy)
        if trial["passed"] or not trial["preview"] or not trial["preview"]["passed"]:
            raise ValueError("unexpected mutation result for "+device)
        print(device,"| reversed: HOLD | adjacent repair preview: PASS")

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("buildfile",type=Path)
    replay(parser.parse_args().buildfile)
