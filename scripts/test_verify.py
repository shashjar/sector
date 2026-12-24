from pathlib import Path
import unittest

from verify import BASELINE, FLIGHT_EDGES, selection


SPECS = {p.name.removesuffix(".spec.ts") for p in (Path(__file__).parents[1] / "tests").glob("*.spec.ts")}


class BrowserSelection(unittest.TestCase):
    def test_flight_entry_and_lazy_consumers(self):
        routes = {"flight-room", "flight-radio", "flight-parked", "flight-seat", "flight-ramp"}
        for path in ("app/practice/flight/FlightRoom.tsx", "app/practice/flight/preview.ts",
                     "lib/practice/flight/session/index.ts", "tests/flight-fixture/isolation.ts"):
            with self.subTest(path=path):
                selected = selection([path], SPECS)
                self.assertTrue(BASELINE | routes | {"flight-held"} <= selected)
                self.assertTrue(all(name.startswith("flight-") for name in selected - BASELINE))
        for path, required in {
            "app/practice/flight/Radio.tsx": routes,
            "app/practice/flight/GroundLesson.tsx": {"flight-ground", "flight-ramp"},
            "app/practice/flight/reach/ReachDeck.tsx": {"flight-reach", "flight-seat", "flight-ramp"},
            "tests/flight-fixture/mount.ts": {"flight-held", "flight-input", "flight-outside"},
            "tests/flight-fixture/seat/ready.ts": {"flight-reach", "flight-stack", "flight-airwork"},
            "tests/flight-fixture/Editor.tsx": {"flight-room"},
            "lib/practice/flight/projection/index.ts": {"flight-outside", "flight-interior", "flight-visibility"},
        }.items():
            with self.subTest(path=path):
                self.assertTrue(required | {"flight-room"} <= selection([path], SPECS))

    def test_continuous_flight_uses_real_radio_arrival_and_parking(self):
        for path in ("lib/practice/flight/homePhase/index.ts", "app/practice/flight/Finish.tsx",
                     "app/practice/flight/home/FinalState.tsx", "app/practice/flight/parking/EndChecks.tsx",
                     "lib/practice/flight/parking/motion.ts", "lib/practice/flight/reach/index.ts",
                     "tests/flight-fixture/arrival.ts", "app/practice/flight/outbound/Radio.tsx",
                     "lib/practice/flight/inboundPhase/view.ts", "app/practice/flight/Inbound.tsx",
                     "tests/flight-fixture/localFlight.ts", "lib/practice/flight/clearances.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-complete", selection([path], SPECS))

    def test_leaf_fixture_and_direct_edits_stay_focused(self):
        for path, name in {
            "app/practice/flight/trafficView/Traffic.tsx": "flight-visibility",
            "lib/practice/flight/pilotage/index.ts": "flight-pilotage",
            "tests/flight-fixture/trafficView.tsx": "flight-visibility",
            "tests/flight-radio.spec.ts": "flight-radio",
        }.items():
            with self.subTest(path=path):
                self.assertEqual(selection([path], SPECS), BASELINE | {"flight-room", name})
        for name in SPECS:
            self.assertIn(name, selection([f"tests/{name}.spec.ts"], SPECS))

    def test_optional_consumers_follow_checkout_inventory(self):
        # A helper may land before a feature or survive removal of its spec.
        clock = "tests/flight-fixture/manualFrames.ts"
        small = SPECS - {"flight-outbound", "flight-controller-voice", "flight-preparation", "flight-inbound",
                         "flight-complete", "flight-learn", "flight-stepped", "flight-diversion", "flight-voice", "flight-workload"}
        small.discard("flight-safety")
        small.discard("flight-cross-country")
        small.discard("flight-landing-lesson")
        small.discard("flight-performance")
        self.assertEqual(selection([clock], small), BASELINE | {"flight-room", "flight-ramp"})
        extended = SPECS | {"flight-outbound", "flight-controller-voice", "flight-review"}
        for path, name in {
            clock: "flight-outbound",
            "lib/practice/flight/outboundPhase/index.ts": "flight-outbound",
            "app/practice/flight/review/ReviewLink.tsx": "flight-review",
            "tests/practiceVoice.ts": "flight-controller-voice",
            "app/practice/flight/useControllerVoice.ts": "flight-controller-voice",
            "lib/practice/flight/controllerSpeech/index.ts": "flight-controller-voice",
        }.items():
            with self.subTest(path=path):
                self.assertIn(name, selection([path], extended))
        for targets in FLIGHT_EDGES.values():
            self.assertTrue({f"flight-{name}" for name in targets.split()} <= extended)
        with self.assertRaisesRegex(ValueError, "flight-room"):
            selection([clock], SPECS - {"flight-room"})

    def test_private_voice_consumers(self):
        for path in ("app/practice/flight/FlightVoice.tsx", "lib/practice/flight/voiceSession/index.ts",
                     "lib/practice/flight/controllerSpeech/index.ts", "app/practice/flight/room/attempt.ts",
                     "lib/practice/flight/session/adapters.ts", "tests/flight-fixture/mount.ts",
                     "app/practice/flight/outbound/Radio.tsx", "tests/flight-fixture/manualFrames.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-voice", selection([path], SPECS))
        self.assertTrue({"flight-voice", "flight-ptt"} <= selection(["app/practice/flight/PushToTalk.tsx"], SPECS))

    def test_clock_and_seat_consumers(self):
        available = SPECS | {"flight-stepped", "flight-diversion"}
        for path in ("app/practice/flight/room/attempt.ts", "tests/flight-fixture/manualFrames.ts",
                     "lib/practice/flight/inboundPhase/index.ts", "app/practice/flight/outbound/Book.tsx"):
            with self.subTest(path=path):
                self.assertTrue({"flight-learn", "flight-stepped", "flight-diversion"} <= selection([path], available))
        for path in ("lib/practice/flight/learning/index.ts", "app/practice/flight/stepped/Deck.tsx",
                     "app/practice/flight/DecisionView.tsx"):
            with self.subTest(path=path):
                self.assertTrue({"flight-learn", "flight-stepped"} <= selection([path], available))

    def test_arrival_decisions_and_sight(self):
        for path in ("app/practice/flight/FlightRoom.tsx", "lib/practice/flight/inboundPhase/index.ts",
                     "lib/practice/flight/arrivalRadio.ts", "tests/flight-fixture/localFlight.ts",
                     "app/practice/flight/outbound/Handling.tsx", "app/practice/flight/interior/OutsideFocus.tsx"):
            with self.subTest(path=path):
                self.assertIn("flight-inbound", selection([path], SPECS))
        for fixture in ("sight", "arrivalSight"):
            tests = selection([f"tests/flight-fixture/{fixture}.tsx"], SPECS)
            self.assertIn("flight-visibility", tests)

    def test_arrival_preparation(self):
        for path in ("lib/practice/flight/arrivalPrep/station.ts", "app/practice/flight/arrivalPrep/Pad.tsx",
                     "app/practice/flight/FlightRoom.tsx", "tests/flight-fixture/manualFrames.ts",
                     "lib/practice/flight/outboundPhase/aircraft.ts", "app/practice/flight/outbound/Handling.tsx",
                     "lib/practice/flight/airtime.ts", "lib/practice/flight/com.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-preparation", selection([path], SPECS))

    def test_workload(self):
        for path in ("lib/practice/flight/arrivalPrep/station.ts", "app/practice/flight/workload/Sequence.tsx",
                     "lib/practice/flight/learning/panel.ts", "tests/flight-fixture/preparation.ts",
                     "tests/flight-fixture/textSteps.ts", "lib/practice/flight/coach/index.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-workload", selection([path], SPECS))

    def test_flight_access(self):
        for path in ("app/practice/flight/ramp/ramp.module.css", "app/practice/flight/Ground.tsx",
                     "app/practice/flight/outbound/FlightDeck.tsx", "tests/flight-fixture/textSteps.ts",
                     "app/practice/flight/ParkedLesson.tsx", "app/practice/flight/FlightRoom.tsx"):
            with self.subTest(path=path):
                self.assertIn("flight-access", selection([path], SPECS))

    def test_safety(self):
        for path in ("tests/flight-cases/guard.ts",
                     "tests/flight-cases/pilot.ts",
                     "app/practice/flight/FlightRoom.tsx",
                     "lib/practice/flight/clearances.ts",
                     "tests/flight-fixture/manualFrames.ts",
                     "lib/practice/flight/homePhase/index.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-safety", selection([path], SPECS))

    def test_cross_country(self):
        for path in ("lib/practice/flight/crossCountry/copper/radio.ts",
                     "app/practice/flight/crossCountry/Chart.tsx",
                     "tests/flight-fixture/crossCountry.ts",
                     "app/practice/flight/outbound/SharedDeck.tsx",
                     "lib/practice/flight/arrivalPrep/index.ts",
                     "app/practice/flight/FlightRoom.tsx",
                     "tests/flight-fixture/manualFrames.ts",
                     "app/practice/flight/stack/useStack.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-cross-country", selection([path], SPECS))

    def test_landing_lesson(self):
        for path in ("lib/practice/flight/landingLesson/focus/index.ts",
                     "app/practice/flight/landingLesson/Stand.tsx",
                     "tests/flight-fixture/crossCountry.ts",
                     "tests/flight-fixture/repeatTaxi.ts",
                     "tests/flight-fixture/repeatDeparture.ts",
                     "app/practice/flight/ground-route/Overhead.tsx",
                     "lib/practice/flight/parking/shutdown.ts",
                     "app/practice/flight/FlightRoom.tsx",
                     "lib/practice/flight/rampPhase/index.ts",
                     "tests/flight-fixture/textSteps.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-landing-lesson", selection([path], SPECS))

    def test_performance(self):
        self.assertIn("flight-ramp", selection(["tests/flight-fixture/taxi.ts"], SPECS))
        self.assertIn("flight-complete", selection(["tests/flight-fixture/park.ts"], SPECS))
        for path in ("lib/practice/flight/renderBudget/index.ts",
                     "app/practice/flight/interior/Cockpit.tsx",
                     "app/practice/flight/outside/presentation.ts",
                     "app/practice/flight/reach/ReachDeck.tsx",
                     "tests/flight-fixture/quality.ts",
                     "tests/flight-fixture/taxi.ts",
                     "app/practice/flight/room/Clock.tsx",
                     "tests/flight-fixture/park.ts"):
            with self.subTest(path=path):
                self.assertIn("flight-performance", selection([path], SPECS))

    def test_shared_surfaces(self):
        offline = {"airport", "follow", "map", "map-link", "map-pick", "map-recovery", "readbacks", "receivers"}
        self.assertEqual(selection(["tests/offlineMap.ts"], SPECS), BASELINE | offline)
        for path, expected in {
            "app/page.tsx": {"map-view", "first-listen"},
            "components/scope/trails.ts": {"traffic-display", "traffic-status"},
            "components/shell/DistanceRings.tsx": {"map-guides"},
            "lib/runwayIndex.ts": {"airport", "runway-map"},
            "lib/phonetics.ts": {"context", "readbacks"},
            "lib/reportAge.ts": {"weather"},
            "app/layout.tsx": {"flight-room", "taxi"},
            "app/PageAnalytics.tsx": {"flight-radio", "flight-room"},
            "lib/pageView.ts": {"flight-room", "practice-home", "taxi"},
            "app/globals.css": {"flight-room", "traffic-zoom"},
            "components/shell/SessionBookmarks.tsx": {"bookmarks"},
            "components/shell/TransmissionCard.tsx": {"bookmarks", "readbacks"},
            "components/scope/Measurement.tsx": {"measure"},
            "components/scope/Scope.tsx": {"measure", "map"},
            "components/shell/savedAirports.ts": {"saved-airports"},
            "components/Cockpit.tsx": {"saved-airports", "shortcuts"},
            "components/scope/useWeather.ts": {"map", "map-recovery", "map-link", "airport", "weather"},
        }.items():
            with self.subTest(path=path):
                self.assertTrue(expected <= selection([path], SPECS))
        paths = ["tests/flight-fixture/Editor.tsx", "components/shell/SessionBookmarks.tsx"]
        self.assertEqual(selection(paths, SPECS), BASELINE | {"flight-room", "bookmarks"})
        self.assertEqual(selection([*paths, "tests/fixtures/clip.mp3"], SPECS), SPECS)
