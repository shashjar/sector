import { field, trainer } from "../fixtures/localLesson";
import { attitude, fromBody, limitLook, worldPoint, type Pose } from "../projection";

// Magnified still observed from the same eye as the left seat. Pitch and
// the eye's offset change the sight angles relative to the airplane.
export const magnification = 10;
export function bridgeLook(pose: Pose) {
  const eye = worldPoint(fromBody(pose, trainer.eye));
  const aim = worldPoint([...field.landmarks.bridge, 11]).sub(eye).applyQuaternion(attitude(pose).invert());
  return limitLook({
    eyeM: trainer.eye, yawDeg: Math.atan2(aim.x, -aim.z) * 180 / Math.PI,
    downDeg: Math.atan2(-aim.y, Math.hypot(aim.x, aim.z)) * 180 / Math.PI,
  });
}
