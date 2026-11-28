"""Create matching training inventories, original payloads and QNX buildfiles."""
import json
from pathlib import Path
from zlib import crc32

root = Path(__file__).parent
prefix = "/opt/controller/"
policy = dict(scope=prefix.rstrip("/"), max_payload_bytes=24576,
              required_files=[prefix+"active.cfg",prefix+"calibration.tbl"],
              deferrable_files=[prefix+"diagnostics.pack",prefix+"calibration.tbl"])
(root/"policy.json").write_text(json.dumps(policy, indent=2)+"\n")
payload = root/"payload"
payload.mkdir(exist_ok=True)
for stage in ("baseline","candidate","repaired"):
    version = "v1.cfg" if stage=="baseline" else "v2.cfg"
    files = {"profiles/"+version:4096, "calibration.tbl":12288, "legend.txt":2048}
    if stage=="candidate":
        files["diagnostics.pack"]=65536
    target = "profiles/" + ("v2.cfg" if stage=="repaired" else "v1.cfg")
    build=['[mount=/]', '[prefix=""]']
    rows=["Offset Size Name","0 60 Image-header mountpoint=/","60 150 Image-directory","---- ---- Root-dirent"]
    offset=1024
    for name,size in files.items():
        source=payload/Path(name).name
        line=(name+"\n").encode()
        source.write_bytes((line*(size//len(line)+1))[:size])
        build.append(f"{prefix}{name}=./payload/{source.name}")
        rows.append(f"{offset:x} {size:x} {prefix[1:]}{name}")
        offset+=size
    build.append(f"[type=link] {prefix}active.cfg={target}")
    rows.append(f"---- {len(target):x} {prefix[1:]}active.cfg -> {target}")
    # Fixture footer only; real dumpifs supplies its own image checksum.
    rows.append(f"Checksums: image=0x{crc32(chr(10).join(rows).encode()):08x}")
    (root/(stage+".build")).write_text("\n".join(build)+"\n")
    (root/(stage+".listing")).write_text("\n".join(rows)+"\n")
