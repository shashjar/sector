export const briefPrompts = {
  objective: { title: "Objective", ask: "Which skill are you practicing? What would a controlled result look like?" },
  clearing: { title: "Clearing checks", ask: "How will you and your instructor check the area, traffic, altitude and escape options?" },
  entry: { title: "Entry", ask: "Describe the starting attitude, configuration and targets. Where will you verify them for this airplane?" },
  outside: { title: "Outside references", ask: "What should you see outside? Which references show your attitude and path?" },
  scan: { title: "Instrument scan", ask: "Which instruments will you cross-check? What trend would concern you?" },
  recovery: { title: "Recovery", ask: "When does the exercise end? How would you return to the agreed flight condition?" },
  errors: { title: "Common errors", ask: "What could go wrong, and which early cue would help you catch it?" },
};

export type BriefKey = keyof typeof briefPrompts;
export const briefKeys = Object.keys(briefPrompts) as BriefKey[];

const manuals = "https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation";
export const handbookIndex = "https://www.faa.gov/regulations_policies/handbooks_manuals/aviation";
const afh = (chapter: number, page: number, topic: string) => ({
  book: "Airplane Flying Handbook", edition: "FAA-H-8083-3C", chapter, topic,
  url: manuals + "/airplane_handbook/" + String(chapter + 1).padStart(2, "0") + "_afh_ch" + chapter + ".pdf#page=" + page,
});
const ifh = (chapter: number, page: number, topic: string) => ({
  book: "Instrument Flying Handbook", edition: "FAA-H-8083-15B", chapter, topic,
  url: manuals + "/FAA-H-8083-15B.pdf#page=" + page,
});

export type ManeuverId = "climb" | "descent" | "steep" | "slow" | "power-off" | "power-on"
  | "rectangle" | "s-turns" | "point" | "instruments";

export type Maneuver = {
  id: ManeuverId;
  title: string;
  family: "Flight path" | "Low speed" | "Ground reference" | "Instruments";
  focus: string;
  manual: string;
  sources: ReturnType<typeof afh>[];
  brief: Record<BriefKey, string>;
  scene: string;
  change: string;
  expected: string;
  recognition: string;
  correction: string;
};

const groundChecks = "Consider obstacles, other traffic, people on the ground, wind and forced landing options. Agree on a safe practice area, altitude and maximum bank.";
const stallChecks = "Brief a safe practice area and recovery altitude, verify the airplane is approved for the exercise and agree on who takes control. Clear for traffic before and during the exercise.";
const stallRecovery = "For this cue-recognition exercise, the first warning ends the approach to a stall. Reducing angle of attack has priority. Review the complete recovery in the airplane manual with your instructor.";
const stallSource = afh(5, 15, "Stall recognition and recovery");

// These are questions and discussion points for chair-flying. Practice targets
// and aircraft procedures are deliberately left to the instructor and manual.
export const maneuvers: Maneuver[] = [
  {
    id: "climb", family: "Flight path", title: "Straight climb",
    focus: "Hold a steady climb and anticipate level-off.",
    manual: "Climb profile, target airspeed, power and engine limits",
    sources: [afh(3, 19, "Establishing a climb")],
    brief: {
      objective: "Describe a coordinated climb on the planned heading at the chosen airspeed, followed by a smooth return to level flight.",
      clearing: "Check traffic and airspace ahead and above. Plan how to look past a raised nose and identify the altitude where the climb ends.",
      entry: "Start from stable flight. Identify the climb profile in the manual and describe how the pitch and power changes fit together.",
      outside: "Use the nose and wingtips against the horizon. A distant reference helps detect a heading change.",
      scan: "Compare the sight picture with airspeed, heading, coordination and altitude trend. Include engine instruments in the scan.",
      recovery: "Anticipate the level-off using the climb rate. Discuss the transition to level attitude, acceleration, cruise power and trim.",
      errors: "Chasing indicated speed can set up pitch oscillations. A drifting heading or off-center ball may signal poor coordination.",
    },
    scene: "The climb has settled at the briefed power and airspeed. Your heading is steady in smooth air.",
    change: "The nose sits higher against the horizon. Airspeed is now decreasing, though power is unchanged.",
    expected: "A steady nose position and wings-level sight picture, with the indicated speed near your target and altitude increasing.",
    recognition: "The higher nose and continuing speed loss together suggest too much pitch for the available power.",
    correction: "Describe a smooth return toward the planned climb attitude. Cross-check power, coordination and the airspeed trend before adjusting trim.",
  },
  {
    id: "descent", family: "Flight path", title: "Cruise descent",
    focus: "Manage airspeed and arrive level at the target.",
    manual: "Descent power, airspeed, configuration and engine limits",
    sources: [afh(3, 20, "Descents and descending turns")],
    brief: {
      objective: "Describe a stable, partial-power descent and an unhurried transition back to level flight.",
      clearing: "Check the area ahead and below, including traffic, terrain and airspace. Agree on a lower limit and a level-off altitude.",
      entry: "Start from stable cruise. Use the airplane manual to brief how power and attitude will change together for the planned descent.",
      outside: "Use the horizon and a distant point ahead to notice pitch or heading changes. Keep scanning for traffic below.",
      scan: "Compare airspeed and altitude with the vertical speed trend, heading, power and engine indications.",
      recovery: "Lead the level-off according to the descent rate. Coordinate attitude and power for level flight, check airspeed and then review trim.",
      errors: "Airspeed can build in a descent. Waiting for the exact altitude before starting to level off can carry you below it.",
    },
    scene: "You are established in a steady descent toward the altitude you agreed on with your instructor.",
    change: "The target altitude is close. The altimeter is still unwinding at the original rate and the descent attitude has not changed.",
    expected: "As the airplane levels, the nose approaches the level-flight picture and the rate of descent diminishes.",
    recognition: "The altitude remaining is shrinking while the rate has stayed steady. A late transition risks an undershoot.",
    correction: "Talk through a smooth transition toward level attitude with the planned power change. Verify that the descent stops and airspeed stabilizes.",
  },
  {
    id: "steep", family: "Flight path", title: "Steep turns",
    focus: "Balance bank, altitude and the lookout.",
    manual: "Entry airspeed, loading limits and planned bank",
    sources: [afh(10, 1, "Steep turns")],
    brief: {
      objective: "Describe a coordinated turn with a stable bank, altitude and speed, ending on the selected heading.",
      clearing: "Check traffic throughout the intended turn. Brief entry altitude, bank limits and conditions for an early rollout.",
      entry: "Identify the recommended entry speed. Discuss coordinated roll-in and how lift and power requirements change as bank increases.",
      outside: "Compare the nose and wings with the horizon. Identify a distant rollout reference before entering.",
      scan: "Include altitude, bank, airspeed and coordination. Return to outside attitude and traffic references frequently.",
      recovery: "Anticipate the target heading. Explain how to level the wings smoothly, relax the extra pressure and restore straight-and-level power and trim.",
      errors: "Watch for a tightening bank, a sinking nose, altitude loss or fixation on one instrument.",
    },
    scene: "Halfway through the turn, you have been holding altitude with a steady sight picture.",
    change: "Bank steepens beyond the plan. The nose drops well below its earlier picture, altitude falls and airspeed increases.",
    expected: "A consistent nose-to-horizon relationship, steady bank and little change in altitude or airspeed.",
    recognition: "The bank and pitch changes agree with the accelerating descent. Pulling harder in the steep bank can increase the load.",
    correction: "For this excessive nose-low deviation, discuss reducing bank with coordinated controls before restoring pitch. Check the descent has stopped and review when to discontinue.",
  },
  {
    id: "slow", family: "Low speed", title: "Slow flight",
    focus: "Recognize changing control feel and energy.",
    manual: "Training configuration, speed cues and configuration limits",
    sources: [afh(5, 9, "Maneuvering in slow flight"), stallSource],
    brief: {
      objective: "Describe coordinated low-speed flight without activating a stall warning. Explain how the controls feel different from cruise.",
      clearing: "Choose a clear practice area with your instructor. Agree on recovery altitude, traffic scan and what would end the exercise.",
      entry: "Discuss the planned deceleration in level flight, the approved configuration sequence and the expected changes in pitch, power and trim.",
      outside: "Relate nose position to the horizon and check for yaw. Discuss how a higher nose can narrow the view ahead.",
      scan: "Check airspeed trend, altitude, coordination and power. Stay alert to warnings and changes in control response.",
      recovery: "Describe restoring normal flight with coordinated pitch and power changes. Verify configuration changes and limits in the manual.",
      errors: "Too much back pressure can erode the speed margin quickly. Fixation on airspeed can hide a heading or altitude change.",
    },
    scene: "You are level in slow flight, coordinated, at the speed agreed on with your instructor. There is no stall warning.",
    change: "After a small pitch increase the airplane is slowing further. Control response feels softer and power is unchanged.",
    expected: "A steady attitude, airspeed and altitude with coordinated flight and no warning.",
    recognition: "The speed is still falling. At this low speed, increased angle of attack can add drag and make the loss of speed continue.",
    correction: "Explain how reducing angle of attack and adjusting power can arrest the trend. If a stall warning appears, address it promptly using the airplane’s recovery procedure.",
  },
  {
    id: "power-off", family: "Low speed", title: "Power-off stall cues",
    focus: "Recognize an approaching stall in a descent.",
    manual: "Approved practice configuration, warnings and stall recovery procedure",
    sources: [afh(5, 17, "Power-off stalls"), stallSource],
    brief: {
      objective: "Recognize an approaching stall in a simulated approach at practice altitude. This rehearsal stops at the first warning.",
      clearing: stallChecks,
      entry: "Brief the approved approach configuration and the simulated descent. Identify the agreed warning cue and the instructor’s intervention point.",
      outside: "Notice changes in the nose-to-horizon picture and any yaw. A stall is possible even with the nose below the horizon.",
      scan: "Relate airspeed trend and coordination to changing control feel, warning indications and available altitude.",
      recovery: stallRecovery,
      errors: "Waiting for a particular airspeed or trying to hold altitude at the expense of angle of attack can delay recovery.",
    },
    scene: "At practice altitude, your instructor has set up an approach-like descent. You are discussing what happens when a pilot tries to stretch a glide.",
    change: "Back pressure increases. The airspeed falls and the stall warning begins even though the nose is near the horizon.",
    expected: "A controlled descent with airspeed, attitude and coordination consistent with the brief.",
    recognition: "The warning and deceleration signal a shrinking margin to the critical angle of attack. A level-looking nose does not rule out a stall.",
    correction: "At the agreed cue, explain the priority of reducing angle of attack. Walk through the manufacturer’s recovery with your instructor and explain how to avoid a second stall.",
  },
  {
    id: "power-on", family: "Low speed", title: "Power-on stall cues",
    focus: "Notice warning signs during a simulated climb.",
    manual: "Approved climb simulation, power setting, warnings and stall recovery procedure",
    sources: [afh(5, 18, "Power-on stalls"), stallSource],
    brief: {
      objective: "Recognize the approach to a stall in a simulated departure at practice altitude. The rehearsal ends at the first warning.",
      clearing: stallChecks,
      entry: "Identify the approved departure configuration and power for the exercise. Discuss pitch changes, yaw and the planned recovery cue.",
      outside: "Watch the nose relative to the horizon and a distant heading reference. Describe how you would detect yaw despite limited forward visibility.",
      scan: "Cross-check airspeed, heading, coordination, power and altitude. Include stall cues and changes in control feel.",
      recovery: stallRecovery,
      errors: "High power can give false reassurance. Fixating on the nose can mask yaw or the onset of a warning.",
    },
    scene: "At practice altitude your instructor is simulating a departure. The airplane is climbing with power set as briefed.",
    change: "The nose rises farther, airspeed decays, the nose starts to yaw and a stall warning sounds.",
    expected: "The planned climb attitude, coordinated flight and airspeed consistent with the exercise.",
    recognition: "Power does not prevent a stall. The warning and slowing airspeed demand attention, and yaw makes coordination particularly important.",
    correction: "Describe reducing angle of attack promptly and maintaining coordination through the aircraft-specific recovery. Explain why relying on power alone would leave the underlying problem unresolved.",
  },
  {
    id: "rectangle", family: "Ground reference", title: "Rectangular course",
    focus: "Keep consistent spacing around a field.",
    manual: "Entry speed and configuration, bank limits and practice altitude",
    sources: [afh(7, 5, "Rectangular course")],
    brief: {
      objective: "Maintain a rectangular ground track with consistent distance from each boundary, allowing for wind.",
      clearing: groundChecks,
      entry: "Identify the wind, downwind leg and entry path. Discuss the spacing needed to see the boundaries and complete the turns.",
      outside: "Compare the field edges and corners with your track. A heading parallel to an edge can still produce drift.",
      scan: "Cross-check altitude, airspeed, bank and coordination. Divide attention between outside references and the traffic scan.",
      recovery: "Plan the exit leg with your instructor. Describe how to leave the course in stable flight if spacing or safety margins deteriorate.",
      errors: "Missing a wind correction can change the distance from the field. Starting every turn identically can spoil the track.",
    },
    scene: "You are flying a straight side of a rectangular course. The wind is blowing toward the field from your side.",
    change: "The airplane’s nose appears parallel to the field edge, but the gap between your track and the boundary keeps narrowing.",
    expected: "The track stays parallel to the edge, with the planned spacing even in a crosswind.",
    recognition: "The spacing shows drift into the field. Heading and ground track differ because of the wind.",
    correction: "Discuss the heading correction into wind needed to restore spacing, then reassess the next turn. Describe when you would exit and reset the exercise.",
  },
  {
    id: "s-turns", family: "Ground reference", title: "S-turns",
    focus: "Shape matching arcs on either side of a line.",
    manual: "Entry speed, maximum planned bank and practice altitude",
    sources: [afh(7, 8, "S-turns across a reference line")],
    brief: {
      objective: "Describe two similar semicircular ground tracks on opposite sides of a straight reference, reversing the turn at the line.",
      clearing: groundChecks,
      entry: "Choose a suitable reference across the wind. Describe the downwind approach perpendicular to the line and the first bank change.",
      outside: "Use the nose and wings relative to the reference. Anticipate the next crossing and the desired shape on each side.",
      scan: "Check altitude, airspeed, bank and coordination while comparing each arc with the ground and watching for traffic.",
      recovery: "Brief the final crossing and rollout. Describe a safe exit if the next crossing would require more bank than planned.",
      errors: "Keeping the same bank as groundspeed changes can produce unequal arcs. A late reversal shifts the second arc.",
    },
    scene: "You entered downwind across the reference line. In the first arc you are turning toward the wind at a steady indicated airspeed.",
    change: "Groundspeed decreases, yet the initial bank remains unchanged. The arc is tightening and the next crossing is coming into view early.",
    expected: "A smooth, evenly curved ground track returning to the line for a perpendicular crossing.",
    recognition: "Lower groundspeed with the same bank can tighten the ground track. The projected crossing shows the timing error.",
    correction: "Explain how gradually shallowing the bank as groundspeed falls helps preserve the arc. Plan the reversal over the line and verify the next track without exceeding agreed limits.",
  },
  {
    id: "point", family: "Ground reference", title: "Turns around a point",
    focus: "Hold a constant radius as groundspeed changes.",
    manual: "Entry speed, maximum planned bank and practice altitude",
    sources: [afh(7, 7, "Turns around a point")],
    brief: {
      objective: "Describe a circular ground track around a fixed feature at a stable altitude and airspeed.",
      clearing: groundChecks,
      entry: "Brief a downwind entry at a distance that leaves room to turn within limits. Plan for the highest groundspeed on the downwind side.",
      outside: "Compare distance from the point at several places in the circle. Plan for any wing obstruction and keep looking for traffic.",
      scan: "Check altitude, speed, bank and coordination. Compare the apparent ground motion with the wind you expected.",
      recovery: "Agree on an exit heading and a safe path away. If the track would demand excessive bank, describe how to discontinue and replan.",
      errors: "A constant bank in wind can distort the circle. Staring at the point can let altitude or traffic awareness slip.",
    },
    scene: "You are turning from the upwind side toward downwind. The airplane’s indicated airspeed is steady.",
    change: "The ground moves faster beneath you. The bank remains shallow and the point appears progressively farther away.",
    expected: "The airplane stays roughly the same distance from the point as the ground motion changes.",
    recognition: "The increasing radius is consistent with higher groundspeed and insufficient bank for that part of the circle.",
    correction: "Discuss how a coordinated increase in bank within the briefed limits could hold the radius. If the required bank is excessive, plan to exit and reset.",
  },
  {
    id: "instruments", family: "Instruments", title: "Basic instrument flight",
    focus: "Detect a slow turn during straight-and-level flight.",
    manual: "Installed displays, normal indications, limitations and level-flight power",
    sources: [ifh(6, 143, "Instrument cross-check"), ifh(7, 163, "Straight-and-level flight")],
    brief: {
      objective: "Use a continuous instrument cross-check to recognize and correct deviations from the assigned straight-and-level condition.",
      clearing: "This is a desk exercise. For supervised training, brief who maintains outside lookout, who flies and how to transfer control.",
      entry: "Describe the level attitude, power, trim and heading expected on this panel. Identify how your instructor would verify the indications.",
      outside: "For this simulated instrument segment the learner uses the panel. Explain who is watching outside and how to return to visual references on instruction.",
      scan: "Relate attitude and power to heading, altitude, airspeed and turn indications. Explain which instruments confirm a suspected deviation.",
      recovery: "Describe how to re-establish the assigned attitude and verify the trend has stopped. Discuss the agreed return to visual flight with your instructor.",
      errors: "Fixating on one indication can hide a small bank. Repeated large inputs can create oscillations.",
    },
    scene: "In a desk simulation, you are maintaining straight-and-level flight by reference to a functioning instrument panel.",
    change: "The heading begins to drift right. You now see a small right bank and a matching turn indication. Altitude is steady.",
    expected: "A level attitude with a steady heading, altitude and airspeed, confirmed across the panel.",
    recognition: "The bank and turn indications corroborate the heading trend. Steady altitude alone did not reveal the developing turn.",
    correction: "Talk through restoring wings-level attitude with a small coordinated correction and checking that the turn stops. Explain how to regain the heading and resume a balanced scan.",
  },
];
