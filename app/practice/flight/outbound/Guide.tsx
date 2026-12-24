export function Guide({ departure }: { departure?: "home" | "pattern" }) {
  return <details className="rounded-lg border border-border px-3 text-sm leading-5">
    <summary className="min-h-11 cursor-pointer content-center py-2 font-medium text-[#acf2ff]">How to fly this model</summary>
    <div className="space-y-3 pb-4 text-text-dim">
      <p className="text-text">Fictional Trainer A in calm air. These settings illustrate the simulation only. They do not apply to any airplane.</p>
      <p>Use <b>Radio</b> to tune and check in. {departure
        ? "Call from the hold with your position and request. Listen for fresh instructions."
        : "Mark who a call was for. Expect other calls and a long wait."} Listen to the entire call before you act. Line up and wait never authorizes takeoff.</p>
      <p><b>At Bravo.</b> Check the clearance. Keep taxi speed below 4 m/s. In this model, try 30% until about 3.2 m/s and 10% to hold that speed.</p>
      <p>The ruler shows distance south or north of the 27 centerline. At about 20 m south, <b>Left to W</b> holds the rudder through the turn, then centers it. Choose idle and brake to a stop, release the brake and check the radio again.</p>
      <p><b>On the roll.</b> Check traffic, power and speed. Reject commands idle and braking. In the normal model at full power, rotation becomes possible at 30 m/s (58 kt). The indicators lag. Try holding <b>Full pull</b> from about 60 kt until 15 seconds aloft.</p>
      <p><b>Climbing west.</b> Release and set +21 trim. Watch altitude, climb rate and speed. {departure === "pattern"
        ? "Choose Climb assist on Card in the initial straight climb. Leave room to listen and reply before turning."
        : <>Start leveling just before 3,000 ft MSL with 50% and neutral trim. Check the trend again. {departure
          ? "Find Bridge on Chart and plan your next call."
          : "Use Chart to mark the bridge and look ahead to the dam."}</>}</p>
      <p><b>Turning.</b> Release the roll input at the bank you want. Bank persists. Roll out by hand or select <b>Level wings</b> to assist to zero bank. The assist never sets a heading. Manual roll or pause cancels it.</p>
      {!departure && <p><b>At the dam.</b> Use Card to brief. From level flight try 85% and a 23 mm pull. Transfer the pressure to trim +14. Anticipate 3,300 ft. Mark level-off and fly the recovery yourself. You can also discontinue and plan an early return.</p>}
      <p><b>Text steps.</b> For a hold, choose its duration and press once. Try 17 s for the full pull in this model. Check the actual aircraft response before continuing.</p>
      <p><b>Keys.</b> Focus a throttle, yoke or trim button on the control strip. Use fresh presses for settings. P pauses. On the ground hold B to brake or ← → to steer. On the roll, focus Full or Full pull and hold ↓ to pull through liftoff. In flight hold ↓ ↑ for small pitch changes, ← → for roll, A or D for fine roll, R for full pull. F selects full power, H 50%, C 85%, I idle. Z, X and T set trim to 0, +14 or +21.</p>
    </div>
  </details>;
}
