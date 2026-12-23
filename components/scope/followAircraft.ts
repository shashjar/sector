import type { Map as MapLibreMap, MapLibreEvent } from "maplibre-gl";
import type { TrafficFrames } from "./useTraffic";

/** Leave the details sheet and the controls clear of the selected aircraft. */
export function followOffset(width: number, height: number, sheetTop: number): [number, number] {
  // On phones the sheet spans the map. Center between the toolbar and sheet.
  if (width < 520) return [0, (Math.min(128, sheetTop) + sheetTop - height) / 2];
  // The sidebar occupies 332px on the left. Map controls occupy 48px on the right.
  // Short landscape screens leave a clear pocket next to the basemap switcher.
  if (width < 740 && height < 300) return [142, 68 - height / 2];
  return [142, height < 240 ? 16 : 0];
}

/** Follow only the current selection. A new camera command takes control,
 * and a lost contact must be deliberately followed again if it returns. */
export function followAircraft(
  map: MapLibreMap,
  sheet: HTMLElement,
  traffic: TrafficFrames,
  id: string,
  onStop: () => void,
) {
  let stopped = false;
  let nextMove = 0;

  function stop() {
    if (stopped) return;
    stopped = true;
    onStop();
  }

  function moveStarted(event: MapLibreEvent) {
    // On an idle map, MapLibre's resize observer emits movestart with its
    // entries spread onto the event. Closing the guide shouldn't release follow.
    if ("0" in event && event[0] instanceof ResizeObserverEntry) return;
    if (!("followingAircraft" in event)) stop();
  }

  function update() {
    if (stopped) return;
    const contact = traffic.getSelection();
    if (contact?.aircraft.id !== id) return stop();
    const now = Date.now();
    if (now < nextMove) return;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const offset = followOffset(width, height, sheet.offsetTop);
    const center = contact.position;
    const point = map.project(center);
    const delta = Math.hypot(point.x - width / 2 - offset[0], point.y - height / 2 - offset[1]);
    // Avoid a stream of moveend events for tiny corrections at regional zoom.
    if (delta < 3) return;
    nextMove = now + 1000;
    map.easeTo({ center, offset, duration: 450 }, { followingAircraft: true });
  }

  const unsubscribe = traffic.subscribe(update);
  map.on("movestart", moveStarted);
  map.on("remove", stop);
  update();
  return () => {
    unsubscribe();
    map.off("movestart", moveStarted);
    map.off("remove", stop);
    if (!stopped && map.isEasing()) map.stop();
  };
}
