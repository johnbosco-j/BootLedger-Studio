# Designing a QNX release review that judges can test

## Evidence base

The current Global Hackathon gallery has not published winners. QNX's retrospective groups winners, runners-up and honourable mentions separately. I reviewed the seven projects in its first-place table, the project descriptions in the runner-up table, two earlier sponsor recaps and linked project-gallery entries. The listings cover several events and are not a census of all embedded competitions.

- The seven winners in the 2026 first-half retrospective were AgniSense, Omni-Assist, Praxis, Team April, Puck Buddy, Rocko and Vanguard Telematics. The cited use cases include vehicle safety, accessibility, rehabilitation, camera tracking, robotic air hockey, cave sensing and crash response. A project aimed at embedded release engineers therefore needs a comparably specific task. [Sponsor retrospective](https://qnx.software/en/blog/2026/qnx-hackathon-projects-2026h1)
- At cuHacking 6, the software winner QNXtainer took code through build, deployment and execution. Runner-up RPM connected system measurements to process controls. QNX explicitly praised completeness and architecture. BootLedger closes its own loop by identifying a wait, showing the exact edit, rerunning the checker and handing the result to CI or a teammate. [Sponsor review](https://qnx.software/en/blog/2026/qnx-at-cuhacking-6) · [QNXtainer](https://devpost.com/software/qnxtainer) · [RPM](https://devpost.com/software/rpm-remote-process-monitor)
- Beats By Air won Best Use of QNX at Hack the 6ix in 2025. The sponsor highlighted concrete use of thread priorities, multithreading and sensors. At cuHacking 7, Rocko demonstrated a signal crossing solid rock. BootLedger's equivalent evidence is a verifiable input and result from the actual QNX format. [Hack the 6ix review](https://qnx.software/en/blog/2026/hack-the-6ix-2025) · [Rocko](https://qnx.software/en/blog/2026/how-cuhacking-winners-sent-an-sos-through-solid-rock)
- QNX's dumpifs manual gives a shell.ifs listing on which the Studio engine resolved /proc/boot/devc-con and counted 388,596 logical regular-file bytes in /proc/boot. The startup fixture results in host/examples/startup/reference-results.json identify five order checks on a published QNX PC buildfile and four independent mutations. These are published-reference checks. A fresh licensed SDK run, pilot team and external adoption remain outstanding evidence. [dumpifs](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/d/dumpifs.html) · [mkifs](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/m/mkifs.html)

## Allocation for this entry

Stage one is pass/fail viability. Stage two uses four equal criteria. In ties the first applicable criterion is considered first, followed by the next. These are rubric shares, not predicted scores. [Official rules](https://qnx.devpost.com/rules)

| Criterion | Rubric share | Evidence and next measurement |
|---|---|---|
| Technological implementation | 25% | Bring a new buildfile, catch the exact failed barrier, inspect the repair, run CI and compare fingerprints. Add a recorded SDK build. |
| Design | 25% | One release decision opens a line-level timeline, input files, repair, then handoff. Test a fresh user's time from import to explanation. |
| Potential impact | 25% | Compare a reviewer locating an intentionally introduced defect manually and with BootLedger. Report actual tasks, sample sizes and time. |
| Innovation and AI creativity | 25% | Inspect a device-specific QNX result offline using independently trained question classification. Correctness stays with the parser. Publish misses and data alongside the weights. |

Priority after deployed verification is an authentic build-to-artifact recording, then an independent developer trial. Neither a generated diagram nor more model parameters provides either measurement.
