# Ask this report

After a startup review or image comparison, ask what blocked the release, which artifact contains the evidence or how much the image grew. The browser fits no parameters and calls no external model. It loads the shipped 32 kB of learned weights, classifies the question and reads the referenced findings from the current run. File paths in the answer keep their original spelling. A low-scoring or ambiguous question receives a list of supported topics.

## Run locally

Use Node 20 or newer from the Studio repository.

```sh
node model/explain.mjs release-report.json "Which file grew?"
node model/train.mjs
node model/evaluate.mjs
node model/test.mjs
```

The first command reads a JSON report exported by Studio. Training and evaluation need only Node's standard library. Training consumes `train.tsv` and overwrites `src/model-data.mjs`. Run evaluation in a separate process to load the new weights.

## Model card

| Property | Value |
| --- | --- |
| Model | BootLedger Intent 1 |
| Training set | 70 original English questions written for this project, 14 per intent |
| Features | Word tokens and boundary-aware character trigrams weighted with TF–IDF |
| Training | Compute inverse document frequency and average normalized vectors per intent, then normalize each centroid |
| Inference | Highest cosine score, with a lexical match, minimum score of 0.12, and winning margin of 0.015 |
| Outputs | Verdict, repair, size, evidence, coverage, or abstention |
| Evaluation | 23/25 supported paraphrases classified correctly, 7/8 unrelated queries rejected |
| Provenance | Train, evaluation, reproducible training script and training-data SHA-256 accompany the weights |

The 33 separately authored evaluation questions have no exact matches in training. This is a small internal smoke benchmark. The two in-domain mistakes were a rejection question classified as unknown and a correction question classified as verdict. One restaurant recommendation was classified as repair. The evaluation measures query routing. It does not measure the accuracy of the boot analyzer or real-user success rates. The answer always reads the deterministic analyzer report. The model cannot change its verdict, execute commands, or apply edits. The prompts and weights are distributed under the repository license.

## Reproduce a documented QNX input

Copy the complete plain `shell.ifs` listing from the English QNX SDP 8.0 `dumpifs` manual, starting with the Offset header and ending with Checksums. Use it as both baseline and candidate, set scope to `/proc/boot`, budget to 1,000,000 bytes and require `/proc/boot/devc-con`. In our test the path resolved, no file changed size, and the assistant reported 388,596 bytes used and 611,404 bytes of headroom. This test uses vendor-published command output. [QNX dumpifs example](https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/d/dumpifs.html)

## Optional pretrained Qwen on an engineer's workstation

The optional CLI switch uses Ollama on the loopback interface. A single online setup downloads the externally pretrained model. Subsequent inference reads the local weights. The project trained the small browser model described above. Alibaba trained Qwen2.5; this repository bundles neither its weights nor a Qwen fine-tune.

With Ollama running locally:

```sh
ollama pull qwen2.5:0.5b
node model/explain.mjs --qwen release-report.json "Which dependency should I fix?"
```

The adapter checks the published manifest prefix `a8b0c5157701` and the exact model tag, sends only the question to `127.0.0.1:11434`, requests a bounded JSON classification and rejects redirects. Evidence continues to come from the local report. This variant is 494 million parameters, Q4_K_M, approximately 398 MB. The local adapter's request, response, missing-model handling and artifact exclusion were tested with a protocol fixture. A model-runtime execution was unavailable on the build host. The browser's trained-model execution was tested directly.

[Qwen model details and digest](https://ollama.com/library/qwen2.5:0.5b) · [Upstream model license](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/main/LICENSE) · [Ollama chat protocol](https://docs.ollama.com/api/chat)
