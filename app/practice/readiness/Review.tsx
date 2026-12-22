import { needsReview, options, type Question, type Response, type Responses } from "@/lib/practice/readiness";
import { card, hint, input, kicker, note, primary, secondary } from "./styles";

function Links({ question }: { question: Question }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {question.sources.map(source => (
        <a key={source.href} href={source.href} rel="noreferrer" target="_blank"
          className="py-2 text-xs text-text-dim underline underline-offset-4 hover:text-text">{source.title} ↗</a>
      ))}
    </div>
  );
}

export function Ask({ question, round, answer }: {
  question: Question;
  round: number;
  answer: (choice: Response["choice"]) => void;
}) {
  return (
    <section className={card}>
      <p className={kicker}>{question.topic}</p>
      <h2 className="mt-3 text-xl leading-snug font-medium tracking-tight text-[#edf3f8] sm:text-2xl">{question.prompt}</h2>
      <p className={`mt-3 ${note}`}>Explain your reasoning aloud, then choose the best response.</p>
      <div className="mt-5 grid gap-3">
        {options(question, round).map((choice, i) => (
          <button key={choice.label} className="group flex cursor-pointer items-center gap-3 rounded-lg border border-border-strong bg-bg p-3 text-left text-sm leading-relaxed hover:border-accent hover:bg-accent-wash sm:px-4"
            onClick={() => answer(choice)}>
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded border border-border-strong font-mono text-xs text-text-dim group-hover:border-accent group-hover:text-accent-bright">
              {"ABC"[i]}
            </span>
            {choice.label}
          </button>
        ))}
      </div>
      <button className="mt-3 min-h-11 cursor-pointer px-1 text-sm text-text-dim underline underline-offset-4 hover:text-text"
        onClick={() => answer(null)}>I’m unsure · Show references</button>
    </section>
  );
}

export function Feedback({ question, response, change, next, last }: {
  question: Question;
  response: Response;
  change: (value: Response) => void;
  next: () => void;
  last: boolean;
}) {
  const best = question.choices.find(choice => !choice.gap)!;
  const partial = !response.choice || !!response.choice.gap;
  return (
    <section className={card}>
      <p className={kicker}>{question.topic}</p>
      <h2 className="mt-2 text-xl font-medium tracking-tight text-[#edf3f8] sm:text-2xl">
        {!response.choice ? "Worth reviewing" : partial ? "What’s missing?" : "Strongest response"}
      </h2>
      <p className={`mt-2 ${note}`}>{question.prompt}</p>
      {response.choice?.gap && (
        <div className="mt-4 rounded-lg border border-accent/30 bg-accent-wash p-3 text-sm leading-relaxed">
          <p className="text-text-dim">You chose “{response.choice.label}”</p>
          <p className="mt-1">{response.choice.gap}</p>
        </div>
      )}
      <h3 className="mt-4 font-medium">{best.label}</h3>
      <p className={`mt-2 ${note}`}>{question.review}</p>
      <Links question={question} />
      <div className="mt-3 border-t border-border pt-4">
        <h3 className="text-sm leading-relaxed">{question.followUp}</h3>
        <label className="mt-3 block text-sm text-text-dim">
          Question for my instructor (optional)
          <textarea rows={2} className={input} maxLength={360} value={response.note} autoComplete="off" spellCheck={false}
            onChange={event => change({ ...response, note: event.target.value })} />
        </label>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {partial ? <p className="text-sm text-accent-bright">Included in retry</p> : (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-accent" checked={response.revisit}
                onChange={event => change({ ...response, revisit: event.target.checked })} />
              Practice this again
            </label>
          )}
          <button className={primary} onClick={next}>{last ? "See debrief" : "Next question →"}</button>
        </div>
      </div>
    </section>
  );
}

export function Debrief({ questions, responses, retry }: {
  questions: Question[];
  responses: Responses;
  retry: (subset: Question[]) => void;
}) {
  const flagged = questions.filter(item => needsReview(responses[item.id]));
  return (
    <section>
      <p className={kicker}>Quiz debrief</p>
      <h2 className="mt-2 text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Discuss with your instructor</h2>
      <p className={`mt-3 ${note}`}>
        {flagged.length ? "Retry uncertain answers and anything you marked for another pass. " : "Review your reasoning even where you picked the strongest response. "}
        Answers can’t establish pilot qualifications, aircraft status or flight safety.
      </p>
      <div className="my-5 flex flex-wrap gap-2">
        {!!flagged.length && <button className={primary} onClick={() => retry(flagged)}>Retry flagged ({flagged.length})</button>}
        <button className={flagged.length ? secondary : primary} onClick={() => retry(questions)}>Practice all again</button>
      </div>
      <p className={`mb-3 ${hint}`}>Retries keep your instructor questions in this tab. Expand any topic to see its references.</p>
      <div className="grid gap-3">
        {questions.map(question => {
          const response = responses[question.id];
          return (
            <article key={question.id} className={card}>
              <details>
                <summary className="cursor-pointer font-medium">
                  {question.topic}
                  {needsReview(response) && <span className="ml-2 text-xs text-accent-bright">Flagged</span>}
                </summary>
                <p className="mt-3 text-sm leading-relaxed">{question.prompt}</p>
                <p className={`mt-2 ${note}`}>Your response · {response?.choice?.label ?? "Unsure"}</p>
                <p className={`mt-2 ${note}`}>{response?.choice?.gap} {question.review}</p>
                <p className="mt-3 text-sm leading-relaxed">{question.followUp}</p>
                <Links question={question} />
              </details>
              {!!response?.note.trim() && (
                <p className="mt-3 border-l-2 border-accent pl-3 text-sm leading-relaxed whitespace-pre-wrap">{response.note.trim()}</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
