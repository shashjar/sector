import type { LegValues } from "@/lib/practice/navlog";

export function decimal(value: number, places = 1) {
  if (value === 0) return "0";
  if (Math.abs(value) < 0.5 * 10 ** -places || Math.abs(value) >= 1e6) {
    // A small positive speed or burn must not appear to be zero.
    return Number(value.toPrecision(3)).toString();
  }
  return value.toFixed(places);
}

export function bearing(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return (rounded % 360).toFixed(1).padStart(5, "0");
}

export function display(key: keyof LegValues, value: number) {
  if (key === "heading") return bearing(value);
  if (key === "correction") return value ? `${decimal(Math.abs(value))} ${value < 0 ? "L" : "R"}` : "0";
  return decimal(value, key === "fuelGal" ? 2 : 1);
}

export function delta(key: keyof LegValues, value: number) {
  const places = key === "fuelGal" ? 2 : 1;
  if (Math.abs(value) < 1e-9) return "0";
  const sign = value > 0 ? "+" : "−";
  const magnitude = Math.abs(value);
  return sign + decimal(magnitude, places);
}
