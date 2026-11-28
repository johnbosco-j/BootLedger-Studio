"""Send an opt-in remote analysis or an analysis to a locally hosted Studio."""
import argparse
import json
import sys
import urllib.request
import urllib.error
from pathlib import Path
p = argparse.ArgumentParser(description=__doc__)
p.add_argument("endpoint", help="Base URL of Studio")
p.add_argument("--output", type=Path)
sub = p.add_subparsers(dest="mode", required=True)
startup = sub.add_parser("startup")
startup.add_argument("buildfile", type=Path)
startup.add_argument("bindings", type=Path)
image = sub.add_parser("image")
image.add_argument("base", type=Path)
image.add_argument("candidate", type=Path)
image.add_argument("--scope", required=True)
image.add_argument("--budget", required=True, type=int)
image.add_argument("--require", action="append", default=[])
args = p.parse_args()
try:
    if args.mode == 'startup':
        inputs = {key:getattr(args,key).read_text() for key in ('buildfile','bindings')}
    else:
        inputs = {key:getattr(args,key).read_text() for key in ('base','candidate')}
        inputs.update(scope=args.scope,budget=str(args.budget),required='\n'.join(args.require))
    req = urllib.request.Request(args.endpoint.rstrip('/')+'/api/v1/inspect',
        data=json.dumps(dict(mode=args.mode,inputs=inputs)).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req, timeout=20) as response:
        result = json.load(response)
    if args.output:
        args.output.write_text(json.dumps(result,indent=2)+'\n')
    rc = result['receipt']
    print(f"{rc['verdict']} | {rc['issues']} issues / {rc['checks']} checks | {rc['fingerprint']}")
    sys.exit(0 if rc['verdict']=='PASS' else 1)
except (OSError, ValueError, KeyError) as exc:
    print(f'Analysis unavailable: {exc}',file=sys.stderr)
    sys.exit(2)
