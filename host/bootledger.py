"""Compare QNX SDP 8.0 image filesystem inventories on a development host."""
import argparse
from collections import deque
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys


@dataclass(frozen=True)
class Entry:
    kind: str
    size: int = 0
    target: str = ""


def absolute(name):
    if not isinstance(name, str) or not name.startswith("/") or name.startswith("//") or ".." in name.split("/"):
        raise ValueError(f"invalid absolute path {name!r}")
    return str(PurePosixPath(name))


def parse(data):
    lines = [s.strip() for s in data.decode().splitlines() if s.strip()]
    if not lines or lines[0].split() != ["Offset", "Size", "Name"]:
        raise ValueError("expected plain dumpifs output with Offset Size Name header")
    if not re.fullmatch(r"Checksums:\s+image=0x[0-9a-fA-F]+(?:\s+startup=0x[0-9a-fA-F]+)?", lines[-1]):
        raise ValueError("invalid or incomplete listing footer")
    entries = {}
    mount = None
    directory_seen = False
    for line in lines[1:-1]:
        match = re.fullmatch(r"([0-9a-fA-F]+|-+)\s+([0-9a-fA-F]+|-+)\s+(.+)", line)
        if not match:
            raise ValueError(f"unsupported listing row: {line}")
        offset, size, name = match.groups()
        if name.startswith("Image-header mountpoint="):
            if mount is not None:
                raise ValueError("duplicate image header")
            mount = absolute(name.split("=", 1)[1])
            continue
        if mount is None and (name.startswith(("Startup-header ", "startup-")) or name in ("startup.*", "*.boot")):
            continue
        if mount is None:
            raise ValueError("missing mountpoint")
        if name == "Image-directory":
            directory_seen = True
            continue
        if name == "Root-dirent":
            continue
        src, arrow, target = name.partition(" -> ")
        key = absolute(mount.rstrip("/") + "/" + src.lstrip("/"))
        if key in entries:
            raise ValueError(f"duplicate image entry {key}")
        if offset.startswith("-") and arrow and target:
            entries[key] = Entry("link", target=target)
        elif offset.startswith("-") and size.startswith("-"):
            entries[key] = Entry("directory")
        elif not offset.startswith("-") and not size.startswith("-"):
            entries[key] = Entry("file", int(size, 16))
        else:
            raise ValueError(f"unsupported entry {line}")
    if not directory_seen or mount is None:
        raise ValueError("incomplete image directory")
    dirs = {"/", mount}
    for key in entries:
        dirs.update(str(p) for p in PurePosixPath(key).parents)
    for key in dirs:
        if key in entries and entries[key].kind != "directory":
            raise ValueError(f"conflicting directory {key}")
        entries[key] = Entry("directory")
    return entries


def endpoint(entries, name):
    queue = deque(name.split("/"))
    parts, hops, seen = [], [], set()
    while queue:
        part = queue.popleft()
        if part in ("", "."):
            continue
        if part == "..":
            if parts:
                parts.pop()
            continue
        parts.append(part)
        key = "/" + "/".join(parts)
        item = entries.get(key)
        if item is None:
            return dict(state="missing", path=key, links=hops)
        if item.kind == "link":
            hops.append([key, item.target])
            state = (key, tuple(queue))
            if state in seen or len(hops) > 40:
                return dict(state="link loop or hop limit", path=key, links=hops)
            seen.add(state)
            parts.pop()
            if item.target.startswith("/"):
                parts.clear()
            queue.extendleft(reversed(item.target.split("/")))
        elif queue and item.kind != "directory":
            return dict(state="not a directory", path=key, links=hops)
    key = "/" + "/".join(parts)
    return dict(state=entries[key].kind, path=key, links=hops)


def analyze(old, new, policy):
    fields = {"scope", "max_payload_bytes", "required_files", "deferrable_files"}
    if not isinstance(policy, dict) or set(policy) != fields:
        raise ValueError("policy must specify " + ", ".join(sorted(fields)))
    scope = absolute(policy["scope"])
    if scope not in new or new[scope].kind != "directory":
        raise ValueError(f"budget scope is absent or is not a directory in candidate: {scope}")
    cap = policy["max_payload_bytes"]
    if type(cap) is not int or cap < 0:
        raise ValueError("invalid byte budget")
    def paths(key):
        if not isinstance(policy[key], list):
            raise ValueError(f"{key} must be an array")
        return sorted(set(absolute(k) for k in policy[key]))
    def scoped(k):
        return k == scope or k.startswith(scope.rstrip("/") + "/")
    def total(image):
        return sum(v.size for k,v in image.items() if scoped(k))
    current, previous = total(new), total(old)
    checks = [{"required": k, "before": endpoint(old,k), "after": endpoint(new,k)} for k in paths("required_files")]
    protected = {c["after"]["path"] for c in checks}
    eligible = [k for k in paths("deferrable_files") if scoped(k) and k not in protected and k in new and new[k].kind=="file"]
    projection = current
    moves = []
    for k in sorted(eligible, key=lambda k: (-new[k].size, k)):
        if projection <= cap:
            break
        if new[k].size:
            moves.append(dict(path=k, bytes=new[k].size))
            projection -= new[k].size
    changes = []
    for k in sorted(old.keys() | new.keys()):
        a,b = old.get(k), new.get(k)
        if a != b:
            changes.append(dict(path=k, before=vars(a) if a else None, after=vars(b) if b else None,
                                delta=(b.size if b else 0)-(a.size if a else 0), scoped=scoped(k)))
    changes.sort(key=lambda c: -abs(c["delta"]))
    return dict(passed=current<=cap and all(c["after"]["state"]=="file" for c in checks),
                scope=scope, budget=cap, before=previous, after=current, projected=projection,
                moves=moves, checks=checks, changes=changes)


def load(file, images):
    evidence = {"name": file.name}
    if images:
        run = subprocess.run(["dumpifs", str(file.resolve())], capture_output=True)
        if run.returncode:
            raise ValueError("dumpifs failed: " + run.stderr.decode(errors="replace"))
        raw = run.stdout
        evidence["image_bytes"] = file.stat().st_size
    else:
        raw = file.read_bytes()
    return parse(raw), dict(evidence, listing_sha256=hashlib.sha256(raw).hexdigest())


def main():
    if sys.argv[1:2] == ["startup"]:
        from startup_review import main as startup
        return startup(sys.argv[2:])
    cli = argparse.ArgumentParser(description=__doc__, epilog="Check boot order with: bootledger.py startup --help")
    cli.add_argument("baseline", type=Path)
    cli.add_argument("candidate", type=Path)
    cli.add_argument("--policy", type=Path, required=True)
    cli.add_argument("--images", action="store_true", help="run the licensed dumpifs on two IFS files")
    cli.add_argument("--html", type=Path)
    cli.add_argument("--json", type=Path)
    cli.add_argument("--label", default="Release comparison")
    args = cli.parse_args()
    try:
        inputs = {p.resolve() for p in [args.baseline,args.candidate,args.policy]}
        for out in [args.html,args.json]:
            if out:
                if out.resolve() in inputs:
                    raise ValueError("output paths must be distinct from inputs and each other")
                inputs.add(out.resolve())
        old, a = load(args.baseline, args.images)
        new, b = load(args.candidate, args.images)
        r = analyze(old, new, json.loads(args.policy.read_text()))
        r.update(label=args.label, inputs=[a,b], mode="SDK image capture" if args.images else "saved listing")
        if args.html:
            template = Path(__file__).with_name("report.html").read_text()
            args.html.write_text(template.replace("<!--DATA-->",json.dumps(r).replace("<",r"\u003c")))
        if args.json:
            args.json.write_text(json.dumps(r,indent=2)+"\n")
        print("PASS" if r["passed"] else "HOLD", args.label)
        print(f"Scoped payload {r['after']:,} B / {r['budget']:,} B budget")
        for c in r["checks"]:
            print(c["required"], "->", c["after"]["path"], "[" + c["after"]["state"] + "]")
        for m in r["moves"]:
            print(f"Eligible deferral: {m['path']} ({m['bytes']:,} B)")
        return 0 if r["passed"] else 1
    except (ValueError,OSError) as error:
        print(f"Input/output error: {error}",file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
