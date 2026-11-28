# Catch a stale startup profile in a QNX image

A controller release moves its profile from v1 to v2. It also gains a diagnostics pack. Your job is to check whether the new image still satisfies the release contract.

1. Open examples/policy.json. The controller has a 24 KiB logical payload allowance. Its active profile and calibration table must resolve inside the image. The diagnostics pack may be deferred.
2. From the repository root, run the candidate command in the README. Expect exit 1. Open candidate.html and search for diagnostics. Its 65,536 bytes explain the increase from 18 to 82 KiB. The candidate is 58 KiB over the allowance.
3. Inspect Required file paths. The active.cfg alias still refers to profiles/v1.cfg, while the inventory now contains profiles/v2.cfg. The calibration requirement still passes. Moving the pack alone leaves the alias broken.
4. Compare candidate.build with repaired.build in examples. The repair omits the optional pack and changes the alias destination. Run the repaired command. Expect exit 0, two valid file paths, and 18 KiB of payload.
5. Make a copy of the policy. Set max_payload_bytes to 18431 and run the repaired comparison against your copy. It must hold by one byte. Set it to 18432 and run again to pass.
6. In your licensed SDP 8.0 environment, repeat the experiment with the image build and --images commands in the README. Compare the two actual IFS sizes with the logical payload amounts. They measure different properties. Save the real reports alongside your build logs.

For a production pipeline, use known release artifacts and a version-controlled policy approved by the person responsible for early boot. Archive the reports even on exit 1.

## A release that fits can still start in the wrong order

Open START-HERE.html locally. Apply the pack and profile fixes. The size and path checks pass while the release stays on Hold. Inspect the startup repair diff. Read the failing wait line, find the declared provider, then apply the third repair. All three checks pass. Clear any one repair to reproduce its independent failure.

From the repository root, run:

```sh
python3 bootledger.py startup examples/startup/out-of-order.build --providers examples/startup/providers.json --html startup.html
```

Expect exit 1. The report identifies the wait on line 3 and the provider on line 4. Expand the repair preview to inspect the two-line change and its separately evaluated result. The original input is preserved. Edit a copy yourself to move the driver above the wait, run the command against your copy, and expect exit 0.

To reproduce the independent reference check, copy the complete displayed buildfile from the QNX OS 8.0 User’s Guide into pc-reference.build. Run the command below. It evaluates five readiness statements across four declared devices, then reverses each device’s first wait and launch independently and reruns the analyzer. All four mutations must hold. Each adjacent repair preview must pass. The experiment runs in memory and requires no QNX binaries.

```sh
python3 examples/startup/replay_reference.py pc-reference.build
```

[QNX PC sample buildfile](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.user_guide/topic/examples_buildfile.html)
