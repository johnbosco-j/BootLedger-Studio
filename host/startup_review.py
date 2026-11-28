"""Check direct launch and readiness statements in one inline QNX mkifs script."""
import argparse
import difflib
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shlex
import sys

BLOCK = re.compile(r"^(.+?)=\s*\{\s*$")
ATTR = re.compile(r"^\[[^\]]*\]\s*")
ASSIGN = re.compile(r"^[A-Za-z_]\w*=")
SECONDS = re.compile(r"\d+(?:\.\d)?$")


def commands(source):
    result = []
    section = None
    found = False
    for line, raw in enumerate(source.splitlines(), 1):
        value = raw.strip()
        if not value or value.startswith("#"):
            continue
        if section is None:
            if any("+include" in group.split() for group in re.findall(r"\[([^\]]*)\]", value.split("#", 1)[0])):
                raise ValueError(f"line {line}: supply an expanded buildfile")
            match = BLOCK.match(value.split("#", 1)[0].strip())
            if match:
                attrs = re.findall(r"\[([^\]]*)\]", match[1])
                is_script = any("+script" in a.split() for a in attrs)
                section = "script" if is_script else "other"
                if is_script and found:
                    raise ValueError("multiple startup blocks: review one expanded script at a time")
                found |= is_script
            continue
        if value.split("#", 1)[0].strip() == "}":
            section = None
            continue
        if section != "script":
            continue
        while ATTR.match(value):
            value = ATTR.sub("", value, count=1)
        args = shlex.split(value, comments=True)
        while args and ASSIGN.match(args[0]):
            args.pop(0)
        if args:
            result.append((line, args))
    if section or not found:
        raise ValueError("expected one complete inline [+script] block")
    return result


def validate(bindings):
    if not isinstance(bindings, dict) or not bindings:
        raise ValueError("supply a JSON object mapping required device paths to driver command names")
    for device, driver in bindings.items():
        if not isinstance(device,str) or not device.startswith("/dev/") or str(PurePosixPath(device))!=device or ".." in device.split("/"):
            raise ValueError("expected canonical /dev/ path")
        if not isinstance(driver,str) or not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.+-]*", driver) or driver in ("waitfor","reopen","display_msg","procmgr_symlink"):
            raise ValueError(f"invalid direct executable name for {device}")


def inspect(source, bindings):
    validate(bindings)
    statements = commands(source)
    waits = {k: [] for k in bindings}
    launches = {}
    for line, args in statements:
        command = args[0]
        if command not in ("waitfor", "reopen"):
            launches.setdefault(PurePosixPath(command).name, line)
            continue
        if command == "reopen" and len(args)==1:
            continue
        if len(args) not in (2,3) or not args[1].startswith("/") or "$" in args[1]:
            raise ValueError(f"line {line}: expected a direct literal device or file path")
        timeout = args[2] if len(args)==3 else "5.0"
        if not SECONDS.fullmatch(timeout):
            raise ValueError(f"line {line}: invalid literal wait timeout")
        if args[1] in waits:
            waits[args[1]].append((line,command,timeout))
    checks = []
    for device, provider in bindings.items():
        launch = launches.get(provider)
        for line,command,timeout in waits[device] or [(None,None,None)]:
            if launch is None:
                state = "provider missing"
            elif line is None:
                state = "readiness check missing"
            elif line < launch:
                state = "wait precedes provider"
            else:
                state = "ordered"
            checks.append(dict(device=device,provider=provider,launch=launch,line=line,
                               command=command,timeout=timeout,state=state))
    return checks


def review(source, bindings):
    checks = inspect(source, bindings)
    preview = None
    # Moving a wait across unrelated startup work would require a human decision.
    # Simulate only a directly adjacent launch, preserving all other source lines.
    changes = {(c["line"],c["launch"]) for c in checks if c["state"]=="wait precedes provider"
               and c["command"]=="waitfor" and c["launch"]==c["line"]+1}
    if changes:
        lines = source.splitlines(keepends=True)
        for a,b in sorted(changes):
            lines[a-1],lines[b-1] = lines[b-1],lines[a-1]
        amended = "".join(lines)
        after = inspect(amended, bindings)
        preview = dict(passed=all(x["state"]=="ordered" for x in after), checks=after,
                       diff="".join(difflib.unified_diff(source.splitlines(True),lines,"candidate","preview",n=0)))
    return dict(passed=all(x["state"]=="ordered" for x in checks),checks=checks,preview=preview)


def main(argv):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("buildfile",type=Path)
    p.add_argument("--providers",type=Path,required=True)
    p.add_argument("--html",type=Path)
    p.add_argument("--json",type=Path)
    args=p.parse_args(argv)
    try:
        reserved={args.buildfile.resolve(),args.providers.resolve()}
        for out in (args.html,args.json):
            if out and out.resolve() in reserved:
                raise ValueError("choose distinct output paths")
            if out:
                reserved.add(out.resolve())
        source=args.buildfile.read_bytes()
        policy=args.providers.read_bytes()
        report=review(source.decode(),json.loads(policy))
        report.update(file=args.buildfile.name,source_sha256=hashlib.sha256(source).hexdigest(),
                      contract_sha256=hashlib.sha256(policy).hexdigest())
        encoded=json.dumps(report,indent=2)
        if args.json:
            args.json.write_text(encoded+"\n")
        if args.html:
            from startup_view import render
            args.html.write_text(render(report),encoding="utf-8")
        print(("PASS" if report["passed"] else "HOLD")+" | startup order | "+args.buildfile.name)
        for c in report["checks"]:
            print(f"{c['device']} | {c['provider']} at {c['launch']} | readiness at {c['line']} | {c['state']}")
        if report["preview"]:
            print("Rechecked preview:", "PASS" if report["preview"]["passed"] else "HOLD")
        return 0 if report["passed"] else 1
    except (ValueError,OSError) as error:
        print(f"Input/output error: {error}",file=sys.stderr)
        return 2
