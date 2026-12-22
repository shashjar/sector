"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";

import { Scope } from "@/components/scope/Scope";
import { useReplay } from "@/components/scope/useReplay";
import { useSegmenter } from "@/components/scope/useSegmenter";
import { useTraffic, type AircraftSelection } from "@/components/scope/useTraffic";
import { useTranscripts } from "@/components/scope/useTranscripts";
import { useTuner } from "@/components/scope/useTuner";
import { useWeather } from "@/components/scope/useWeather";
import {
  AirportPicker,
  type SelectedAirport,
} from "@/components/shell/AirportPicker";
import { AircraftPanel } from "@/components/shell/AircraftPanel";
import { TranscriptPanel } from "@/components/shell/TranscriptPanel";
import { TunerBar } from "@/components/shell/TunerBar";
import { WeatherBar } from "@/components/shell/WeatherBar";
import { loadAirportPositions } from "@/lib/airportIndex";
import type { Frequency } from "@/lib/airspace";
import { buildCandidateSet, type TunedField } from "@/lib/candidates";
import { DEFAULT_ZOOM } from "@/lib/constants";
import type { Feed } from "@/lib/feeds";
import { loadRunwayIndex } from "@/lib/runwayIndex";

/**
 * Published frequencies, loaded once and shared.
 *
 * Needed both for the airport panel and for the candidate set, so it is worth
 * caching across both rather than fetching per use.
 */
let frequenciesCache: Promise<Record<string, Frequency[]>> | null = null;
function loadFrequencies(): Promise<Record<string, Frequency[]>> {
  frequenciesCache ??= fetch("/data/frequencies.json")
    .then((response) => response.json() as Promise<Record<string, Frequency[]>>)
    .catch(() => {
      frequenciesCache = null;
      return {};
    });
  return frequenciesCache;
}

/**
 * The four regions, and the map they all read from.
 *
 * State lives here rather than inside the scope because the regions around it
 * are views onto the same viewport — and because the transcript needs the
 * traffic picture. Which aircraft are actually in the air is what turns a
 * garbled transcript into a named target, so the two cannot live apart.
 *
 *   ┌──────────────────────────────────────┐
 *   │ WeatherBar                           │
 *   ├───────────────────────┬──────────────┤
 *   │ Scope                 │ Transcript   │
 *   ├───────────────────────┴──────────────┤
 *   │ TunerBar                             │
 *   └──────────────────────────────────────┘
 */
export function Cockpit() {
  const mapRef = useRef<MapRef>(null);
  const [mapReady, setMapReady] = useState(false);
  const [selected, setSelected] = useState<SelectedAirport | AircraftSelection | null>(null);
  const airport = selected && "ident" in selected ? selected : null;
  const aircraft = selected && "id" in selected ? selected : null;
  const [frequencies, setFrequencies] = useState<Frequency[]>([]);
  const [transcribing, setTranscribing] = useState(true);

  const weather = useWeather(mapRef, mapReady);
  const tuner = useTuner();
  const feedAirport = tuner.feed?.airport ?? null;
  const [loadedField, setLoadedField] = useState<TunedField | null>(null);
  // Invalidate synchronously, before the new field's effect or indexes load.
  const field = loadedField?.ident === feedAirport ? loadedField : null;
  const { traffic, pictureFor, selectedContact, locate } = useTraffic(
    mapRef, mapReady, field?.position ?? null, aircraft?.id ?? null,
  );

  useEffect(() => {
    if (!feedAirport) return;
    let current = true;
    void Promise.all([
      loadRunwayIndex(),
      loadFrequencies(),
      loadAirportPositions(),
    ]).then(([runways, allFrequencies, positions]) => {
      if (!current) return;
      const position = positions.get(feedAirport);
      if (!position) return;
      setLoadedField({
        ident: feedAirport,
        position,
        runways: runways.get(feedAirport) ?? [],
        frequencies: allFrequencies[feedAirport] ?? [],
      });
    });
    return () => {
      current = false;
    };
  }, [feedAirport]);

  const segmenter = useSegmenter(
    tuner.worklet,
    tuner.feed?.mount ?? null,
    tuner.error,
    transcribing,
    (clip) => field
      ? buildCandidateSet(clip, tuner.feed, field, pictureFor(field.position))
      : null,
  );
  const replay = useReplay(segmenter.transmissions, tuner.duckGain);
  const transcripts = useTranscripts(segmenter.transmissions, transcribing, tuner.feed?.mount ?? null);

  useEffect(() => {
    if (!airport) return;
    let current = true;
    void loadFrequencies().then((all) => {
      if (current) setFrequencies(all[airport.ident] ?? []);
    });
    return () => {
      current = false;
    };
  }, [airport]);

  function showAircraft(target: AircraftSelection, fromMap = false) {
    setSelected(target);
    const center = locate(target.id);
    const map = mapRef.current;
    if (center && map) {
      // Leave a map click in place unless the panel would hide the target.
      if (fromMap && map.project(center).x >= 350) return;
      map.easeTo({
        center,
        zoom: fromMap ? map.getZoom() : Math.max(DEFAULT_ZOOM, map.getZoom()),
        offset: [Math.min(160, map.getContainer().clientWidth / 4), 0],
        duration: 450,
      });
    }
  }

  const handleTune = useCallback(
    (feed: Feed) => {
      tuner.tune(feed);
      setSelected(null);
    },
    [tuner],
  );

  return (
    <div className="flex h-full flex-col">
      <WeatherBar weather={weather} />

      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1 bg-scope-void">
          <Scope
            mapRef={mapRef}
            onReady={setMapReady}
            onSelectAirport={setSelected}
            onSelectAircraft={(target) => showAircraft(target, true)}
            traffic={traffic}
          />

          {aircraft ? (
            <AircraftPanel
              key={aircraft.id}
              selection={aircraft}
              contact={selectedContact}
              transmissions={segmenter.transmissions}
              transcripts={transcripts}
              replay={replay}
              onClose={() => setSelected(null)}
            />
          ) : null}

          {airport ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10">
              <AirportPicker
                airport={airport}
                frequencies={frequencies}
                tunedMount={tuner.feed?.mount ?? null}
                onTune={handleTune}
                onClose={() => setSelected(null)}
              />
            </div>
          ) : null}
        </main>

        <TranscriptPanel
          tuner={tuner}
          segmenter={segmenter}
          replay={replay}
          onSelectAircraft={showAircraft}
          transcripts={transcripts}
          transcribing={transcribing}
          onTranscribingChange={setTranscribing}
        />
      </div>

      <TunerBar tuner={tuner} />
    </div>
  );
}
