import { useState } from "react";
import {
  blankAnswer, pressureKeys, pressures, revealOutcome, type Answer, type Result, type Round, type Scenario,
} from "@/lib/practice/scenarios";
import { card, field, hint, label, primary, prose, secondary, title } from "./styles";

type Attempts = Partial<Record<Round, Answer | Result>>;

function finished(attempt: Answer | Result | undefined): attempt is Result {
  return !!attempt && "path" in attempt;
}

function Setup({ scenario }: { scenario: Scenario }) {
  return (
    <section className={card}>
      <h2 className={label}>Opening brief</h2>
      <p className={prose + " mt-3"}>{scenario.briefing}</p>
      <h2 className={label + " mt-4 border-t border-border pt-4"}>The event</h2>
      <p className={prose + " mt-3"}>{scenario.event}</p>
    </section>
  );
}

function Decide({ scenario, round, answer, change, submit }: {
  scenario: Scenario;
  round: Round;
  answer: Answer;
  change: (answer: Answer) => void;
  submit: (result: Result) => void;
}) {
  const outcome = revealOutcome(scenario, answer);
  return (
    <div className="mt-5 grid items-start gap-4 lg:grid-cols-[2fr_3fr]">
      <div className="grid min-w-0 gap-4 lg:sticky lg:top-4">
        <Setup scenario={scenario} />
        {round !== "first" && (
          <section className="rounded-xl border border-accent/50 bg-accent-wash p-4">
            <h2 className={label}>Added · {pressures[round].title}</h2>
            <p className={prose + " mt-2"}>{pressures[round].change}</p>
          </section>
        )}
      </div>
      <section className={card}>
        <fieldset className="min-w-0">
          <legend className="text-lg font-medium text-[#edf3f8] whitespace-pre-wrap wrap-anywhere">{scenario.decision}</legend>
          <div className="mt-4 grid gap-2">
            {[...scenario.branches.map((path, index) => ({ id: index, text: path.choice })),
              { id: "other" as const, text: "Propose another plan" }].map(({ id, text }) => (
              <label key={id} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 ${answer.branch === id
                ? "border-accent bg-accent-wash" : "border-border-strong bg-bg hover:bg-surface-2"}`}>
                <input type="radio" checked={answer.branch === id} value={id} name="branch"
                  onChange={() => change({ ...answer, branch: id })} className="mt-1 h-4 w-4 shrink-0 accent-accent-bright" />
                <span className={prose}>{text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {answer.branch === "other" && (
          <label className="mt-4 block text-sm font-medium">
            Your alternative
            <textarea className={field} rows={2} autoComplete="off" maxLength={400} value={answer.alternative}
              onChange={(event) => change({ ...answer, alternative: event.target.value })} />
          </label>
        )}
        <label className="mt-4 block text-sm font-medium">
          Your reasoning
          <textarea className={field} rows={3} autoComplete="off" maxLength={1200} value={answer.reasoning}
            placeholder="What matters most? What do you still need to verify?"
            onChange={(event) => change({ ...answer, reasoning: event.target.value })} />
        </label>
        <p className="mt-2 text-xs leading-relaxed text-text-dim">Choose a plan and explain it in writing. You’ll see this answer again when comparing decisions.</p>
        <button className={primary + " mt-4"} disabled={!outcome} onClick={() => outcome && submit(outcome)}>
          {round === "first" ? "See outcome" : "Compare decisions"}
        </button>
      </section>
    </div>
  );
}

function Outcome({ round, result, showNotes }: { round: Round; result: Result; showNotes?: boolean }) {
  return (
    <section className={card} aria-label={round === "first" ? "First decision" : "Replay decision"}>
      <h3 className={label}>{round === "first" ? "First decision" : pressures[round].title}</h3>
      <p className="mt-2 text-sm text-text-dim">{round === "first" ? "No added pressure" : pressures[round].change}</p>
      <p className={prose + " mt-4 font-medium text-[#92e6eb]"}>{result.path.choice}</p>
      <p className={prose + " mt-1"}>{result.reasoning}</p>
      <h4 className="mt-4 border-t border-border pt-4 text-sm font-medium text-[#edf3f8]">Possible outcome</h4>
      <p className={prose + " mt-1"}>{result.path.outcome}</p>
      <p className={prose + " mt-2 text-accent-bright"}>{result.path.followUp}</p>
      {showNotes && result.response && <p className={prose + " mt-2 text-text-dim"}>Your notes · {result.response}</p>}
    </section>
  );
}

function Review({ scenario, round, first, current, attempts, respond, replay }: {
  scenario: Scenario;
  round: Round;
  first: Result;
  current: Result;
  attempts: Attempts;
  respond: (value: string) => void;
  replay: (target: Round) => void;
}) {
  const comparing = round !== "first";
  return (
    <div className="mt-5 grid min-w-0 gap-4">
      <div>
        <h2 className="text-xl font-medium">{comparing ? "Compare decisions" : "Your decision"}</h2>
        <p className={prose + " mt-1"}>{scenario.decision}</p>
        <details className="mt-1">
          <summary className="min-h-10 cursor-pointer py-2 text-sm text-text-dim">Review the brief and event</summary>
          <Setup scenario={scenario} />
        </details>
      </div>
      <div className={comparing ? "grid min-w-0 gap-4 md:grid-cols-2" : "min-w-0"}>
        {comparing && <Outcome round="first" result={first} showNotes />}
        <Outcome round={round} result={current} />
      </div>
      <div>
        {comparing && (
          <p className={prose + " mb-2"}>What changed in your reasoning? What stayed the same? {pressures[round].question}</p>
        )}
        <label className="block text-sm font-medium">
          {comparing ? "Comparison notes (optional)" : "Follow-up notes (optional)"}
          <textarea className={field} value={current.response} rows={2} autoComplete="off" maxLength={1200}
            onChange={(event) => respond(event.target.value)} />
        </label>
      </div>
      <section className="mt-2 border-t border-border pt-5">
        <h2 className="text-xl font-medium">Replay with one change</h2>
        <p className={hint + " mt-1"}>
          Each replay starts from the original brief and event. Choose one pressure. You can also revisit completed comparisons.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {pressureKeys.map((key) => (
            <button key={key} disabled={key === round} onClick={() => replay(key)}
              className={secondary + " gap-2 text-left"}>
              <span className="flex-1">{pressures[key].title}</span>
              <span className="text-xs text-accent-bright">
                {key === round ? "Viewing" : finished(attempts[key]) ? "Review" : attempts[key] ? "Resume" : "Try →"}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export function Practice({ scenario, source, top, markDirty }: {
  scenario: Scenario;
  source: string;
  top: () => void;
  markDirty: () => void;
}) {
  const [round, setRound] = useState<Round | null>(null);
  const [attempts, setAttempts] = useState<Attempts>({});
  const current = round ? attempts[round] : undefined;
  const first = attempts.first;

  function replay(target: Round) {
    setRound(target);
    top();
  }

  function update(next: Answer | Result) {
    if (!round) return;
    markDirty();
    setAttempts({ ...attempts, [round]: next });
  }

  return (
    <div className={!round || (round === "first" && finished(first)) ? "mx-auto max-w-3xl" : ""}>
      <p className={label}>{!round || round === "first" ? "First pass" : "Replay · " + pressures[round].title}</p>
      <h1 className={title + " mt-2"}>{scenario.title}</h1>
      <p className={hint + " mt-2"}>{source} · No live conditions</p>
      {!round ? (
        <section className={card + " mt-5"}>
          <h2 className={label}>Opening brief</h2>
          <p className="mt-3 leading-relaxed whitespace-pre-wrap wrap-anywhere">{scenario.briefing}</p>
          <p className={hint + " mt-4"}>Before the event, say your goal aloud. What assumptions are you making? What might cause you to change your plan?</p>
          <button className={primary + " mt-5"} onClick={() => replay("first")}>Reveal event</button>
        </section>
      ) : !finished(current) ? (
        <Decide scenario={scenario} round={round} answer={current ?? blankAnswer()} change={update}
          submit={(result) => { update(result); top(); }} />
      ) : finished(first) && (
        <Review scenario={scenario} round={round} attempts={attempts} first={first} current={current}
          respond={(response) => update({ ...current, response })} replay={replay} />
      )}
      {round && round !== "first" && (
        <button className={secondary + " mt-4"} onClick={() => replay("first")}>Back to first decision</button>
      )}
    </div>
  );
}
