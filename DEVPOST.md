# BootLedger Studio

**Category** Developer Tooling & Host Tools

**Tagline** Find the exact startup line or image change that should hold a QNX release.

**Project story** A QNX image can grow beyond its release budget or ship a startup script that waits for a device before the corresponding driver launches. BootLedger gives the developer who reviews that change a concrete way to investigate it before the next target boot.

Open the workbench and replace its editable example with your own mkifs buildfile and device map. The source-line trace identifies the failing wait. Inspect an adjacent-line repair, rerun it and export the result. For an image review, compare plain dumpifs outputs, follow a required alias to its endpoint and identify the files that consumed the budget. CI runs the same engine. The offline model answers questions using the measured findings. A developer can share a 30-day database receipt with a teammate while keeping the source files local.

**Evidence** Inspect src/engine.mjs, src/analyze.mjs, server/inspect.mjs, the reproducible host/examples, tests and model/README.md. The source was developed with AI assistance. The model is a compact, locally trained intent classifier. An optional loopback adapter for separately installed Qwen is provided. The shipped assistant uses its own bundled weights. The host implementation is tested against QNX reference formats. Runtime validation on licensed target hardware or QEMU remains outstanding.

**Reproduce** Follow README.md for Node 24, Python 3.9+, QNX SDP 8.0, the local SQLite service and SDK workflow. The browser field guide invites a judge to reproduce a failure and corrected pass.

**Demo recording sequence** Show an independent buildfile and device contract. Run the check and inspect the exact wait and launch lines. Recheck the repair and export. Switch to image comparison, point out a dangling alias and growth. Finish by showing the same decision in CI and a shared receipt. Keep the public YouTube recording below three minutes. Record the actual host product.
