import type { Metadata } from "next";
import Link from "next/link";
import { taxiPreview } from "./taxi/preview";

export const metadata: Metadata = {
  title: "Flight practice · Sector",
  description: "Plan a lesson, study your cockpit and rehearse a simulated flight at San Carlos.",
};

const groups = [
  {
    id: "prepare", title: "Lesson prep",
    activities: [
      {
        href: "/practice/plan", title: "Lesson planner", tag: "Prepare",
        description: "Turn instructor notes into a draft with reading, common mistakes and standards to review.",
        icon: "M6 3h12v18H6z M9 8h6M9 12h6M9 16h3",
      },
      {
        href: "/practice/minimums", title: "Personal minimums", tag: "Compare",
        description: "Compare a fictional lesson with your limits and your instructor’s. Decide what would change the plan.",
        icon: "M3 7h4m4 0h10M3 17h10m4 0h4M7 4v6h4V4zM13 14v6h4v-6z",
      },
      {
        href: "/practice/readiness", title: "Readiness quiz", tag: "Review",
        description: "Work through six questions about your planned flight, pilot privileges, aircraft records and equipment.",
        icon: "M7 4H4v17h16V4h-3M8 2h8v5H8zM8 14l3 3 5-6",
      },
    ],
  },
  {
    id: "airplane", title: "Airplane",
    activities: [
      {
        href: "/practice/aircraft", title: "Aircraft profiles", tag: "Study",
        description: "Keep panel photos, speeds, equipment and manual references together. Flag gaps for your instructor.",
        icon: "M12 2q2 0 2 7l8 5v2l-8-2v5l3 2v1l-5-1-5 1v-1l3-2v-5l-8 2v-2l8-5q0-7 2-7z",
      },
      {
        href: "/practice/walkaround", title: "Walkaround practice", tag: "Inspect",
        description: "Look for discrepancies on illustrated stations or use photos from your instructor. Explain what you’d check next.",
        icon: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l7 7M7 10l2 2 4-4",
      },
      {
        href: "/practice/ksql/kneeboard", title: "KSQL kneeboard", tag: "Print",
        description: "Build a one-page study sheet with the airport diagram, frequencies and expected calls.",
        icon: "M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7zM16 11h1",
      },

    ],
  },
  {
    id: "cockpit", title: "Cockpit",
    activities: [
      {
        href: "/practice/avionics", title: "Avionics practice", tag: "Operate",
        description: "Tune and swap radios, route audio, set a simulated transponder and revise a GPS flight plan.",
        icon: "M2 4h20v16H2zM2 12h20M6 8h7M6 16h7M17 7h1v2h-1zM17 15h1v2h-1z",
      },
      {
        href: "/practice/panel", title: "Cockpit recall", tag: "Rehearse",
        description: "Mark controls on your own panel photo or try a sample. Find them again with the labels hidden.",
        icon: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M4 12h2m12 0h2M12 4v2m0 12v2M8 16l8-8",
      },
      {
        href: "/practice/flows", title: "Flow rehearsal", tag: "Recall",
        description: "Write a flow from memory, check each step against your checklist and practice resuming after a pause.",
        icon: "M2 6l2 2 4-4M2 13l2 2 4-4M2 20l2 2 4-4M11 6h10M11 13h10M11 20h10",
      },
    ],
  },
  {
    id: "radio", title: "Radio & traffic",
    activities: [
      {
        href: "/practice/atis", title: "ATIS practice", tag: "Copy",
        description: "Copy a simulated airport broadcast and use it in your first call to Ground. Check what you missed.",
        icon: "M8 21l4-13 4 13M9 18h6M8 4a6 6 0 0 0 0 8M16 4a6 6 0 0 1 0 8M5 1a10 10 0 0 0 0 14M19 1a10 10 0 0 1 0 14",
      },
      {
        href: "/practice/readback", title: "Readback practice", tag: "Respond",
        description: "Rehearse a reply to a controller. Compare your callsign, runway and numbers with the script.",
        icon: "M3 4h18v13H11l-5 4v-4H3zM7 10v2m3-5v7m4-6v5m3-4v3",
      },
      {
        href: "/practice/traffic", title: "Traffic recall", tag: "Locate",
        description: "Follow a sequence of position reports. Place each aircraft from memory and replay the calls.",
        icon: "M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10M12 2v4m10 6h-4m-6 10v-4M2 12h4m3 3 2-5 5-2-2 5z",
      },
    ],
  },
  {
    id: "navigation", title: "Navigation",
    activities: [
      {
        href: "/practice/route", title: "Sectional route", tag: "Navigate",
        description: "Plot checkpoints on a sectional. Brief the terrain, airspace, calls and diversion options along the way.",
        icon: "M3 18l5-12 7 8 6-9M2 21h20M15 11v6M12 14h6",
      },
      {
        href: "/practice/navlog", title: "Navigation log", tag: "Calculate",
        description: "Work out wind correction, heading, time and fuel by hand. Check each leg against a wind triangle.",
        icon: "M3 21l5-16 13 16zM8 5l5 5M8 5l-2 7M3 21h18",
      },
      {
        href: "/practice/briefing", title: "Briefing practice", tag: "Forecast",
        description: "Check weather, notices and restrictions along a route. Reconsider the flight home as conditions change.",
        icon: "M6 17a4 4 0 0 1 0-8 6 6 0 0 1 12 1 3.5 3.5 0 1 1 0 7zM8 19l-1 3m6-3-1 3m6-3-1 3",
      },
    ],
  },
  {
    id: "review", title: "Skills & review",
    activities: [
      {
        href: "/practice/maneuvers", title: "Maneuver cards", tag: "Brief",
        description: "Choose a skill, picture the sight cues and pause midway to spot a developing error.",
        icon: "M2 10l8 3 2 5 2-5 8-3M4 17l16-9M10 5h4M11 21h2",
      },
      {
        href: "/practice/scenarios", title: "Judgment scenarios", tag: "Decide",
        description: "Respond to a surprise, then change one pressure and try again. Write a scenario for someone else.",
        icon: "M12 22V11L5 4M2 11V2h9M12 12l9-9M13 2h9v9",
      },
      {
        href: "/practice/debrief", title: "Flight debrief", tag: "Reflect",
        description: "Compare a GPX track with your plan. Pin feedback to specific points and flag gaps for your instructor.",
        icon: "M3 18l5-10 5 6 7-9M3 22h18M3 2v20M18 17h3",
      },
      ...(taxiPreview ? [{
        href: "/practice/taxi", title: "Taxi route", tag: "Preview",
        description: "Trace a fictional taxi instruction and mark where you’d stop.",
        icon: "M3 16h14V4M6 4v16M10 9h11M14 4h6v6h-6z",
      }] : []),
    ],
  },
];

// A schematic circuit without geographic or scale cues.
function Circuit() {
  return (
    <svg viewBox="0 0 360 215" aria-hidden="true" fill="none" className="pointer-events-none w-full">
      <g stroke="#34424e">
        <circle cx="180" cy="108" r="42" />
        <circle cx="180" cy="108" r="89" />
        <circle cx="180" cy="108" r="137" />
        <path d="M180 0v215M0 108h360" strokeDasharray="2 6" />
      </g>
      <g transform="rotate(-18 180 108)">
        <path d="M57 148V69Q57 51 75 51H282Q300 51 300 69V129Q300 148 281 148H57Z"
          stroke="#f0a202" strokeWidth="1.7" strokeDasharray="5 5" />
        <path d="M220 45l10 6-10 6M294 90l6 10 6-10M87 142l-10 6 10 6" stroke="#ffbb33" strokeWidth="2" />
        <rect x="112" y="137" width="138" height="22" fill="#34424e" stroke="#98a9b8" />
        <path d="M117 148h128" stroke="#edf3f8" strokeDasharray="8 7" />
        <path d="M118 140v16m4-16v16m118-16v16m4-16v16" stroke="#edf3f8" strokeWidth="2" />
        <g transform="translate(137 51)">
          <circle r="25" fill="#f0a202" opacity=".1" />
          <path fill="#ffbb33" d="M18 0q-1-2.5-8-2.5H4L-3-18h-3l3 15.5h-9l-4-5h-2l1 7.5-1 7.5h2l4-5h9L-6 18h3L4 2.5h6Q17 2.5 18 0" />
        </g>
      </g>
    </svg>
  );
}

export default function PracticeHome() {
  return (
    <main className="h-dvh overflow-y-auto wrap-anywhere">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between px-5 sm:px-8">
          <span className="font-mono text-xs tracking-[.22em]">SECTOR</span>
          <Link prefetch={false} href="/" className="rounded py-2 text-sm text-text-dim hover:text-text">← Live map</Link>
        </div>
      </header>
      <div className="@container mx-auto max-w-5xl px-[min(1.25rem,6vw)] py-7 sm:px-8 sm:py-10">
        <h1 className="text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Flight practice</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-dim">Work through a full flight or pick a single skill. No live radio or microphone needed.</p>

        <Link href="/practice/ksql" prefetch={false}
          className="group mt-6 grid items-center overflow-hidden rounded-xl border border-border-strong bg-surface hover:border-accent @min-[36rem]:grid-cols-[1.25fr_1fr]">
          <div className="min-w-0 p-[min(1.25rem,6vw)] @min-[36rem]:p-8">
            <p className="label text-accent-bright">KSQL · San Carlos</p>
            <h2 className="mt-3 text-2xl font-medium tracking-tight text-[#edf3f8]">Fly the pattern</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-text-dim">
              Make the calls, draw the pattern and decide when to go around. Start at the ramp or choose a five-minute drill.
            </p>
            <span className="mt-5 inline-flex min-h-10 items-center gap-4 rounded-md bg-accent px-4 text-sm font-medium text-bg group-hover:bg-accent-bright">
              Open simulation <span aria-hidden="true">→</span>
            </span>
          </div>
          <div className="hidden pr-5 @min-[36rem]:block"><Circuit /></div>
        </Link>
        <nav aria-label="Jump to practice category" className="mt-5 flex flex-wrap gap-2">
          {groups.map(({ id, title }) => (
            <a key={id} href={`#${id}`}
              className="flex min-h-11 flex-auto items-center justify-between gap-2 rounded-md border border-border px-3 text-sm hover:border-border-strong hover:bg-surface">
              {title} <span aria-hidden="true" className="text-text-dim">↓</span>
            </a>
          ))}
        </nav>
        {groups.map(({ id, title, activities }) => (
          <section key={id} aria-labelledby={id} className="mt-8">
            <h2 id={id} tabIndex={-1} className="scroll-mt-4 text-xl font-medium tracking-tight text-[#edf3f8]">{title}</h2>
            <div className={"mt-3 grid grid-cols-1 gap-3 " + (activities.length === 4 ? "@min-[36rem]:grid-cols-2" : "@min-[43rem]:grid-cols-3")}>
              {activities.map(({ title, description, tag, href, icon }) => (
                <Link href={href} prefetch={false} key={href}
                  className="group min-w-0 rounded-xl border border-border bg-surface p-[min(1.25rem,6vw)] hover:border-border-strong hover:bg-surface-2">
                  <div className="flex items-center gap-2">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                      strokeWidth="1.6" className="text-accent-bright" aria-hidden="true"><path d={icon} /></svg>
                    <span className="label">{tag}</span>
                    <svg className="ml-auto text-text-dim group-hover:text-accent-bright" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                      <path d="M3 13L13 3M4 3H13V12" stroke="currentColor" strokeWidth="1.5" fill="none" />
                    </svg>
                  </div>
                  <h3 className="mt-2 text-lg font-medium text-[#edf3f8]">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-text-dim">{description}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <p className="mt-6 text-xs leading-relaxed text-text-dim">For study only. Review your work with an instructor and check current official sources before flying.</p>
      </div>
    </main>
  );
}
