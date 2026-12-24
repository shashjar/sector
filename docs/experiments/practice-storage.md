# What survives a practice session?

[SEC-017](https://github.com/shashjar/sector/issues/17) · 24 December 2026 · Baseline `f319686` · Synthetic records only

**Two tabs reported successful journal saves. Only one entry survived.** A stale panel editor also restored a deleted photo. Protect these writes before adding flight checkpoints.

## What is kept together

All six localStorage keys share the prefix `sector.practice.` and carry a schema version. Anyone on that browser profile can open saved material. There is no automatic expiry or cross-store deletion. See the [privacy notes](../providers.md).

| Key suffix | Saved material and revision behavior | Removal |
| --- | --- | --- |
| [ksql.question.v1](../../components/practice/Question.tsx) | One trimmed string. The editor limits new input to 600 characters. No link to an attempt. | Empty the editor and choose **Clear question**. |
| [ksql.journal.v1](../../lib/practice/journal.ts) | Two reflections per entry. Checking a repeat item updates that entry. | Journal → Saved → **Remove entry**, confirm. |
| [ksql.timelines.v1](../../lib/practice/timeline.ts) | Setup, start time, lesson and reading list revisions (currently both `1`), ordered attempts and annotations. Save or update replaces that session by ID. Past sessions open for review. | Setup → Saved timelines → **Remove timeline**, confirm. |
| [plans.v1](../../lib/practice/plan.ts) | Original notes and seven fields per version. [Reopening](../../app/practice/plan/Worksheet.tsx) derives topics, line links and references from current rules. An “Edited” badge can reflect changed rules. | Saved plans → **Remove version**, confirm. |
| [flows.v1](../../lib/practice/flows.ts) | Sheet, aircraft, source and revision, optionally a recall with cursor or review with decisions and notes. Sheet edits create a copy. Resumed rounds update in place on save. | Saved → **Remove** or **Remove all saved flows**, confirm. |
| [scenarios.v1](../../lib/practice/scenarios.ts) | Authored script and branches. Changed scripts get new IDs. Choices made during practice and reflections stay in the tab. | Confirm **Delete scenario** in the library. |

The last five keys hold JSON arrays with unique IDs. [Their shared hook](../../components/practice/usePracticeItems.ts) reads on storage events and before writing. Removing the last item removes that key. A missing key means no entries. Invalid JSON, one bad sibling, duplicate ID, unknown field or denied read blocks writes to that collection. A failed write preserves the prior copy. Copy unsaved text before leaving. Never reset a collection to recover one entry.

[Question](../../components/practice/Question.tsx) reads separately. Retry after a failed read only loads or compares. A conflict requires fresh confirmation and another check. Denied writes keep the draft until close.

| IndexedDB database | Data, dependencies and recovery |
| --- | --- |
| [sector-panel-practice](../../lib/practice/panelStore.ts) v1 | `panels` maps names to JPEG bytes and normalized markers. Original JPEG Blob records open without rewriting. New names use add. Explicit updates write an ArrayBuffer. Undecodable data or invalid markers prevent opening. Confirm individual or bulk removal in All panels. |
| [sector-aircraft-profiles](../../lib/practice/aircraftStore.ts) v1 | `profiles` and optional JPEG `images` share an ID. A normalized identifier is unique. A version stamp protects individual updates and removals inside the transaction covering both stores. Invalid profiles are omitted with a warning. Replace or remove an unreadable photo before saving. Confirm one or all removals in Aircraft. |

An [aircraft entry](../../lib/practice/aircraftProfile.ts) keeps the linked aircraft and document details as they were cited. A revised source needs review. [Copy photo](../../app/practice/aircraft/PanelPhoto.tsx) copies the panel image alone. Remove both copies independently. [Readiness](../../app/practice/readiness/Setup.tsx) verifies the selected profile version and uses a study copy. It writes nothing back. A saved plan or KSQL timeline has no link to these IDs. A GPX debrief stays in memory. Exported files are separate.

## Reproductions and fixes to test

1. **Two journal saves.** Open Journal in A and B on the same fresh origin. Enter Alpha and Bravo respectively. In the test harness only, pause A with a dialog just before native journal `setItem`, after the fresh read. Save B, verify “Entry saved” and read back Bravo. Release A. It also reports success, but storage contains only Alpha. Neither payload was altered. A storage event cannot merge an already computed array.
2. **Panel replacement.** Edit a saved marker in A. Delete the panel in B. Save changes in A and reload B. The photo returns. Repeat with B saving a different image under the old name before A saves. Both replacement and marker disappear. [Save changes](../../app/practice/panel/SavePanel.tsx) replaces by name alone. Check the reviewed version inside the transaction for save and removal, including legacy records. A conflict should keep A’s edits in memory, preserve B’s choice and offer a new name.
3. **Older timeline.** Use the v1 schema with retired lesson revisions and a removed step ID. The historical prompt, call and feedback survived. An untrusted source title remained plain text. Add a sibling with `format: 2` from B. A cannot save over either row. Restore the valid archive in B and retry A. The new session saves alongside the unchanged historical one.
4. **Recovered lesson plan.** A synthetic [v1 plan](../../app/practice/plan/PlanBuilder.tsx) containing seven fields and an empty notes string used to open without a worksheet. [Reopen the lesson](../../tests/plan.spec.ts), print it and edit it. Missing source text is explicit on screen and paper. No line, topic match or origin attribution is generated for that version. Saving writes a separate version and retains the original. Opening a different plan also closes and resets any highlighted source lines. Missing or malformed required properties still block writes.

**Shared fix to test.** No shared transaction covers localStorage reads and writes. Route array changes and the separate question check through one exclusive Web Lock per key. Inside the lock, read, validate, compare any reviewed record, apply the intent and commit. Keep v1 formats. Await success before clearing drafts. Explain denied locking and keep drafts recoverable. Only cooperating tabs participate. Repeat with two real pages, pausing A until B requests the lock. Expect both appends, a fresh question conflict and rejection of a stale [Flow checkpoint](../../app/practice/flows/FlowTrainer.tsx) after an update or deletion.

## Why a timeline cannot resume a flight

A saved attempt records a timestamp, the words shown, the learner's response, flags and review. It cannot restore the [decision point](../product/chair-flight.md#learn-from-one-moment). At [tick 599](../product/flight/contracts.md#a-blocked-amendment-at-the-line), G1 can be the last message heard while G2 is due next tick. A blocked G2 still withdraws G1. A transcript cannot establish authority.

For SEC-095, isolate opt-in checkpoints with inspection and deletion. Validate scenario and content versions, tick, branch, variation, aircraft and system state, due events, radio routing and delivery, addressee, pending repairs, turn and instruction revisions, and consumed actions. Reject incomplete or withdrawn content. Restore paused with held inputs released. Exclude personal identifiers, free text, audio, drafts, device handles and permissions. If a pending turn depended on discarded words, explain which call to repeat. Never replay a submission or infer acknowledgment.

## Evidence

66 tests passed across the timeline, lesson, journal, plan, flow, scenario, panel, aircraft profile and readiness suites. A separate 55-case reader check covered five arrays with missing, empty, valid, malformed, JSON null, non-array, duplicate, damaged sibling, future sibling, empty ID and negative timestamp inputs.

14 Chromium checks passed against a local production build with matching audited sources, including all four [question recovery cases](../../tests/practice.spec.ts#L179). Independent probes used fresh contexts and generated JPEGs. The forced ordering demonstrates a possible loss. I did not measure frequency, storage eviction or behavior on physical phones.

```bash
npm test -- lib/practice/{timeline,journal,lesson,plan,flows,scenarios,aircraftProfile,panel,readiness}.test.ts --maxWorkers=1
npm run test:browser -- tests/{practice,timeline,journal,plan,aircraft,panel,flows,scenarios}.spec.ts --workers=1 \
  --grep 'unreadable question|holding Enter on retry|double-click cannot|failed save or clear|failed saves preserve|drafts editable|save normalized copies|merge saved changes|unreadable journal|failed writes preserve|unreadable saved collection|source revision|unreadable archive|failed save keeps'
```
