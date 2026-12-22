import { receiverChannels, receiverForChannel, receiverSubtitle, type Feed } from "@/lib/feeds";
import { LISTING_DATE } from "@/lib/receiverCatalog";
import type { Frequency } from "@/lib/airspace";

interface Props {
  feeds: Feed[];
  tunedMount: string | null;
  onTune: (feed: Feed) => void;
}

function ReceiverList({ feeds, tunedMount, onTune }: Props) {
  return <ul className="flex flex-col gap-1">
    {feeds.map(feed => {
      const tuned = feed.mount === tunedMount;
      const channels = receiverSubtitle(feed);
      return <li key={feed.mount}>
        <button type="button" onClick={() => onTune(feed)} aria-pressed={tuned}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-left hover:border-border-strong hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-accent-wash">
          <span className="min-w-0">
            <span className="block text-[0.8rem] font-medium">{feed.label}</span>
            {channels && <span className="mt-0.5 block font-mono text-[0.7rem] leading-relaxed text-text-dim">
              {channels}
            </span>}
            {feed.down && <span className="block text-xs text-accent-bright">Listed offline · {LISTING_DATE}</span>}
          </span>
          <span className="shrink-0 text-xs text-accent-bright">{tuned ? "Tuned" : feed.down ? "Try" : "Listen"}</span>
        </button>
      </li>;
    })}
  </ul>;
}

export function AirportReceivers({ ident, feeds, ...controls }: Props & { ident: string }) {
  const first = feeds.slice(0, 3);
  const rest = feeds.slice(first.length);
  return <div className="px-3 py-2">
    <div className="mb-2 flex items-center justify-between gap-2">
      <p className="label">Live audio</p>
      <a className="py-1 text-xs text-text-dim underline-offset-2 hover:text-text hover:underline" target="_blank" rel="noreferrer"
        href={`https://www.liveatc.net/search/?icao=${encodeURIComponent(ident.toLowerCase())}`}>LiveATC listings ↗</a>
    </div>
    {feeds.length ? <>
      <ReceiverList feeds={first} {...controls} />
      {!!rest.length && <details key={ident} open={rest.some(feed => feed.mount === controls.tunedMount)}>
        <summary className="cursor-pointer py-2.5 text-xs text-accent-bright">More receivers ({rest.length})</summary>
        <ReceiverList feeds={rest} {...controls} />
      </details>}
      {feeds.some(feed => feed.mhz.length > 1) && <p className="mt-1.5 text-xs leading-snug text-text-dim">
        Multiple MHz values mean one receiver covers several channels.
      </p>}
    </> : <p className="text-[0.78rem] leading-snug text-text-dim">
      No receiver in Sector. Look for airports carrying an amber dot.
    </p>}
  </div>;
}

export function PublishedChannel({ frequency, feeds, tunedMount, onTune }: Props & { frequency: Frequency }) {
  const feed = receiverForChannel(feeds, frequency.mhz);
  const mhz = frequency.mhz.toFixed(3);
  return <li className="flex items-center justify-between gap-2 text-[0.78rem]">
    <span className="min-w-0 text-text-dim wrap-anywhere">{frequency.description}</span>
    {feed ? <button type="button" onClick={() => onTune(feed)} aria-pressed={feed.mount === tunedMount}
      aria-label={`Listen on ${mhz} MHz via ${feed.positions}${feed.mhz.length > 1 ? ", shared receiver" : ""}`}
      title={`${feed.label} · ${receiverChannels(feed)} MHz`}
      className="flex min-h-8 shrink-0 items-center gap-2 rounded border border-border-strong px-2 font-mono text-accent-bright hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-accent-wash pointer-coarse:min-h-10">
      <span className="text-[0.66rem]">{feed.mount === tunedMount ? "✓" : feed.mhz.length > 1 ? "Mix ▶" : "▶"}</span>
      <span>{mhz}</span>
    </button> : <span className="tnum shrink-0 pr-2 font-mono">{mhz}</span>}
  </li>;
}
