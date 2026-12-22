import type { Scenario } from "./scenarios";

// Fictional tabletop exercises. Keep all opening scenes parked and free of
// added pressures so each replay can vary a single condition independently.
export const examples: Scenario[] = [
  {
    title: "The return leg",
    briefing: "You and your instructor are parked at a coastal airport after lunch. You planned a day VFR return over a low ridge. Your goal is to practice navigating by landmarks.",
    event: "The cloud layer has lowered near the ridge. The only report you have for the pass is from earlier this morning.",
    decision: "Before leaving the ramp, how would you handle the uncertainty about the route home?",
    branches: [
      {
        choice: "Wait on the ground for better information.",
        outcome: "A new report arrives for the airport, but it still says little about the pass. There’s less daylight left.",
        followUp: "What information would actually resolve the uncertainty? When would you stop waiting?",
      },
      {
        choice: "Stay parked and investigate a route around the ridge.",
        outcome: "The longer route crosses unfamiliar terrain and changes the fuel and daylight estimates.",
        followUp: "What would you need to verify with your instructor? What would rule this route out?",
      },
      {
        choice: "Postpone the return flight and arrange ground travel.",
        outcome: "You find a ride home. The school asks when it can expect the airplane back.",
        followUp: "How would you explain the decision and plan a fresh assessment for the return?",
      },
    ],
  },
  {
    title: "A different trainer",
    briefing: "You arrive for a lesson in a single-engine airplane with your instructor. You’ve prepared to practice short-field performance using the usual school trainer.",
    event: "The school offers a substitute. It looks familiar, but its model suffix differs and the performance sheet in your bag belongs to the usual airplane.",
    decision: "What would you propose to your instructor before accepting the substitute?",
    branches: [
      {
        choice: "Review the substitute’s documents and equipment together first.",
        outcome: "The equipment list mentions a modification you haven’t studied. Your previous calculations still refer to the usual airplane.",
        followUp: "Which documents and calculations would you revisit? What might require a different lesson?",
      },
      {
        choice: "Use the booking for a ground familiarization lesson.",
        outcome: "The instructor offers to compare the two panels and documents. You notice different labels on a familiar control.",
        followUp: "What habit could transfer poorly? Where would you verify the differences before a future flight?",
      },
      {
        choice: "Reschedule in the airplane you prepared for.",
        outcome: "The next available booking is several weeks away. Your instructor asks how you’ll prepare in the meantime.",
        followUp: "How would you keep the learning goal alive and reassess your proficiency at the next lesson?",
      },
    ],
  },
  {
    title: "One more stop",
    briefing: "You and your instructor have landed at the first airport on a training trip. The airplane is parked. Your remaining goal is to plan a fuel stop at an unfamiliar field.",
    event: "The next airport’s self-service fuel pump is reported out of service. Your plan assumed fuel there, and you have no confirmation of another supplier.",
    decision: "How would you revise the lesson while still on the ground?",
    branches: [
      {
        choice: "Pause here and verify fuel options at the planned stop.",
        outcome: "A supplier can’t confirm availability until later. Your instructor asks how long you’re prepared to wait.",
        followUp: "What would count as reliable confirmation? Which assumptions could change as time passes?",
      },
      {
        choice: "Work out a different stop with your instructor before committing.",
        outcome: "Another field reports fuel, but you haven’t briefed its runway, surrounding airspace or the route to it.",
        followUp: "Which parts of the plan must be rebuilt? What evidence might eliminate this field?",
      },
      {
        choice: "End the flying portion here and plan the remaining leg as ground study.",
        outcome: "The school can arrange parking. Your instructor asks you to brief a replacement plan for a future day.",
        followUp: "Which parts of today’s preparation can you reuse? What will need fresh information?",
      },
    ],
  },
];
