# Reviewing a flight lesson

The review page lives at `/practice/flight`. Set `SECTOR_FLIGHT_PREVIEW=1` for both the build and browser run. Leave it unset to verify the 404. The taxi switch is independent. No navigation item, URL parameter or stored preference selects a flight lesson.

```sh
SECTOR_FLIGHT_PREVIEW=1 npm run build
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-room.spec.ts --workers=1
```

## Register a lesson

[Radio.tsx](../../app/practice/flight/Radio.tsx) selects one local `FlightLesson<World, Command, DueEvent, Seat>` at the client boundary. Keep a different selection in its own build or test entry. [FlightRoom](../../app/practice/flight/FlightRoom.tsx) owns timing and disposal. Pass a paused [session](../../lib/practice/flight/session/index.ts) factory and a pure `observe` projection that returns only facts the pilot can see or hear. Keep pending events and unheard transmissions out of every view, including accessible text.

- Register `view`, `panel`, `radio`, `coach` and `voice` independently in `slots`. Use a module-level `lazy(() => import("./Editor"))` for optional components. Each has a loading state and an unavailable fallback. Keep module initialization free of side effects.
- Call `edit()` to pause for a draft. `cancel()` closes editing and leaves time paused. For **Discard and resume**, clear the draft and call `resume()`. For **Send and resume**, call `send(command)` once. A true result means queued. Clear the draft only after observing the committed turn. Hiding or losing focus before the next step cancels uncommitted input.
- Render from the supplied seat and tick. Use the supplied abort signal to release inputs, listeners and pending work when that turn ends. Clean up on unmount too. The clock pauses on blur, hide or lag. No background time is applied on resume.
- **Stop** freezes submitted turns and opens `review` with read-only history and the count of omitted events. It has no command channel. **Restart** and **All practice** ask before discarding. Restart creates a fresh run. Leaving the page clears the session.

## Mount a component privately

The [example entry](example.tsx) renders a sample lesson in `#fixture`. Its [editor](Editor.tsx) loads independently of a deliberately missing coach. A component test can also render just one adapter. Supply a local test entry path to [mountFlight](mount.ts) in Playwright, as in [the room test](../flight-room.spec.ts).

The helper bundles the test entry in memory with the Vite installation used by Vitest. Playwright intercepts one request for the existing Practice page in this tab, retains its styles and fonts, and substitutes an empty document before injecting the bundle. No fixture is served by Next. Exercise real route navigation separately. Keep test inputs synthetic and block service requests.
