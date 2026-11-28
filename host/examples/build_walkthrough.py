"""Evaluate all eight release choices with the production analyzers."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import bootledger
from startup_review import review

def build():
    examples=ROOT/"examples"
    baseline=bootledger.parse((examples/"baseline.listing").read_bytes())
    candidate=bootledger.parse((examples/"candidate.listing").read_bytes())
    policy=json.loads((examples/"policy.json").read_text())
    start=(examples/"startup/out-of-order.build").read_text()
    bindings=json.loads((examples/"startup/providers.json").read_text())
    lines=start.splitlines(True)
    fault=next(c for c in review(start,bindings)["checks"] if c["state"]=="wait precedes provider")
    a,b=fault["launch"]-1,fault["line"]-1
    lines[a],lines[b]=lines[b],lines[a]
    scenarios=[]
    for choice in range(8):
        image=dict(candidate)
        if choice & 1:
            del image["/opt/controller/diagnostics.pack"]
        if choice & 2:
            image["/opt/controller/active.cfg"]=bootledger.Entry("link",target="profiles/v2.cfg")
        inventory=bootledger.analyze(baseline,image,policy)
        boot=review("".join(lines) if choice & 4 else start,bindings)
        profile=next(c for c in inventory["checks"] if c["required"].endswith("active.cfg"))
        serial=next(c for c in boot["checks"] if c["command"]=="waitfor" and c["device"]=="/dev/ser1")
        scenarios.append(dict(bytes=inventory["after"],budget=inventory["budget"],profile=profile["after"],
                              startup=serial,passed=inventory["passed"] and boot["passed"]))
    template=(ROOT/"walkthrough.template.html").read_text()
    (ROOT/"START-HERE.html").write_text(template.replace("<!--RESULTS-->",json.dumps(scenarios).replace("<",r"\u003c")))

if __name__=="__main__":
    build()
