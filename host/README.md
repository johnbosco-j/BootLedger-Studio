# BootLedger

**Start here:** extract the release and open [START-HERE.html](START-HERE.html) in a browser. Try to release a controller with three independent faults. All eight combinations were evaluated with the production Python analyzers.

Review a QNX 8.0 image filesystem before releasing it. BootLedger reads the baseline and candidate inventories, finds where logical file bytes grew, and follows required paths through the candidate image. A release owner can mark files eligible for deferral and see whether moving them would recover enough space.

## Run the host tool

Use Python 3.9 or later on macOS, Linux or Windows. The tool uses the standard library. From the repository root:

```sh
python3 bootledger.py examples/baseline.listing examples/candidate.listing --policy examples/policy.json --label "Training fixture / candidate" --html candidate.html --json candidate.json
python3 bootledger.py examples/baseline.listing examples/repaired.listing --policy examples/policy.json --label "Training fixture / repaired" --html repaired.html
python3 -m unittest discover -s tests -v
```

Exit 1 holds the release, 0 passes the policy and 2 signals an input or output error. Open the HTML report locally. Expand Input evidence to see the SHA-256 of each listing. The JSON contains the before and after endpoints, link chains, file deltas and projected payload.

## QNX integration

The product runs on the developer host. Its target artifact is a QNX OS 8.0 IFS, including images built for QEMU or supported boards. Use a licensed QNX SDP 8.0 Linux host with the SDK environment loaded to build the three example **data-only secondary images**. They contain original reproducible sample data and are intended for inspection. Run these commands from the repository root:

```sh
python3 examples/generate.py
(cd examples && mkifs baseline.build baseline.ifs && mkifs candidate.build candidate.ifs && mkifs repaired.build repaired.ifs)
python3 bootledger.py examples/baseline.ifs examples/candidate.ifs --images --policy examples/policy.json --html sdk-candidate.html
python3 bootledger.py examples/baseline.ifs examples/repaired.ifs --images --policy examples/policy.json --html sdk-repaired.html
```

For your own release, use two actual images and your own policy. The image mode invokes plain dumpifs and also records physical file length. Alternatively run `dumpifs release.ifs > release.listing` on the SDK host and copy the listing for offline review. See the [QNX utility reference](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/d/dumpifs.html).

## Evidence and boundaries

The shipped listings are labeled training fixtures generated alongside the mkifs inputs. The host runner was exercised with the failing and repaired fixtures. A separate check parsed the example in the QNX 8.0 guide, totaled 827,664 regular-file bytes and followed the libc alias to libc.so.6. A licensed SDK image build and QEMU boot were not performed for this package. [Published reference listing](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.building/topic/os_images/image_build.html)

The byte policy covers regular-file payload under a directory boundary. It excludes metadata, padding, compression and symlink text. Size-equivalent content changes cannot be detected from plain listings. Required paths must resolve to regular files inside the inspected image. Runtime device nodes and files supplied by other images should be excluded from required_files. Deferral estimates depend on the owner's explicit allowlist. BootLedger protects resolved required endpoints and does not infer application dependencies or certify bootability.

## Entry materials

[Five-minute codelab](docs/CODELAB.md) · [Devpost draft and release plan](docs/SUBMISSION.md). Apache-2.0 license.

For a one-command SDK check, use `sh examples/sdk-check.sh` on the licensed Linux host. It retains the listings, images and reports in a new temporary directory and verifies totals and required-path states. The narrated host demo is [BootLedger-Demo.mp4](docs/BootLedger-Demo.mp4).

The included GitHub Actions workflow exercises the host release gate and attaches both fixture reports. A missing or non-directory candidate scope is a policy error (exit 2), including when the required-file list is empty. A successful SDK check also writes host details and a manifest of SHA-256 hashes for the buildfiles, images, captured listings and reports.

## Startup-order review

Use the startup subcommand on an expanded QNX 8.0 mkifs buildfile containing one inline [+script] section. Declare each required literal device path and its direct provider executable in a JSON object. BootLedger checks waitfor and reopen statements, missing launches, and missing readiness checks. Failures include source line numbers. For an adjacent waitfor followed by its declared provider, the report previews a two-line edit and checks the result again. Exit codes follow the inventory command.

This check covers lexical order of explicitly declared commands. It assumes that each declared executable uniquely identifies its device provider in this script. Use it for simple direct launches. Shell wrappers, conditional execution, external services, multiple indistinguishable driver instances, driver arguments and actual device registration require separate review. A pass only covers the declared devices. Use the [codelab](docs/CODELAB.md) to reproduce the five-check PC reference experiment and its four mutations.
