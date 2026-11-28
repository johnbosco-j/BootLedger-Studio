export const example = {
  "buildfile": "[+script] .script = {\n    display_msg Starting controller services\n    waitfor /dev/ser1 2.0\n    devc-ser8250 -e -b115200\n    devb-nvme cam pnp\n    waitfor /dev/hd0 3\n    reopen /dev/ser1\n}\n",
  "bindings": "/dev/ser1 = devc-ser8250\n/dev/hd0 = devb-nvme",
  "base": "Offset Size Name\n0 60 Image-header mountpoint=/\n60 150 Image-directory\n---- ---- Root-dirent\n400 1000 opt/controller/profiles/v1.cfg\n1400 3000 opt/controller/calibration.tbl\n4400 800 opt/controller/legend.txt\n---- f opt/controller/active.cfg -> profiles/v1.cfg\nChecksums: image=0x820a9787\n",
  "candidate": "Offset Size Name\n0 60 Image-header mountpoint=/\n60 150 Image-directory\n---- ---- Root-dirent\n400 1000 opt/controller/profiles/v2.cfg\n1400 3000 opt/controller/calibration.tbl\n4400 800 opt/controller/legend.txt\n4c00 10000 opt/controller/diagnostics.pack\n---- f opt/controller/active.cfg -> profiles/v1.cfg\nChecksums: image=0x4b6915ee\n",
  "scope": "/opt/controller",
  "budget": 24576,
  "required": "/opt/controller/active.cfg\n/opt/controller/calibration.tbl"
};
