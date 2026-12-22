"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useNow } from "@/components/useNow";
import { cycleAge } from "@/lib/chartAge";
import { lessonSources } from "@/lib/practice/lesson";
import { calls, sheetEdition } from "./lessonSheet";
import { receiveSetup, setupLimits } from "./transfer";
import styles from "./Kneeboard.module.css";

const empty = { airplane: "", callsign: "", ramp: "", goals: "", area: "", checkpoints: "", questions: "" };
const limits = { ...setupLimits, area: 90, checkpoints: 160, questions: 160 };
const dates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

type Edition = ReturnType<typeof sheetEdition>;

function Diagram({ diagram, status, now, onReady }: Edition & { now: number; onReady: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <section className={styles.reference} aria-label="Airport diagram and frequencies">
      <h2>Airport diagram</h2>
      <figure>
        {failed ? (
          <div className={styles.missing}>
            <p role="alert">Diagram unavailable. Check FAA search for SQL.</p>
            <button className={styles.screen} onClick={() => setFailed(false)}>Retry diagram</button>
          </div>
        ) : (
          <Image
            src={`/data/procedures/sql/${diagram.cycle}.png`}
            width={1550}
            height={2376}
            alt="FAA San Carlos airport diagram. Runway 12/30 runs northwest to southeast. The terminal and transient parking are northeast of the runway, opposite the control tower."
            unoptimized
            loading="eager"
            onError={() => setFailed(true)}
            onLoad={onReady}
          />
        )}
        <figcaption>
          {status !== "active" && <strong role="alert">{status === "expired" ? "Expired edition" : "Future edition"} · Diagram and frequencies</strong>}
          FAA d-TPP {diagram.cycle} · SQL 09219AD<br />
          {dates.format(Date.parse(diagram.start))} – {dates.format(Date.parse(diagram.end))} · 09:01 UTC
          <span className={styles.screen}>
            <br />{cycleAge(Date.parse(diagram.start), Date.parse(diagram.end), now)}
          </span>
        </figcaption>
      </figure>
      <h2>Practice frequencies <span>MHz</span></h2>
      <dl>
        {Object.entries(diagram.radios).map(([name, mhz]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{mhz.toFixed(3)}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.sources}>
        {status === "active" && <a href={diagram.source} target="_blank" rel="noreferrer">FAA diagram PDF ↗</a>}
        <a href={lessonSources.diagram.url} target="_blank" rel="noreferrer">FAA search · SQL ↗</a>
      </div>
    </section>
  );
}

function Script() {
  return (
    <section className={styles.calls} aria-labelledby="practice-calls">
      <h2 id="practice-calls">Expected calls</h2>
      <p>Use your full callsign for [ID] and starting position for [ramp]. The simulated ATIS is Bravo.</p>
      <ol>
        {calls.map(({ title, example }) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{example}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Kneeboard() {
  const [values, setValues] = useState(empty);
  const [copied, setCopied] = useState(false);
  const [loaded, setLoaded] = useState("");
  const now = useNow(1000);
  const edition = now ? sheetEdition(now) : null;

  useEffect(() => receiveSetup((setup) => {
    // Leave any edits already made during a slow tab handoff intact.
    setValues((current) => current === empty ? { ...empty, ...setup } : current);
    setCopied(true);
  }), []);

  function field(key: keyof typeof empty, label: string, rows = 1, placeholder?: string) {
    const value = values[key];
    // Keep separate ideas distinct without letting repeated line breaks push
    // the printout onto another page. Leave extra room for instructor notes.
    const text = value.trim().replace(/\s*\n\s*/g, " · ");
    const lines = (text ? 0 : rows) + (key === "questions" && text.length < 100 ? 2 : 0);
    const controls = {
      autoComplete: "off",
      maxLength: limits[key],
      value,
      placeholder,
      spellCheck: false,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const text = event.target.value;
        setValues({ ...values, [key]: text });
      },
    };
    return (
      <label className={styles.field}>
        <span>
          {label}
          {rows > 1 && <small aria-hidden="true">{value.length} / {limits[key]}</small>}
        </span>
        {rows === 1 ? <input {...controls} /> : <textarea {...controls} rows={rows} />}
        <span className={styles.writing}>
          {text}
          {Array.from({ length: lines }, (_, i) => <i key={i} />)}
        </span>
      </label>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.bar}>
        {copied ? (
          <button onClick={() => window.close()}>← Close sheet</button>
        ) : (
          <Link href="/practice/ksql">← Practice</Link>
        )}
        <button className={styles.print} disabled={!edition || loaded !== edition.diagram.cycle} onClick={() => window.print()}>
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6zM16 10.5h2" />
          </svg>
          Print / Save PDF
        </button>
      </div>
      <p className={styles.tip}>
        Fill in what you know or leave space to write by hand. Edits stay in this tab and clear on reload.
        Print in portrait on Letter or A4.
      </p>
      <article className={styles.paper}>
        <header>
          <div>
            <p className={styles.brand}>Sector · San Carlos</p>
            <h1>KSQL kneeboard</h1>
          </div>
          <div className={styles.warning}>Simulation only<br />Do not use for flight</div>
        </header>
        <p className={styles.scenario}>
          <span>Pattern practice · Day · Tower open</span>
          <span>Runway 30 · Right traffic</span>
        </p>
        <div className={styles.setup}>
          {field("airplane", "Airplane")}
          {field("callsign", "Callsign")}
          {field("ramp", "Starting ramp")}
        </div>
        {field("goals", "Instructor’s goals", 2, "What should you be able to do by the end?")}
        <div className={styles.body}>
          {edition ? (
            <Diagram
              key={edition.diagram.cycle}
              {...edition}
              now={now}
              onReady={() => setLoaded(edition.diagram.cycle)}
            />
          ) : <p role="status">Preparing diagram…</p>}
          <div className={styles.notes}>
            {field("area", "Practice area", 2, "Area and limits agreed with your instructor")}
            {field("checkpoints", "Checkpoints", 3, "What should you see? When will you check in?")}
            <Script />
            {field("questions", "Open questions", 3, "What do you want to ask your instructor?")}
          </div>
        </div>
        <footer>
          <strong>Study only.</strong> The diagram is reduced. Calls are scripted examples.
          Review current FAA charts, NOTAMs and local procedures with your instructor before flight.
        </footer>
      </article>
    </main>
  );
}
