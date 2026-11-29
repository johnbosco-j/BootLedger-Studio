# BootLedger Studio

A QNX 8.0 release review workbench for embedded developers. Inspect an expanded startup buildfile, compare image inventories, review a source-line repair and share an expiring receipt with a teammate. Use the same analysis from CI. The browser runs locally on user inputs. The optional remote API evaluates inputs on the server.

[Open Studio](https://bootledger-studio.gladlatch1.chatgpt.site) · [Watch the 1:52 walkthrough](https://youtu.be/RqiNn9S4244) · [Follow the codelab](https://bootledger-studio.gladlatch1.chatgpt.site/guide)

## Run the complete service locally

Use Node 24+, Python 3.9+ and a modern browser. No npm packages, API keys or cloud accounts are required.

```sh
python3 scripts/build.py
node scripts/local.mjs
```

Open http://127.0.0.1:4261. The local server creates bootledger.sqlite in its working directory. BOOTLEDGER_DB and PORT override these defaults. Shared receipts persist across process restarts. Receipts expire after 30 days, and a write cleans expired rows. In hosted mode the Worker uses the DB binding and the SQL migration under drizzle/. The browser also runs the included 32 kB trained question classifier. See model/README.md for training data, held-out results, false predictions and the optional local Qwen adapter.

## Use in CI

Use a licensed QNX SDP 8.0 developer host to produce actual image listings. Works on IFS artifacts intended for QEMU or supported QNX hardware. The host checker consumes text on macOS, Windows or Linux and never boots a target.

```sh
dumpifs baseline.ifs > baseline.listing
dumpifs candidate.ifs > candidate.listing
python3 scripts/ci.py http://127.0.0.1:4261 --output review.json image baseline.listing candidate.listing --scope /proc/boot --budget 500000 --require /proc/boot/devc-con
python3 scripts/ci.py http://127.0.0.1:4261 --output startup.json startup board.build devices.txt
node model/explain.mjs startup.json "What should I change?"
```

The map uses one literal line such as `/dev/ser1 = devc-ser8250` per required device. CI exit 0 passes, 1 holds or requires review, 2 indicates invalid input or service failure. Changing the endpoint to the public host explicitly sends the build inputs there for in-memory analysis. CI analysis creates no receipt. For binary inputs see host/bootledger.py and host/examples/sdk-check.sh.

## Reproduce the checks

```sh
node --test tests/*.test.mjs
node model/train.mjs
node model/evaluate.mjs
node model/test.mjs
cd host && python3 -m unittest discover -s tests -v
```

Studio tests cover the built Worker, SQLite persistence, line-order analysis, reparsing the repaired source, stale links, growth and malformed inputs. /guide contains the field guide. See RESEARCH.md for the public research and DEVPOST.md for the entry materials.

## Scope

The startup check models direct, literal launches and readiness statements in one expanded inline [+script] section. The input mapping supplies device-provider identity. A pass says nothing about actual runtime device readiness. The image budget counts logical regular-file bytes. Full-image size, content digests for equal-sized files, runtime paths and target timing need separate evidence. A shared receipt contains an author-supplied summary and input fingerprint. The server bounds payloads and sharing capacity. Source inputs and detailed paths are excluded from the receipt schema. The Python CLI's own JSON schema and Studio's JSON schema are documented separately by their command outputs.

Apache-2.0. The repository contains original examples and code. No vendor binaries, model weights for Qwen, SDK or operating-system images are redistributed.
