# A quiet instructor

**SEC-074 · Private simulation** · [Experience](../../../../docs/product/flight/experience.md) · [Workload study](../../../../docs/product/flight/anticipation.md) · [Event contract](../../../../docs/product/flight/contracts.md)

A student has missed a limit in a taxi instruction. Another wants to finish copying weather just as the working station calls. Preserve the choice to clarify, wait or end either exercise. This fictional study offers no flight credit. Script, assumptions and handling still need instructor review.

## Connect a seat

1. Start a fresh `startCoach` for each run or retry. Pass a small [observation](index.ts) for each committed tick or paused interaction. Supply a task only when its question, hint and comparison fit what the pilot has received. Change its ID when the evidence or question changes. Never pass a ledger, unheard replacement, pending caption or future event.
2. Place [Instructor](../../../../app/practice/flight/coach/Instructor.tsx) beside the host’s owner, pause and stop controls. Give it only `coachSeat` with the visible prompt, current options and ticket. Pass each explicit choice and its original ticket to `choose`. Keep the host in charge of radio transmission, checking, motion, pausing and accepting physical handoffs. Publish ownership only after acceptance.
3. Submit the pilot’s original text to `observe` once on commit. Use `call` for dialogue such as “say again” and unclear wording. An `attempt` means the pilot tried the task. Even a wrong attempt can support discussion. Neither type acknowledges a clearance, authorizes motion, infers understanding or supplies credit.
4. Review the student’s words before the comparison. Keep coach records separate from controller receipts. Each record has a run, branch, tick, local ordinal, task, actor and assistance level. The last 96 records are retained with an explicit omission count. A handoff names pitch and roll. The host keeps the original aircraft and radio history.

Independent is the default. Guided can ask, wait for an attempt and offer a hint. Only a deliberate second request reveals an example. Turning guidance off preserves the earlier intervention. A declined hint, a deferral or being unable to respond keeps the question aside until the learner revisits it or the task changes. Waiting never reveals another step.

Aircraft control takes priority over traffic, then the working radio, then editing. Any of the four suppresses optional prompts, removes the current hint and expires its ticket. The controller remains separate. The host can show the pilot’s own notes and actual incoming calls while the instructor stays quiet. In the cruise example, editing pauses the clock without transferring the yoke.

## Exercise the boundaries

- **West ramp.** The example crew received a real simulated Ground instruction at tick 472. Select Guided. Send “Runway 27 via Alpha, cross 18 at Alpha, Bravo, Skyhawk 734KT.” Choose Listen 30 s. At tick 968 Ground asks for the missing restriction. Decline, revisit and inspect the example. The ledger is still unacknowledged. Only a pilot repair such as “Hold short of 27, Skyhawk 734KT.” can resolve that omission. The later “stand by” addresses **743KT**, a different airplane. The brakes stay set.
- **Cruise.** Resume from tick 940 over the dam route with COM 1 on 122.450 and COM 2 monitoring 124.600. Save an incomplete note or defer. Next moment runs actual 50 ms steps to the next decision. The working call starts at 1001. At 1080 the controller’s traffic report and 29.92 arrive together. The pilot’s earlier copy remains unchanged. The exercise supplies a traffic resolution at 1340 and a second complete weather excerpt by 2000. No pilot report, visual acquisition or automatic retune is implied. At steady power the aircraft has traveled 4,500 m north in 100 s and consumed 0.50 L.
- **Vary the traffic exchange.** After receiving the traffic update, stop and choose this comparison. The same weather arrives on the same aircraft path for unchanged control inputs. The working station omits its update. Compare the unfinished note with the previous attempt. Continued monitoring, deferral or stopping can all leave the copy unfinished. Ask why without inferring motive.
- **Hand back control.** From cruise entry, opt into Center yoke. The shared cockpit interlock transfers pitch and roll to the assist at 941. It centers inputs without holding attitude. Only Take controls returns both axes, at 942 if selected immediately. Pull 0.5 s applies ten half-travel pitch inputs when all ten fit the excerpt. A pause or lag cannot take the yoke back for the pilot. At 2000, a final voluntary takeover can still use one 50 ms step, after which motion stays paused. The abbreviated bench holds other settings fixed.

## Check the shortcuts

Listen and Pull observe every committed tick and render the last frame. With a complete G1 readback from the start, request a hint at the first quiet tick, 949. Listen skips to 1549. The radio interruption at 968 removes the hint and expires the request even though 743KT’s message ended at 1035. At 1036 the instructor offers reflection again. Choosing Pull at cruise entry interrupts the instructor at the first input, 941, even though the display advances to 950.

Run `npm test -- lib/practice/flight/coach --maxWorkers=1`. With a local preview build, `npm run test:browser -- tests/flight-coach.spec.ts --workers=1` mounts the [isolated desk](../../../../tests/flight-fixture/coach.tsx) and captures desktop and narrow touch layouts. No route, voice, storage, live station or external service is used.
