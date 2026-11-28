#!/bin/sh
# Run from anywhere in a licensed QNX SDP 8.0 environment.
set -eu
cd "$(dirname "$0")/.."
for tool in mkifs dumpifs; do
    if ! command -v "$tool" >/dev/null; then
        echo "Missing $tool. Load the licensed QNX SDP 8.0 environment before running this check." >&2
        exit 2
    fi
done
work=$(mktemp -d)
echo "Retaining SDK outputs in $work"
{
    uname -srm
    command -v mkifs
    command -v dumpifs
} > "$work/host.txt"
cp -R examples/payload "$work/"
cp examples/*.build "$work/"
for stage in baseline candidate repaired; do
    (cd "$work" && mkifs "$stage.build" "$stage.ifs" && dumpifs "$stage.ifs" > "$stage.listing")
done
for stage in candidate repaired; do
    code=0
    python3 bootledger.py "$work/baseline.ifs" "$work/$stage.ifs" --images \
      --policy examples/policy.json --label "SDP image / $stage" \
      --html "$work/$stage.html" --json "$work/$stage.json" || code=$?
    expected=0
    if [ "$stage" = candidate ]; then expected=1; fi
    if [ "$code" -ne "$expected" ]; then echo "Unexpected exit $code for $stage" >&2; exit 1; fi
done
python3 - "$work" <<'PY'
import hashlib, json, sys
from pathlib import Path
root=Path(sys.argv[1])
for stage, expected in [("candidate",83968),("repaired",18432)]:
    result=json.loads((root/(stage+".json")).read_text())
    states=[c["after"]["state"] for c in result["checks"]]
    if result["after"]!=expected or states!=(["missing","file"] if stage=="candidate" else ["file","file"]):
        sys.exit("Unexpected SDK inventory or path resolution in "+stage)
evidence = {}
for artifact in sorted(root.iterdir()):
    if artifact.is_file():
        digest = hashlib.sha256()
        with artifact.open("rb") as stream:
            for block in iter(lambda: stream.read(1048576), b""):
                digest.update(block)
        evidence[artifact.name] = {"bytes": artifact.stat().st_size, "sha256": digest.hexdigest()}
(root/"manifest.json").write_text(json.dumps(evidence, indent=2)+"\n")
print("Both actual SDK image comparisons matched the release contract.")
PY
