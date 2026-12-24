# Trainer A input

[Control binding](../../../../app/practice/flight/ControlInput.tsx) · [Isolated bench](../../../../tests/flight-fixture/input.tsx) · [Flight deck](../../../../docs/product/flight/flight-deck.md)

A single `useControlInput({active, signal, send, pause})` owns the pilot's current seat. Enable it only after explicit handoff. Give it a signal that lasts until the pilot loses control. End the session's holds when aborting, editing, opening a modal, pausing or leaving. A host interruption clears pending actions and immediately centers spring controls without spending a tick. The adapter drops local captures. Only an explicit return can arm it again.

- Give a named button `button(action, shortcuts)` and keep shortcuts local to its focus. Hold Space or Enter on a spring. Activation without a hold sends a press and release in order. Preserve pinch zoom on physical targets. Give the pilot a separate, always reachable **Pause**.
- At the first visible hit on a shared surface call `pointer(event, actions, projection)`. For a drag, supply `projection.drag` to return new values for those same controls in the same order. For a switch, supply `projection.sameTarget` to repeat the pick at release. A pointer can take both yoke axes together. A second contact may brake, steer or look independently.
- Accept each `ControlFrame` atomically, only while running. Return false on refusal so the adapter can pause. Record commands in order with the host's run and tick. Never merge a starter release into the next press, even within one tick. `neutral` releases springs. Retain trim, throttle, flap selection and other latches. `reset-view` releases Look alone. Apply interlocks and assist ownership in the model.
- No key map, control state or browser listener is installed on another route. No microphone, hardware enumeration or device identifiers enter a command.

## Private checks

Run `npm test -- lib/practice/flight/input` and, after a local build, `npm run test:browser -- tests/flight-input.spec.ts --workers=1`. The [private mount](../../../../tests/flight-fixture/README.md) works with either flight gate.

**Take controls** puts focus on **Pause**. Tab order is Steer left, Brake, Steer right, Look left, Reset view, Look right, Yoke, Trim down, Trim up, Battery, Start, Neutral, Callsign, Key guide. Typing pauses. The guide has a Close guide button. After interruption use **Resume**.

At 320 px hold Brake, Look left and Steer right. Lift Look, then Steer. Verify the brake remains fully applied. Cancel a fresh pair of contacts and check for a paused seat with centered axes, unchanged battery and unchanged trim. A tap starting on Battery and ending over Start on the shared surface must operate neither. The bench tests routing only. The displayed controls have no engine, motion or radio authority.
