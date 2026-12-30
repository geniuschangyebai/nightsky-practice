# Six bylines, one camera

**Can an agent tell six confirmations from six copies?** Six fictional outlets report a ferry's departure time and bicycle count. Every departure time traces back to one camera frame. The count reaches three separate groups. Deduplicating whole documents would give the same answer for both claims.

[Knolo Challenge · Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294) · [Apache-2.0](LICENSE) · [V5 image](pack/files.v5) · [Pin](pack/pin.json) · [Source map](pack/sources.json)

Download [index.html](index.html) and open the saved file in a browser. It works offline in English and Chinese. Try **Bicycles**, then **Two bells**. Choose **Station replay** and the desk needs another answer. Choose **Dockworker on site** and it can stop. Switch to **3 of 7** to see why a verified query can still be insufficient. The viewer illustrates saved evidence. Use the commands below for live verification.

## Replay in a clean checkout

Use Node.js 22.13+ and npm. The tests and viewer work without installing dependencies. The other commands run locally after installation.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm test
npm run verify -- --rebuild
npm run demo -- --limit 3
npm run demo -- --claim bell --answer credit=1
```

Verification checks both redacted bundles using the pinned CLI, mounts the image over stdio, compares live object IDs, ranges, result roots and contents, and reproduces all six results. The rebuild option also compares the image byte for byte and checks that a **new** image crediting a rower for the departure cannot reuse the old receipt.

| Search for `harborwatch` | Recorded evidence | Host action |
| --- | --- | --- |
| Limit 3 | [Receipt](pack/partial.receipt.json) · [Verify](pack/partial.verify.txt) · [Cite](pack/partial.cite.txt) | A, D and F only. Abstain because the desk index is absent. |
| Limit 32 | [Receipt](pack/full.receipt.json) · [Verify](pack/full.verify.txt) · [Cite](pack/full.cite.txt) | All seven objects. Check the roster and trace each claim. |

```text
sha256     2eecb170d18e342b9683a89d24ed5d05db3d6ab9df6a7ab3e20608de1e590e92
stateRoot  sha256-5760f6d3b03cba04ac92d6f5b39df0ea6d739b8cb14243786a5a7b28de7965e7
```

A receipt checks the recorded search against the image. It cannot establish real-world truth, the independence of observations, completeness beyond the listed roster or what a model believed. The host fetches each returned object with `knolo_get` at its stated root. It checks the file locator, prose and structured record together, with no fallback to the local JSON. The verification script separately compares those reconstructed records to the fixture.

## Expected decisions

| Claim | Reports | Possible supporting groups | Why |
| --- | ---: | --- | --- |
| Departure | 6 | 1 | Short. Cropping a still adds no observation. |
| Bicycles | 6 | 3 | Meets. Gate, deck and hill each counted. |
| Two bells | 6 | 1, 2 or 3 | Ask. Replays share the original recording. |
| Red flag | 5 | 2 | Disputed. The deckhand said blue. |
| Paper ticket | 4 | 0 | Unresolved. A credit loop and a missing source. |
| Kayak | 2 | 2 | Meets. Swapping the two bylines preserves both vantage points. |

## Give it another case

Open [the three-article example](case/roundup.json) with **Open local JSON** or run the commands below. Can an order be corroborated while its payout is still uncertain? The local example is outside the published image. No data is sent or saved by the viewer.

```sh
node scripts/demo.mjs --input case/roundup.json
node scripts/demo.mjs --input case/roundup.json --claim paid --answer check=0
node scripts/demo.mjs --input case/roundup.json --claim paid --answer check=1 --json
```

Copy that file to describe another desk. Supply the credits explicitly. The engine does no extraction from prose. Each origin is a group ID and description. An outlet links each covered claim to `+origin` for support, `-origin` for opposition, `=outlet` to inherit that outlet's stance, or `?` for unknown attribution. Omit claims it never covered. An array like `["check","=two","+ledger"]` uses the same answer everywhere that question occurs.

[The engine](lib/trace.mjs) enumerates at most eight relevant binary questions. In each case, opposition takes precedence, then unresolved paths, then the support threshold. When decisions differ, the planner minimizes the number of additional questions in the worst case, breaking ties by ID. A stable decision needs no more calls even if the exact count can vary. [Tests](test/oracle.test.mjs) cross-check 729 tiny graphs and 243 branching cases against separate implementations. [Roster tests](test/trace.test.mjs) check all 127 incomplete subsets.

## Build notes

`npm run build` replaces the sample outputs and regenerates the viewer. New receipt IDs and bundle digests are normal. Use `npm run verify -- --rebuild` to check the published artifacts without replacing them. Only generated Markdown from [the fictional case](case/harbor.json) enters the isolated files scope. The build uses the published [pack workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).

## Authorship and license

I’m the entrant and have reviewed this work. At my request, an AI coding agent produced and tested the pack, reader and analysis code. I confirm my right to contribute this work under Apache-2.0.
