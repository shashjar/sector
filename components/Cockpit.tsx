"use client";

import { useContext, useEffect, useRef, useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";

import type { MapStatus } from "@/components/scope/MapFallback";
import { Scope } from "@/components/scope/Scope";
import { useAirportGuides } from "@/components/scope/useAirportGuides";
import { useReplay } from "@/components/scope/useReplay";
import { useSegmenter } from "@/components/scope/useSegmenter";
import { useTraffic, type AircraftSelection } from "@/components/scope/useTraffic";
import { useTranscripts } from "@/components/scope/useTranscripts";
import { useTranscriptionMode } from "@/components/scope/useTranscriptionMode";
import { useTuner } from "@/components/scope/useTuner";
import { useWeather } from "@/components/scope/useWeather";
import {
  AirportPicker,
  type SelectedAirport,
} from "@/components/shell/AirportPicker";
import { AircraftPanel } from "@/components/shell/AircraftPanel";
import { AirportSearch } from "@/components/shell/AirportSearch";
import { TranscriptPanel } from "@/components/shell/TranscriptPanel";
import { useTranscriptVisibility } from "@/components/shell/useTranscriptVisibility";
import { TunerBar } from "@/components/shell/TunerBar";
import { WeatherBar } from "@/components/shell/WeatherBar";
import { Settings } from "@/components/shell/Settings";
import { FirstListen, type Tour } from "@/components/shell/FirstListen";
import { rememberReceiver } from "@/components/shell/savedAirports";
import { useListeningShortcuts } from "@/components/shell/useListeningShortcuts";
import { PreferencesContext, useDisplaySettings } from "@/components/shell/preferences";
import { loadAirports, type Airport, type AirportCollection, type AirportIndex } from "@/lib/airportIndex";
import type { Frequency } from "@/lib/airspace";
import { buildCandidateSet, type TunedField } from "@/lib/candidates";
import { DEFAULT_AIRPORT, DEFAULT_ZOOM } from "@/lib/constants";
import type { Feed } from "@/lib/feeds";
import { NasrContext } from "./NasrContext";
import { nasrAt } from "@/lib/nasr";
import { loadRunwayIndex } from "@/lib/runwayIndex";

const EMPTY_AIRPORTS: AirportCollection = { type: "FeatureCollection", features: [] };

/**
 * Published frequencies, loaded once and shared.
 *
 * Needed both for the airport panel and for the candidate set, so it is worth
 * caching across both rather than fetching per use.
 */
const frequenciesCache = new Map<string, Promise<Record<string, Frequency[]> | null>>();
function loadFrequencies(base: string): Promise<Record<string, Frequency[]> | null> {
  const previous = frequenciesCache.get(base);
  if (previous) return previous;
  const request = fetch(base + "/frequencies.json")
    .then((response) => {
      if (!response.ok) throw new Error("Frequencies unavailable");
      return response.json() as Promise<Record<string, Frequency[]>>;
    })
    .catch(() => {
      frequenciesCache.delete(base);
      return null;
    });
  frequenciesCache.set(base, request);
  return request;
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
  const display = useDisplaySettings();
  const [cycle] = useState(() => nasrAt(Date.now()));
  return (
    <PreferencesContext value={display.value}>
      <NasrContext value={cycle}>
        <Instruments display={display} />
      </NasrContext>
    </PreferencesContext>
  );
}

function Instruments({ display }: { display: ReturnType<typeof useDisplaySettings> }) {
  const { base } = useContext(NasrContext);
  const mapRef = useRef<MapRef>(null);
  const guides = useAirportGuides(mapRef);
  const panel = useTranscriptVisibility();
  const panelToggle = useRef<HTMLButtonElement>(null);
  const [mapStatus, setMapStatus] = useState<MapStatus>("loading");
  const mapReady = mapStatus === "ready";
  const [selected, setSelected] = useState<SelectedAirport | AircraftSelection | null>(null);
  const [tour, setTour] = useState<Tour | null>(null);
  const airport = selected && "ident" in selected ? selected : null;
  const aircraft = selected && "id" in selected ? selected : null;
  const [frequencies, setFrequencies] = useState<Record<string, Frequency[]> | null>();
  const [airports, setAirports] = useState<AirportIndex | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const transcription = useTranscriptionMode();
  const transcribing = transcription.mode === "enabled";

  const tuner = useTuner();
  const [offeredFeed, setOfferedFeed] = useState<Feed | null>(null);
  const feedAirport = tuner.feed && airports?.byIdent.get(tuner.feed.airport);
  // A search may finish while MapLibre is still being imported. Honor the
  // latest choice before the traffic and weather watchers read the viewport.
  const pendingCenter = useRef<Airport | null>(null);
  useEffect(() => {
    if (!mapReady || !pendingCenter.current) return;
    const target = pendingCenter.current;
    pendingCenter.current = null;
    if (target.ident === (airport?.ident ?? feedAirport?.ident)) {
      mapRef.current?.jumpTo({ center: target.position });
    }
  }, [mapReady, airport, feedAirport]);
  const [weatherPinned, setWeatherPinned] = useState(false);
  const weather = useWeather(
    mapRef, mapStatus, airports,
    weatherPinned && feedAirport ? feedAirport.ident : airport?.ident ??
      (mapReady ? null : feedAirport?.ident ?? DEFAULT_AIRPORT),
    loadFailed,
  );
  const [loadedField, setLoadedField] = useState<TunedField | null>(null);
  // Invalidate synchronously, before the new field's effect or indexes load.
  const field = loadedField?.ident === feedAirport?.ident ? loadedField : null;
  const { traffic, pictureFor, locate } = useTraffic(
    mapRef, mapReady, field?.position ?? null, aircraft?.id ?? null,
  );

  useEffect(() => {
    if (loadFailed) return;
    let current = true;
    void loadAirports().then(
      (index) => { if (current) setAirports(index); },
      () => { if (current) setLoadFailed(true); },
    );
    return () => { current = false; };
  }, [loadFailed]);

  useEffect(() => {
    if (!feedAirport) return;
    let current = true;
    void Promise.all([
      loadRunwayIndex(),
      loadFrequencies(base),
    ]).then(([runways, allFrequencies]) => {
      if (!current) return;
      const { position, ident } = feedAirport;
      setLoadedField({
        ident,
        position,
        runways: runways.get(ident) ?? [],
        frequencies: allFrequencies?.[ident] ?? [],
      });
    });
    return () => {
      current = false;
    };
  }, [feedAirport, base]);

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
  useListeningShortcuts({
    KeyR() {
      const latest = segmenter.transmissions.at(-1);
      if (latest) replay.toggle(latest);
    },
    KeyM() {
      if (tuner.feed) tuner.setVolume({ ...tuner.volume, muted: !tuner.volume.muted });
    },
    KeyT() {
      panel.setVisible(!panel.visible);
      panelToggle.current?.focus();
    },
  });
  const { transcripts, manual, flagClip } = useTranscripts(
    segmenter.transmissions, transcription.mode, tuner.feed?.mount ?? null, transcription.onPause,
  );

  useEffect(() => {
    if (!airport) return;
    let current = true;
    void loadFrequencies(base).then((all) => {
      if (current) setFrequencies(all);
    });
    return () => {
      current = false;
    };
  }, [airport, base]);

  function showAircraft(target: AircraftSelection, fromMap = false) {
    if (panel.compact) panel.setVisible(false);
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

  function handleTune(feed: Feed) {
    rememberReceiver(feed);
    setOfferedFeed(null);
    if (feed.mount !== tuner.feed?.mount) {
      tuner.tune(feed);
    } else if (tuner.status === "blocked" || tuner.status === "unavailable") {
      tuner.retry();
    }
    setSelected(null);
  }

  function startGuide() {
    if (panel.compact) panel.setVisible(false);
    setTour("listening");
  }

  function pickTarget() {
    const map = mapRef.current;
    if (!map) return false;
    const bounds = map.getBounds();
    const center = map.project(map.getCenter());
    let choice: AircraftSelection | undefined;
    let nearest = Infinity;
    for (const { properties, geometry } of traffic.getFeatures().features) {
      const [lon, lat] = geometry.coordinates;
      if (!properties || !bounds.contains([lon, lat])) continue;
      const distance = center.dist(map.project([lon, lat]));
      if (distance >= nearest || !traffic.locate(properties.id)) continue;
      choice = { id: properties.id, callsign: properties.callsign };
      nearest = distance;
    }
    if (!choice) return false;
    showAircraft(choice);
    return true;
  }

  function showAirport(target: Airport, feed?: Feed) {
    if (feed) handleTune(feed);
    else setSelected(target);
    const map = mapRef.current;
    pendingCenter.current = map ? null : target;
    if (map) {
      map.easeTo({
        center: target.position,
        zoom: Math.max(DEFAULT_ZOOM, map.getZoom()),
        duration: 450,
      });
    }
  }

  const jfk = airports?.byIdent.get("KJFK");
  return (
    <div className="flex h-full flex-col">
      <WeatherBar
        settings={<Settings display={display} transcription={transcription} tuner={tuner} startGuide={startGuide}
          listening={!!tuner.feed || segmenter.transmissions.length > 0} />}
        weather={weather}
        tunedIdent={feedAirport?.ident}
        pinned={weatherPinned}
        onPinChange={setWeatherPinned}
      />

      {tour && <FirstListen stage={tour} change={setTour} tuner={tuner} traffic={traffic}
        mapStatus={mapStatus} transcribing={transcribing} aircraft={aircraft?.id} airport={airport?.ident}
        showJfk={jfk ? () => { showAirport(jfk); if (panel.compact) panel.setVisible(false); } : undefined}
        skipAudio={() => { setSelected(null); setTour("traffic"); }}
        pickTarget={pickTarget} />}

      <div className="relative flex min-h-0 flex-1">
        <main inert={panel.compact && panel.visible} className="@container relative min-w-0 flex-1 bg-scope-void">
          <AirportSearch
            airports={airports}
            loadFailed={loadFailed}
            onRetry={() => setLoadFailed(false)}
            tunedMount={tuner.feed?.mount ?? null}
            onChoose={showAirport}
          />
          <Scope
            guides={guides}
            airportIdent={airport?.ident}
            feed={tuner.feed ?? offeredFeed}
            onOfferFeed={setOfferedFeed}
            airports={airports?.collection ?? EMPTY_AIRPORTS}
            mapRef={mapRef}
            onStatus={setMapStatus}
            initialCenter={airport ? airports?.byIdent.get(airport.ident)?.position : feedAirport?.position}
            onSelectAirport={setSelected}
            onSelectAircraft={(target) => showAircraft(target, true)}
            traffic={traffic}
          />

          {aircraft ? (
            <AircraftPanel
              onFollow={tour && (tuner.feed || tour === "traffic") ? () => setTour("complete") : undefined}
              key={aircraft.id}
              selection={aircraft}
              mapRef={mapReady ? mapRef : null}
              traffic={traffic}
              transmissions={segmenter.transmissions}
              transcripts={transcripts}
              replay={replay}
              onClose={() => setSelected(null)}
            />
          ) : null}

          {airport ? (
            <AirportPicker
              guides={guides}
              mapReady={mapReady}
              key={airport.ident}
              hasClips={segmenter.transmissions.length > 0}
              airport={airport}
              position={airports?.byIdent.get(airport.ident)?.position}
              elevation={airports?.byIdent.get(airport.ident)?.elevationFt ?? null}
              frequencies={frequencies ? frequencies[airport.ident] ?? [] : frequencies}
              tunedMount={tuner.feed?.mount ?? null}
              onTune={handleTune}
              onClose={() => setSelected(null)}
            />
          ) : null}
        </main>

        <TranscriptPanel
          startGuide={tour ? undefined : startGuide}
          onFlag={flagClip}
          onListenFirstChange={listenFirst => display.update({ listenFirst })}
          manual={manual}
          visible={panel.visible}
          overlay={panel.compact}
          onClose={() => {
            panel.setVisible(false);
            panelToggle.current?.focus();
          }}
          tuner={tuner}
          segmenter={segmenter}
          replay={replay}
          onSelectAircraft={showAircraft}
          transcripts={transcripts}
          transcriptionMode={transcription.mode}
          onTranscribingChange={transcription.onChange}
        />
      </div>

      <TunerBar
        offeredFeed={offeredFeed}
        onListen={handleTune}
        onDismissOffer={() => setOfferedFeed(null)}
        segmenter={segmenter}
        tuner={tuner}
        onRecenter={() => {
          if (panel.compact) panel.setVisible(false);
          if (feedAirport) showAirport(feedAirport);
        }}
        panelControl={
          <button
            ref={panelToggle}
            type="button"
            aria-expanded={panel.visible}
            aria-controls="transmissions"
            onClick={() => panel.setVisible(!panel.visible)}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded border border-border-strong px-2.5 text-xs text-text hover:bg-surface-2 aria-expanded:border-accent/60 aria-expanded:text-accent-bright"
          >
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="1.5" y="2" width="15" height="14" rx="2" /><path d="M10.5 2v14" />
            </svg>
            {panel.compact && panel.visible ? "Map" : "Transcript"}
            {segmenter.transmissions.length > 0 && !panel.visible && (
              <span className="tnum text-accent-bright">{segmenter.transmissions.length}</span>
            )}
          </button>
        }
      />
    </div>
  );
}
