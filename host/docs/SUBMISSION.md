# BootLedger

**Category** Developer Tooling & Host Tools

**Tagline** Catch a broken boot path and see exactly which files pushed a QNX image over budget.

**Description** BootLedger helps embedded release engineers review changes between two QNX 8.0 image filesystems. A developer declares the files that must be present during startup and a byte budget for the relevant directory. BootLedger follows aliases inside the image, compares file payloads, and estimates how much space explicitly deferrable files would recover. Each run produces a CI decision, machine-readable findings and an offline report.

In the reproducible training release, a 64 KiB diagnostics pack takes the controller from 18 to 82 KiB. Meanwhile, the active profile still points at the previous filename. Both failures appear in the same review. Removing the optional pack and fixing the alias restores both required paths and leaves 6 KiB under budget.

**Where judges can verify QNX use** Inspect load(), parse() and endpoint() in bootledger.py, the .build files in examples, and the SDK instructions in README.md. Run the host commands or open the pre-generated candidate and repaired HTML reports. The checked-in demo uses generated training listings. The README identifies the independent QNX reference-format check.

**Interactive demo** Extract the repository and open START-HERE.html. Fix the payload and profile first. The release still holds because the startup script waits for a serial device before launching its provider. Open the report to inspect the line numbers and the independently rechecked repair preview.

**Transfer beyond the training scenario** The host analyzer checked the PC sample buildfile published in the QNX 8.0 User’s Guide. All five configured readiness statements followed their declared provider. We reversed four driver/wait pairs independently. BootLedger caught each mutation and re-evaluated a passing repair in each case. See examples/startup/reference-results.json and the codelab for reproduction. These results concern source order and logical file payload. No target boot-time or customer impact measurement has been made.

**Build tools** Python 3.9+ for the host, QNX SDP 8.0 mkifs and dumpifs for the optional binary-image workflow. BootLedger’s independent startup review works directly on QNX buildfiles.
