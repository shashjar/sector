import { PerspectiveCamera } from "three";
import { expect, it } from "vitest";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { exercises, recording } from "@/lib/practice/flight/pilotage";
import { bridgeLook, magnification } from "@/lib/practice/flight/pilotage/view";
import { setCabinCamera, setCamera, viewport } from "@/lib/practice/flight/projection";
import { visibleCue } from "../outside/describe";
import { createShell } from "../outside/shell";

it.each(exercises)("keeps both towers in the magnified left-seat view for each %s observation", exercise => {
  const [e, n] = field.landmarks.bridge;
  const shell = createShell();
  const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera();
  shell.updateMatrixWorld(true);
  for (const { pose, weather } of recording(exercise).sights) {
    for (const width of [220, 266, 332]) {
      const area = viewport(width, width * 9 / 16);
      area.focal *= magnification;
      const look = bridgeLook(pose);
      setCamera(camera, pose, look, area);
      setCabinCamera(cabin, look, area);
      // Deck and tower dimensions from outside/terrain, through weather,
      // the cabin shell and the same clipping planes as the pilot.
      const seen = (eastM: number, upM = 11) =>
        visibleCue([e + eastM, n, upM], weather, area, camera, cabin, shell);
      expect(seen(0)?.x).toBeCloseTo(width / 2, 8);
      expect(seen(0)?.y).toBeCloseTo(area.height / 2, 8);
      expect(seen(156)!.x - seen(-156)!.x).toBeGreaterThan(18);
      expect(seen(82, 61)!.x - seen(-82, 61)!.x).toBeGreaterThan(9);
    }
  }
  shell.geometry.dispose();
  shell.material.dispose();
});
