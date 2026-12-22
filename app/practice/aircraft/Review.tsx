import {
  categories, categoryKeys, citation, linkStatus, type Destination, type Profile, type ReviewFlag,
} from "@/lib/practice/aircraftProfile";
import { EntrySummary } from "./Entries";
import { card, hint, kicker, note } from "./fields";

interface Props {
  profile: Profile;
  flags: ReviewFlag[];
  go: (target: Destination) => void;
}

function Target({ profile, target, go }: Omit<Props, "flags"> & { target: Destination }) {
  const entry = target.tab === "Entries" && profile.entries.find(item => item.id === target.entryId);
  const source = target.tab !== "Entries" && profile.sources.find(item => item.id === target.sourceId);
  return (
    <button className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-strong bg-bg p-3 text-left text-sm hover:bg-surface-2"
      onClick={() => go(target)}>
      <span className="grid min-w-0 gap-1">
        {entry ? (
          <>
            <span className={hint}>{categories[entry.category]}</span>
            <EntrySummary entry={entry} />
            {linkStatus(profile, entry) !== "unchanged" && <span className="text-xs text-accent-bright">Check reference</span>}
          </>
        ) : target.tab === "Entries" ? categories[target.category] : source ? citation(source) : "Edit aircraft details"}
      </span>
      <span className="shrink-0 text-accent-bright">{entry ? "Edit" : target.tab} →</span>
    </button>
  );
}

export function Review({ profile, flags, go }: Props) {
  return (
    <div className="mx-auto max-w-2xl">
      <p className={kicker}>{profile.aircraft.identifier.trim() || "Draft aircraft"} · {flags.length} to review</p>
      <h2 className="mt-2 text-2xl font-medium tracking-tight">Instructor review</h2>
      <p className={`mt-2 mb-5 ${note}`}>
        Check these questions against the original documents. Sector looks for gaps, changed references and different values or units under the same name.
        It can miss conflicts and can’t verify accuracy, completeness or applicability.
      </p>
      {!flags.length && <p className={`${card} text-sm`}>No automatic flags. Review every entry with your instructor.</p>}
      {(["Difference", "Changed", "Missing"] as const).map(kind => {
        const items = flags.filter(flag => flag.kind === kind);
        if (!items.length) return null;
        return (
          <section key={kind} className="mt-6 grid gap-3">
            <h3 className={kicker}>
              {kind === "Difference" ? "Possible conflicts" : kind === "Changed" ? "Changed references" : "Missing information"} · {items.length}
            </h3>
            {items.map((flag, i) => (
              <article className={card} key={i}>
                <h4 className="font-medium">{flag.title}</h4>
                <p className={`mt-1 mb-3 ${note}`}>{flag.detail}</p>
                <div className="grid gap-2">
                  {flag.targets.map((target, i) => <Target key={i} profile={profile} target={target} go={go} />)}
                </div>
              </article>
            ))}
          </section>
        );
      })}
      {!!profile.entries.length && (
        <details className={`mt-6 ${card}`}>
          <summary className="cursor-pointer font-medium">All recorded entries ({profile.entries.length})</summary>
          {categoryKeys.map(key => {
            const entries = profile.entries.filter(item => item.category === key);
            if (!entries.length) return null;
            return (
              <section key={key} className="mt-5 grid gap-3">
                <h3 className={kicker}>{categories[key]}</h3>
                {entries.map(entry => (
                  <div key={entry.id} className="grid gap-2">
                    <h4 className="font-medium">{entry.label || "Unnamed entry"}</h4>
                    <Target profile={profile} target={{ tab: "Entries", category: key, entryId: entry.id }} go={go} />
                  </div>
                ))}
              </section>
            );
          })}
        </details>
      )}
    </div>
  );
}
