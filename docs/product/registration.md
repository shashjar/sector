# Adding a practice exercise

**Keep static pages and the curated library.** The ATIS and Traffic recall cards merged cleanly in a simulated parallel edit. A registry alone would leave the conflicts in shared tests and prose. On the next radio addition, consolidate the repeated test rows and coordinate the copy.

## Follow the pilot

[Settings](../../components/shell/Settings.tsx) links to **Flight practice** and warns a listener that leaving stops audio and clears clips and bookmarks. The [transcript panel](../../components/shell/TranscriptPanel.tsx) can offer both **All practice activities** and a separate KSQL shortcut. A new card needs no map edit.

At [303e82e](https://github.com/shashjar/sector/commit/303e82e) there are 22 `page.tsx` files under [Practice](../../app/practice/). One serves [the library](../../app/practice/page.tsx). Its featured **Fly the pattern** link opens `/practice/ksql`. Six sections contain 18 ordinary cards. The two remaining pages are previews.

| Section anchor | Card paths after `/practice/`, in order |
| --- | --- |
| `#prepare` | `plan`, `minimums`, `readiness` |
| `#airplane` | `aircraft`, `walkaround`, `ksql/kneeboard` |
| `#cockpit` | `avionics`, `panel`, `flows` |
| `#radio` | `atis`, `readback`, `traffic` |
| `#navigation` | `route`, `navlog`, `briefing` |
| `#review` | `maneuvers`, `scenarios`, `debrief`, then `taxi` only when enabled |

1. Give each route its own metadata and client import, as in [ATIS](../../app/practice/atis/page.tsx) and [Traffic recall](../../app/practice/traffic/page.tsx).
2. Add title, task tag, description, decorative icon and path to the chosen group. Preserve one link per card, `prefetch={false}`, visible keyboard focus, named jump navigation, labelled sections and heading targets with `tabIndex={-1}`.
3. Reuse the [radio header](../../components/practice/RadioHeader.tsx) for a radio drill. Check **Simulation** is visible and **All practice** returns to `/practice#radio` with the heading in view.

### Check direct entry separately

| Page | Default | With its own switch set to `1` |
| --- | --- | --- |
| [Taxi](../../app/practice/taxi/page.tsx) · `SECTOR_TAXI_PREVIEW` | No link, direct 404 | Fourth card under Skills & review, direct 200, return to `#review` |
| [Flight](../../app/practice/flight/page.tsx) · `SECTOR_FLIGHT_PREVIEW` | No link, direct 404 | Still no link, direct 200, deliberate entry through **Enter simulation** |

Each page checks its own server flag and calls `notFound()` when closed. Keep `noindex` on both. A hidden link or a robots directive cannot close a route. Rebuild with the matching flags before testing. With Flight enabled, [six choices](../../app/practice/flight/Radio.tsx) share one URL, from First call to Arrival prep. New phases belong in that exercise under the existing [session and isolation rules](../../tests/flight-fixture/README.md). Private test mounts add no page.

### Make an independent privacy decision

Of the 21 destinations, [the allowlist](../../lib/pageView.ts) admits 16. Together with `/` and `/practice` that makes 18 eligible paths. ATIS, Readback, Traffic, Taxi and Flight are excluded. Never derive permission from card membership. The filter accepts only page views and returns the type and same-origin static URL without search or fragment. [Sector drops events under WebDriver](../../app/PageAnalytics.tsx), so check the filter separately. The [layout](../../app/layout.tsx) mounts analytics only for `VERCEL_ENV=production` with Flight disabled. Flight suppresses the component across the whole build because the layout survives navigation. Taxi alone has no such switch.

Review [what leaves the browser](../providers.md#what-leaves-the-browser) for both entry paths. ATIS and Traffic pass only fictional phrases to [an eligible local English voice](../../components/practice/usePracticeVoice.ts). Learners can use text alone. Answers stay in memory. Neither exercise uses remote speech, a microphone, a live receiver or model requests. Record any new storage, deletion path, external reference or provider before integration. Page-view exclusion alone says nothing about those requests.

## Where two additions collide

[ATIS](https://github.com/shashjar/sector/commit/355e0be) and [Traffic](https://github.com/shashjar/sector/commit/a556ffd) each changed 12 files. Compare their `git show --numstat` lists. Each had seven unique files and changed the same five below. That makes ten edits when counting each shared file once per addition. Neither edited `lib/pageView.ts`. ATIS introduced the section and return tests. Traffic extended them after Readback landed.

In scratch copies of these five files at `303e82e`, remove ATIS and Traffic. Use Readback for the phone menu check. From this common base, restore ATIS before Readback in one copy and Traffic after it in another, including each addition’s tests and prose. Count hunks with `git diff -U0` against that base, then run `git merge-file -p atis base traffic` on each file. These are simulated conflicts, separate from the historical commits.

| Shared path | Current hunks, both additions | Alternative hunks | Files with conflicts, current → alternative |
| --- | ---: | ---: | ---: |
| `app/practice/page.tsx` | 2 | 2 | 0 → 0 |
| `tests/practice-home.spec.ts` | 4 | 2 | 1 → 0 |
| `lib/pageView.test.ts` | 2 | 2 | 1 → 0 |
| `docs/providers.md` | 2 | 2 | 1 → 1 |
| `README.md` | 2 | 2 | 1 → 1 |
| **Total** | **12** | **10** | **4 → 2** |

The alternative requires a one-time change to two test files.

- Use one table of radio cases in both [desktop and enlarged-text loops](../../tests/practice-home.spec.ts). Keep expected names, headings and return anchors independent of the library code.
- In [the filter test](../../lib/pageView.test.ts), keep the existing order with one denied URL per line. Add an explicit Taxi denial when next editing this test.

Both additions still touch five shared files each. Inserting both cards in the same place can still conflict. Agree on order first, give one editor the two shared paragraphs and revisit splitting the library if edits to different groups repeatedly collide.

## Verification

The [selector](../../scripts/verify.py) picks `atis` by name and maps Traffic to `traffic-recall` and `traffic-zoom`. A library-only edit selects 19 spec files, including `practice-home`, Taxi and Flight guards. Run the three dedicated specs separately. Inspect `npm run agent:verify -- --list` and [match the build to the tests](../testing.md#flight-preview).

- Eleven focused Vitest checks and six [selector tests](../../scripts/test_verify.py) passed. Separately, synthetic page views with query, fragment and extra data on all 23 paths confirmed 18 allowed results and five denials.
- The default build listed both previews as static. GET requests to all 22 Practice pages returned 20 successes and two 404s. Adding `?preview=1` to either closed URL still returned 404. The 19 library destinations exactly matched the enabled exercises. Eight Chromium cases passed across desktop and phone navigation, both guards, ATIS entry, Traffic keyboard replay and 200% text.
- With both switches on, 22 direct Practice requests returned 200. The library linked to 20 distinct destinations including KSQL and Taxi. The desktop navigation test, 320 px radio return at 200% text and [direct Flight guard](../../tests/flight-room.spec.ts) passed in Chromium. This used a sibling review build with matching registration sources. Both mixed flag settings and the rejected value `true` were checked at the two flag modules only.
