import { fuel, parkedL, reserveL, type Bag, type solution } from "./sheet";

export type Field = keyof ReturnType<typeof solution>;
export const fields = [
  { name: "usableL", label: "Usable at ramp", unit: "L", places: 1 },
  { name: "mass", label: "Ramp mass", unit: "kg", places: 1 },
  { name: "moment", label: "Ramp moment", unit: "kg·m", places: 1 },
  { name: "cg", label: "Center of gravity", unit: "m aft", places: 3 },
  { name: "parkedL", label: "Usable at shutdown", unit: "L", places: 1 },
  { name: "reserveL", label: "Set aside as reserve", unit: "L", places: 1 },
] as const satisfies ReadonlyArray<{ name: Field; label: string; unit: string; places: number }>;

type Entry = {
  page: "estimate";
  bag: Bag;
  draft: Record<Field, string>;
  error?: { field: Field; message: string };
};
type Compared = {
  page: "compare" | "evidence";
  bag: Bag;
  attempt: Record<Field, number | null>;
};
export type Study = Entry | Compared;

// A matching quantity suggests a question, not a diagnosis of the learner.
export function question({ attempt }: Compared) {
  if (attempt.usableL === fuel.totalL) {
    return "You entered the total fuel. Where does the sheet already count the unusable portion?";
  }
  if (attempt.parkedL === parkedL - reserveL) {
    return `${attempt.parkedL} L matches the amount outside the reserve. Is the reserve still aboard at shutdown?`;
  }
  if (attempt.parkedL === parkedL + fuel.taxiL) {
    return `${attempt.parkedL} L would remain without start and taxi. When does this fuel plan begin?`;
  }
  return null;
}

export function startSheet(bag: Bag = 8): Entry {
  return { page: "estimate", bag, draft: { usableL: "", mass: "", moment: "", cg: "", reserveL: "", parkedL: "" } };
}

export function submit(entry: Entry): Study {
  const attempt: Compared["attempt"] = {
    usableL: null, mass: null, moment: null, cg: null, reserveL: null, parkedL: null,
  };
  let count = 0;
  for (const { name } of fields) {
    const value = entry.draft[name].trim();
    if (!value) continue;
    if (!/^(?:\d{1,6}(?:\.\d{1,6})?|\.\d{1,6})$/.test(value)) {
      return { ...entry, error: { field: name, message: "Digits and a decimal point only. Up to six digits on each side." } };
    }
    attempt[name] = Number(value);
    count++;
  }
  if (!count) {
    return { ...entry, error: { field: "usableL", message: "Try at least one estimate first. Other blanks will show as unknown." } };
  }
  return { page: "compare", bag: entry.bag, attempt };
}
