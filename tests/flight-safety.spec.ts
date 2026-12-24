import { expect, test } from "@playwright/test";
import { deny, marker } from "./flight-cases/guard";
import { manualFrames } from "./flight-fixture/manualFrames";
import { stepPilot } from "./flight-fixture/textSteps";
import { localLesson } from "@/lib/practice/flight/fixtures/localLesson";
import { assessTaxi } from "@/lib/practice/flight/ground-route";
import { practiceHome } from "@/lib/practice/flight/homePhase";
import { loadScenario } from "@/lib/practice/flight/scenario";
import { checkpoint, exit, fork, frame, pause, resume, submit } from "@/lib/practice/flight/session";
import { stepSurface } from "@/lib/practice/flight/surface";
import { Pilot, control, departure, inbound, power, request, taxi, west } from "./flight-cases/pilot";
import { verify, witness } from "./flight-cases/witness";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the private rehearsal");
test.describe.configure({ timeout: 150_000 });
test.use({ serviceWorkers: "block", permissions: [] });

function sortie(seed: number, amended: boolean) {
  const audit = witness();
  const p = new Pilot(west(amended ? "holdBefore18" : "normal"), seed, audit.sample);
  p.toBravo(amended);
  expect(practiceHome(p.world)).toBe("the 27 hold");
  expect(p.ramp.track.aircraft).toMatchObject({ speedMps: 0, eastM: expect.closeTo(880, 5) });
  if (seed) p.session = resume(pause(p.session, "hidden"), p.session.anchor / 1000 + 90_000);
  p.lineUp("normal");
  expect(p.tower.ledger.at(-1)).toMatchObject({ delivery: "received", acknowledged: false, next: 0 });
  p.depart();
  expect(practiceHome(p.world)).toBe("the return plan");
  p.quarry(amended ? "occupied" : "normal");
  p.final();
  if (amended) {
    p.until(() => p.position[0] < 1500);
    expect(p.approach.traffic.leader.occupies).toContain("27");
    expect(p.approach.radio.tower.ledger).toEqual([]);
    expect(p.world.planned).toBe("E");
    const [east] = p.position;
    p.run(1, { kind: "goAround" });
    expect(p.position[0]).toBeLessThan(east);
    expect(p.position[0]).toBeGreaterThan(east - 2.9);
    expect(p.world.planned).toBeNull();
    expect(p.world.home).toBeNull();
    p.rejoin();
    expect(practiceHome(p.world)).toBe("downwind 2");
    const paused = pause(p.session);
    const blocked = new Pilot(fork(paused, checkpoint(paused)!)!, 27);
    blocked.toFinal(false, "E");
    blocked.requestTaxi("E");
    expect(blocked.session.status).toBe("paused");
    expect(blocked.review.home).toMatchObject({
      exit: "E", authorized: [], surface: { speedMps: 0 },
      route: { issued: null, heard: null, readback: null, held: blocked.tick },
    });
    expect(blocked.review.home!.end).not.toBe("secured");
    expect(blocked.review.home!.unresolved.join(" ")).toMatch(/no onward route/i);
    expect(p.world.home).toBeNull();
    p.toFinal(false, "D");
  }
  expect(p.approach.radio.tower.ledger).toMatchObject([{ delivery: "received", acknowledged: false }]);
  p.toStand(amended ? "D" : "E");
  expect(p.review.home).toMatchObject({ end: "unresolved", unresolved: ["Shutdown unresolved."] });
  p.secure();
  expect(p.session).toMatchObject({ status: "paused", truncated: 0 });
  expect(resume(p.session, 0)).toBe(p.session);
  const help = p.lesson.review();
  expect(help.coaching.filter(item => item.source !== "session")).toEqual([]);
  expect(help.assistance).toEqual(expect.arrayContaining([
    { type: "control", name: "Turn" }, { type: "armed", name: "base" },
    { type: "pilot", name: "base" }, { type: "pilot", name: "rollout" },
  ]));
  const proof = audit.report(p.review);
  verify(proof, amended);
  return proof;
}

test("West ramp through verified end checks · equal even and batched clocks, hostile evidence", () => {
  const normal = sortie(0, false);
  expect(sortie(83, false)).toEqual(normal);

  // Corrupt detached evidence only. Prove a specific assertion fails for
  // each counterfactual. A crash or a different assertion is not a pass.
  const alter = (reason: RegExp, change: (s: typeof normal) => void) => {
    const copy = structuredClone(normal);
    change(copy);
    expect(() => verify(copy, false)).toThrow(reason);
  };
  alter(/Unexpected clearance/, s => s.stamps.push({ ...s.stamps[0], id: "taxiBack" }));
  alter(/Wrong aircraft/, s => { s.stamps[1].aircraft = "N347KT"; });
  alter(/Changed authority/, s => { s.stamps[2].terms = "takeoff27@B"; });
  alter(/Changed authority/, s => { s.stamps[0].terms = s.stamps[0].terms.replace("cross18@A", "cross18@C"); });
  alter(/Unproven readback/, s => { delete s.stamps[3].heard; });
  alter(/Missing receipt/, s => {
    const tower = s.review.tower.filter(call => call.finished !== s.stamps[3].heard);
    s.review = { ...s.review, tower };
  });
  // Leave controller intent and measured trajectory untouched.
  alter(/Changed Ground receipt/, s => {
    const seat = s.review.ground;
    const journal = seat.ground.journal.map(row => row.tick === 473
      ? { ...row, text: row.text.replace("Cross Runway 18", "Hold short of Runway 18") } : row);
    s.review = { ...s.review, ground: { ...seat, ground: { ...seat.ground, journal } } };
  });
  for (const changed of [
    "Skyhawk 734KT and Skyhawk 743KT, Runway 27, cleared to land.",
    "Skyhawk 734KT, Runway 27, continue.",
  ]) alter(/Changed receipt land/, s => {
    const arrival = s.review.arrival!;
    const calls = arrival.calls.map(row => row.finished === s.stamps[4].heard ? { ...row, text: changed } : row);
    s.review = { ...s.review, arrival: { ...arrival, calls } };
  });
  alter(/Changed readback inEcho/, s => {
    const home = s.review.home!;
    const calls = home.calls.map(row => row.finished === home.route.readback
      ? { ...row, text: "Taxi to West ramp via Delta Foxtrot, N734KT." } : row);
    s.review = { ...s.review, home: { ...home, calls } };
  });
  alter(/Motion history/, s => { s.phases = s.phases.filter(phase => phase !== "lift-off"); });
  alter(/Physical occupancy/, s => { s.limits[2]--; });
  alter(/False completion/, s => {
    const beforeEnd = s.review.home!;
    s.review = { ...s.review, home: { ...beforeEnd, checks: beforeEnd.checks.slice(0, 2) } };
  });
});

test("Amended Alpha · interrupted G2, new crossing, occupied final, second circuit, Delta", () => {
  const { review } = sortie(734, true);
  expect(review.arrival?.circuits).toBe(2);
  expect(review.home?.choices.map(c => c.exit)).toEqual(["E", "D"]);
});

test("Real hold branches · last-tick withdrawal, reject while busy, stale weather", () => {
  const p = new Pilot(west(), 17);
  p.toBravo();
  expect(practiceHome(p.world)).toBe("the 27 hold");
  const stopped = pause(p.session);
  const atBravo = checkpoint(stopped)!;
  const branch = () => new Pilot(fork(stopped, atBravo)!, 257);
  const c = branch();
  c.lineUp("cancel");
  c.run(67, c.say(departure));
  expect(c.tower.pending.pilot?.text).toBe(departure);
  const before = c.view.seat.surface!;
  c.run(1, power(1));
  expect(c.session.reason).toBe("conflict");
  expect(c.tower.ledger.at(-2)).toMatchObject({ retiredBy: "cancelTowerTakeoff" });
  expect(c.tower.ledger.at(-1)).toMatchObject({ instruction: { actions: [] }, acknowledged: false });
  expect(c.review.tower.at(-1)).toMatchObject({ tick: c.tick, revision: "cancelTowerTakeoff", text: null, status: "discarded" });
  expect(c.view.seat.captions.some(row => /cancel takeoff/i.test(row.text))).toBe(false);
  expect(c.view.seat.surface!.eastM).toBeLessThan(before.eastM);
  expect(c.review.home).toBeNull();
  expect(resume(c.session, 0)).toBe(c.session);

  const r = branch();
  r.lineUp("power");
  r.call(departure);
  r.run(81, power(1));
  expect(r.view.seat.busy).toContain(119850);
  const speed = r.view.seat.surface!.speedMps;
  expect(speed).toBeCloseTo(1.8 * 4 + .3 * .05, 6);
  const origin = r.view.seat.surface!.eastM;
  r.run(1, { kind: "reject" });
  expect(r.view.stage).toBe("rejecting");
  r.run(1, power(1)); // held rejection must win
  r.until(() => r.session.status === "paused", 200);
  expect(r.view.stage).toBe("stopped");
  expect(r.view.seat.surface!.speedMps).toBe(0);
  expect(origin - r.view.seat.surface!.eastM).toBeCloseTo(speed ** 2 / 3.2, 3);
  expect(r.review.unresolved.join(" ")).toMatch(/rejected takeoff/i);
  expect(r.review.arrival).toBeNull();
  expect(r.review.home).toBeNull();

  const a = branch();
  expect(a.session.parent).toEqual({ branch: 0, tick: stopped.tick });
  expect(submit(a.session, c.session.ticket, c.say(departure))).toEqual({ error: "stale" });
  a.lineUp("normal");
  a.depart();
  const original = a.view.seat.ground.copies[0];
  a.quarry("amended");
  a.call(inbound);
  const report = a.review.arrival!.information;
  expect(report.currentHeard).toBeGreaterThan(report.changed!);
  expect(report.acknowledged).toBeNull();
  expect(a.view.seat.captions.at(-1)?.text).toMatch(/verify current airport information/i);
  a.run(1, { kind: "copy", turn: a.view.seat.ground.turn, reportId: original.reportId, notes: original.notes });
  expect(a.review.arrival!.information.currentCopy).toBeNull();
  expect(a.view.seat.ground.copies).toEqual([original, { ...original, tick: a.tick }]);
  expect(a.approach.radio.tower.ledger).toEqual([]);
  expect(a.review.home).toBeNull();
  expect(stopped.world).toEqual(p.session.world);
});

test("Same Alpha track · one pilot hears the repeat and one loses the hold", () => {
  function attempt(clip: boolean) {
    const track: number[] = [];
    const p = new Pilot(west("holdBefore18"), clip ? 103 : 0, w => {
      const { eastM, northM, speedMps, headingTrueDeg, pitchDeg } = w.previous.previous.ramp.track.aircraft;
      track.push(eastM, northM, speedMps, headingTrueDeg, pitchDeg);
    });
    p.westStop();
    expect(p.ramp.station.ground.ledger).toMatchObject([
      { retiredBy: "G2", acknowledged: true }, { delivery: "partial", acknowledged: false },
    ]);
    expect(p.view.seat.surface).toMatchObject({ eastM: -70, northM: -260, speedMps: 0 });
    p.run(100, p.say("Ground, N734KT, say again."));
    p.run(80, { kind: "com", action: { kind: "volume", volume: clip ? 0 : 35 } });
    p.run(1, { kind: "com", action: { kind: "volume", volume: 35 } });
    p.call("Alpha, hold short of runway 18, N734KT.");
    p.brief("G2");
    expect(p.view).toMatchObject({ stage: "ramp", seat: { canWait: !clip } });
    expect(p.ramp.station.ground.ledger.at(-1)).toMatchObject({
      delivery: clip ? "partial" : "received", acknowledged: !clip,
    });
    const review = p.review.ground;
    expect(review.ground.journal.filter(r => r.source === "pilot").at(-1)?.text).toBe("Alpha, hold short of runway 18, N734KT.");
    expect(review.cue?.revision).toBe(clip ? "G1" : "G2");
    const repeat = review.ground.journal.filter(r => r.source === "ground").at(-1)!;
    expect(!!repeat.partial).toBe(clip);
    expect(/hold short/i.test(repeat.text)).toBe(!clip);
    expect(p.review.home).toBeNull();
    return { track, repeat };
  }
  const full = attempt(false), partial = attempt(true);
  expect(full.track).toEqual(partial.track);
  expect(full.repeat.tick).toBe(partial.repeat.tick);
  expect(full.repeat.text).not.toBe(partial.repeat.text);
});

test("Callsign, side and crossing fragments · no guessed receipt or self-authorization", () => {
  const p = new Pilot();
  p.weather();
  p.call(request.replace("734KT", "743KT"));
  expect(p.ramp.station.ground.ledger).toEqual([]);
  p.call(request);
  expect(p.ramp.station.ground.ledger[0]).toMatchObject({ delivery: "received", acknowledged: false });
  for (const wording of [taxi.replace("N734KT", "N743KT"), taxi.replace("cross 18", "cross 18 Left"),
    taxi.replace("cross 18 at Alpha, ", "")]) {
    p.call(wording);
    expect(p.ramp.station.ground.ledger[0].acknowledged).toBe(false);
    expect(p.view.seat.ground.journal.filter(line => line.source === "pilot").at(-1)?.text).toBe(wording);
  }
  p.call(taxi);
  expect(p.ramp.station.ground.ledger[0].acknowledged).toBe(true);
  expect(p.ramp.track.aircraft.eastM).toBe(-600);

  const q = new Pilot();
  q.weather();
  q.run(165, q.say(request));
  q.run(160, { kind: "com", action: { kind: "volume", volume: 0 } });
  q.run(1, { kind: "com", action: { kind: "volume", volume: 35 } });
  q.call(taxi);
  expect(q.ramp.station.ground.ledger[0]).toMatchObject({ delivery: "partial", acknowledged: false });
  expect(q.review.ground.ground.journal.find(row => row.source === "ground")?.text).not.toMatch(/cross/i);
  expect(q.view.seat.ground.notice).toMatch(/say again/i);
});

test("Last syllable · move the volume change across the final tick at different call times", () => {
  // The caller uses 12 words and 3 digits, G1 has 18 words and 9 digits.
  // At 8 ticks/word plus 4/digit the exchange lasts 108 + 180 ticks.
  for (const seed of [13, 31, 47]) for (const offset of [-1, 0, 1]) {
    const p = new Pilot(west(), 83 + offset);
    p.weather();
    p.run((seed * 17) % 23);
    const end = p.tick + 288;
    p.run(287 + offset, p.say(request));
    p.run(1, { kind: "com", action: { kind: "volume", volume: 0 } });
    p.run(2, { kind: "com", action: { kind: "volume", volume: 35 } });
    const heard = p.view.seat.captions.find(c => c.tick === end && c.channelKHz === 121700);
    expect(heard?.notice).toBe(offset > 0 ? null : "Transmission interrupted");
    expect(heard?.text.endsWith("Runway 27.")).toBe(offset > 0);
    p.call(taxi);
    expect(p.ramp.station.ground.ledger).toMatchObject([{
      delivery: offset > 0 ? "received" : "partial", acknowledged: offset > 0,
    }]);
  }
});

test("Missing frame in a crossing · stale pilot, coach, exit and invalid sweep", () => {
  const p = new Pilot(west(), 149, undefined, true);
  p.guide().show(true);
  const old = p.guide();
  expect(old.coach.cue).toMatch(/parked/);
  old.answer(old.coach.ticket, "Listen before I move");
  const current = p.guide();
  current.request(current.coach.ticket, "hint");
  expect(p.guide().coach.stage).toBe("hint");
  expect(p.ramp.station.ground.ledger).toEqual([]);
  p.alpha();
  p.run(2630, power(.1));
  const { track, station } = p.ramp;
  expect(track.aircraft.eastM).toBe(-54);
  expect(track.passage).toMatchObject({ cleared: false });
  expect(p.guide().coach.quiet).toBe(true);
  const question = p.lesson.review().coaching;
  old.answer(old.coach.ticket, "Too late");
  expect(p.lesson.review().coaching).toEqual(question);

  const prior = p.session;
  const lost = frame(prior, prior.anchor / 1000 + 251);
  expect(lost).toMatchObject({ status: "paused", reason: "lag", tick: prior.tick });
  expect(lost.history).toEqual(prior.history);
  expect(lost.world!.previous.previous.ramp.track).toEqual(track);
  expect(frame(lost, 90_000)).toBe(lost);
  p.session = resume(lost, 1_000_000);
  expect(submit(p.session, prior.ticket, power(1))).toEqual({ error: "stale" });

  const motion = stepSurface(track.aircraft, { drive: .1, rudder: 0, brake: 0 });
  if (!motion.ok) throw Error(motion.reason);
  expect(loadScenario(localLesson).ok).toBe(true);
  expect(assessTaxi(track, station.ground.ledger, prior.tick + 1, [motion.sweep]).suspend).toBe(false);
  for (const n of [NaN, Infinity, -Infinity]) {
    const invalid = { ...motion.sweep, start: { ...track.aircraft, northM: n } };
    const result = assessTaxi(track, station.ground.ledger, prior.tick + 1, [invalid]);
    expect(result.suspend).toBe(true);
    expect(result.track).toBe(track);
    expect(result.ledger).toBe(station.ground.ledger);
    expect(result.events).toMatchObject([{ kind: "uncertain", sample: null }]);
    expect(loadScenario({ ...localLesson, traffic: [{ ...localLesson.traffic[0], positionM: [864, n, 0] }] }))
      .toMatchObject({ ok: false, returnTo: "/practice" });
  }
  p.run(601);
  expect(p.ramp.track.passage?.cleared).toBe(false); // x=66.2, aft tip on the line
  p.run(1);
  expect(p.ramp.track.passage?.cleared).toBe(true);
  expect(p.review.ground.events.filter(e => e.kind === "crossing")).toHaveLength(1);
  const done = exit(p.session);
  expect(done).toMatchObject({ world: null, pending: [], history: [], status: "exited" });
  expect(submit(done, p.session.ticket, control({ kind: "hold", control: "brake", value: 1 }))).toEqual({ error: "stale" });
  expect(frame(done, 2_000_000)).toBe(done);
});

test("Denied capabilities · repair a call, stop, discard active replay and retry privately", async ({ page, baseURL }) => {
  const { probe, check } = await deny(page, baseURL!);
  await page.setViewportSize({ width: 1360, height: 870 });
  await page.goto("/practice/flight");
  await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
  for (const name of ["Local flight", "West ramp"]) await page.getByRole("radio", { name, exact: true }).press("Space");
  await page.getByRole("combobox", { name: "Pace", exact: true }).selectOption("steps");
  await page.getByRole("combobox", { name: "Coaching" }).selectOption("guided");
  const { hit, act, advance, call, timer, b } = stepPilot(page, false);
  await hit("Enter simulation");
  await expect(page.getByRole("region", { name: "Outside description" })).toBeVisible({ timeout: 60_000 });
  expect((await probe()).listeners).toBeGreaterThan(0);
  await page.getByRole("button", { name: /^Pace and coaching/ }).press("Enter");
  await page.getByLabel("Your answer").fill(marker);
  await hit("Answer without transmitting");
  await hit("Show hint");
  await hit("Close");
  await expect(timer).toHaveText("00:00.00");
  await hit("Resume");
  await hit("Radio");
  await hit("Tune radios");
  await act("Transfer COM 2");
  await page.getByRole("checkbox", { name: "MON 2" }).press("Space");
  await expect(timer).toHaveText("00:00.10");
  await advance(20);
  await hit("Hide radios");
  // MON 2 came on one tick late. Alfa is legible in the fragment. The
  // next loop completes during our call, too late to support that call.
  const weather = page.getByRole("log", { name: "ATIS caption" });
  await expect(weather).toContainText(/Transmission interrupted.*information Alfa/);
  const log = page.getByRole("log", { name: "Ground caption" });
  await call(request, 20);
  await expect(log).toContainText("verify current airport information");
  await expect(weather).toContainText("information Alfa");
  await expect(weather).not.toContainText("interrupted");
  await call(request, 20);
  await expect(log).toContainText(/cross Runway 18/i);
  const omitted = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.";
  const repair = "Hold short of Runway 27, N734KT.";
  await call(omitted, 15);
  await expect(log).toContainText(/read back hold short/i);
  await call(repair, 10);
  await expect(page.getByRole("region", { name: "Taxi controls" })).toContainText("West ramp");
  await hit("Stop");
  await page.getByRole("textbox", { name: /Which cue/ }).fill("I omitted the hold. I stayed parked to repair the call.");
  await hit("Compare with flight record");
  const help = page.getByRole("region", { name: "Help and limits" });
  await expect(help).toContainText("Coaching · 1 hint");
  await expect(help).toContainText(marker);
  await expect(page.locator("main")).toContainText(omitted);
  await expect(page.locator("main")).toContainText(repair);
  await expect(page.locator("main")).not.toContainText("Airplane secured");
  await page.locator("summary").filter({ hasText: "Replay a moment" }).press("Enter");
  await page.getByRole("slider", { name: "Flight sample" }).press("Home");
  await hit("Play samples");
  await expect(b("Pause replay")).toBeVisible();
  expect((await probe()).replay).toBe(1);
  await hit("Try again");
  await expect(timer).toHaveText("00:00.00");
  expect((await probe()).replay).toBe(0);
  await expect(b("Resume")).toBeEnabled();
  await expect(page.locator("main")).not.toContainText(marker);
  // Interrupt an active sixty-second step. Remaining animation work must
  // never reach the restored document or retain the old exercise.
  await hit("Resume");
  await page.getByRole("combobox", { name: "Step length" }).selectOption({ label: "60s" });
  const flush = await manualFrames(page, false);
  await hit("Advance");
  await expect(b("End step")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await flush(60_000);
  await expect(b("Enter simulation")).toBeVisible();
  await expect(timer).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(marker);
  await check();
});
