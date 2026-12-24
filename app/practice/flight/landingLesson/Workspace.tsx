import { Chart } from "../crossCountry/Chart";
import { layout as crossCountry } from "../crossCountry/Workspace";
import { region } from "../crossCountry/scenery";
import { localLayout } from "../outbound/FlightDeck";
import { SharedDeck, type Layout } from "../outbound/SharedDeck";
import { AdditionalRegion } from "../outside/Region";
import { departureLayout } from "./Departure";
import { Stand } from "./Stand";
import { WestTaxi } from "./WestTaxi";
import { decisions, useStations, type Controls } from "./controls";

function Brief({ controls: { seat: { plan, objective } } }: { controls: Controls }) {
  return <details className="border-t border-border text-sm leading-5 wrap-anywhere">
    <summary className="min-h-11 cursor-pointer py-3 text-[#acf2ff]">Your landing objective{plan && " and plan"}</summary>
    <p>Watch the midpoint between the {objective.aim === "blocks" ? "broad white blocks" : "2 and 7"} on 27.</p>
    {objective.workload && <p className="mt-2 whitespace-pre-wrap">{objective.workload}</p>}
    {plan && <div className="mt-2 space-y-2 whitespace-pre-wrap">
      <p>{plan.route === "home" ? "Return to Copper Lake" : "One more circuit"} · {plan.reason}</p>
      <p>{plan.next}</p>
    </div>}
  </details>;
}

function decorate(layout: Layout, controls: Controls): Layout {
  const { entered, notice, atStand, station } = controls.seat;
  const returning = station.kind === "depart" && station.plan.route === "home";
  const prefix = station.kind + "-" + entered + "-";
  return {
    ...layout, cardPage: prefix + (atStand ? "stand" : (layout.cardPage ?? "")),
    chartPage: prefix + (layout.chartPage ?? ""),
    chart: returning || atStand ? <>
      {layout.chart}
      <details>
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-[#acf2ff]">En route · Bridge to Copper Lake</summary>
        <Chart returnLeg />
      </details>
    </> : layout.chart,
    card: editing => <div className="space-y-3">
      {atStand ? <Stand controls={controls} editing={editing} card={layout.card} /> : layout.card(editing)}
      {!editing && <Brief controls={controls} />}
    </div>,
    receiver: radio => <>
      {notice && <p role="status" className="px-2 py-1 text-sm text-accent-bright">{notice}</p>}
      {layout.receiver(radio)}
    </>,
  };
}

function Panel(controls: Controls) {
  const { seat: { station: s, entered, notice } } = controls;
  const stations = useStations(controls);
  const decide = decisions(controls);
  let layout: Layout;
  switch (s.kind) {
    case "taxi":
      return <>
        {notice && <p role="status" className="px-2 py-1 text-sm text-accent-bright">{notice}</p>}
        <WestTaxi controls={{ ...stations.taxi, seat: s.view }} plan={s.plan.route} entered={entered}
          ready={s.ready} onTower={() => decide({ kind: "callTower" }, "step")} />
      </>;
    case "route":
      layout = crossCountry({ ...stations.route, seat: s.view }, s.service);
      break;
    case "circuit":
      layout = s.view.stage === "inbound"
        ? localLayout({ ...stations.circuit, ...s.view, circuit: true })
        : localLayout({ ...stations.circuit, ...s.view });
      break;
    case "depart":
      layout = departureLayout({ ...stations.depart, ...s.view, canReturn: false }, s.plan.route,
        () => decide({ kind: s.plan.route === "pattern" ? "joinPattern" : "beginHomeward" }));
      break;
  }
  return <SharedDeck {...decorate(layout, controls)} />;
}

export default function Workspace(controls: Controls) {
  return <AdditionalRegion value={region}><Panel {...controls} /></AdditionalRegion>;
}
