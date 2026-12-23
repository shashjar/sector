// How long should a marker be projected along its last reported track?
// Run: node scripts/traffic-projection.mts
// Synthetic flights on a flat plane, in nautical miles. Reads no traffic.
const STEP = 0.1;
const EXPIRES = 30;
const REFRESH = 10;

type Leg = [seconds: number, degreesPerSecond: number];
interface Point { x: number; y: number; track: number }

const radians = (degrees: number) => degrees * Math.PI / 180;
const turn = (degrees: number, rate: number): Leg => [degrees / rate, rate];

function fly(knots: number, legs: Leg[]) {
  const path: Point[] = [];
  let x = 0, y = 0, track = 0;
  for (const [seconds, rate] of legs) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      path.push({ x, y, track });
      track += rate * STEP;
      x += Math.sin(radians(track)) * knots / 3600 * STEP;
      y += Math.cos(radians(track)) * knots / 3600 * STEP;
    }
  }
  return { path, knots };
}

const circuit = (rate: number): Leg[] => Array.from({ length: 4 }, (): Leg[] => [
  [60, 0], turn(90, rate), [25, 0], turn(90, rate), [100, 0], turn(90, rate), [25, 0], turn(90, rate), [50, 0],
]).flat();

const flights = {
  "Pattern, 90 kt, 6°/s turns": fly(90, circuit(6)),
  "Pattern, 100 kt, 3°/s turns": fly(100, circuit(3)),
  "Vectors, 180 kt, 3°/s turns": fly(180, [[90, 0], turn(60, 3), [60, 0], turn(90, 3), [90, 0], turn(30, 3), [120, 0]]),
  "Cruise, 450 kt": fly(450, [[600, 0]]),
  "Circling, 100 kt, 12°/s": fly(100, [[600, 12]]),
};

const policies = {
  "since fetch (before)": (_age: number, elapsed: number) => elapsed,
  "full age": (age: number, elapsed: number) => age + elapsed,
  "10 s cap": (age: number, elapsed: number) => Math.min(10, age + elapsed),
  "15 s cap": (age: number, elapsed: number) => Math.min(15, age + elapsed),
  "20 s cap": (age: number, elapsed: number) => Math.min(20, age + elapsed),
};

for (const [group, ages] of Object.entries({ "0-5 s old": [0, 1, 2, 3, 4, 5], "10-20 s old": [10, 12, 15, 18, 20] })) {
  for (const [flight, { path, knots }] of Object.entries(flights)) {
    for (const [policy, projected] of Object.entries(policies)) {
      const errors: number[] = [];
      for (const age of ages) {
        for (let elapsed = 0; elapsed < REFRESH && age + elapsed < EXPIRES; elapsed++) {
          for (let i = EXPIRES / STEP; i < path.length; i += 7) {
            const report = path[i - Math.round((age + elapsed) / STEP)];
            const distance = projected(age, elapsed) * knots / 3600;
            errors.push(Math.hypot(
              report.x + Math.sin(radians(report.track)) * distance - path[i].x,
              report.y + Math.cos(radians(report.track)) * distance - path[i].y,
            ));
          }
        }
      }
      errors.sort((a, b) => a - b);
      const mean = errors.reduce((sum, error) => sum + error, 0) / errors.length;
      console.log([group, flight, policy, `mean ${mean.toFixed(2)}`,
        `p95 ${errors[Math.floor(errors.length * 0.95)].toFixed(2)}`].join(" | "));
    }
  }
}
