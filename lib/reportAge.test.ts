import { expect, test } from "vitest";
import { reportAge } from "./reportAge";

test("uses elapsed minutes across dates and avoids negative ages on clock skew", () => {
  const epoch = Date.UTC(2026, 11, 31, 23, 59, 59);
  expect(reportAge(epoch, epoch - 1)).toBe("Age unknown");
  expect(reportAge(NaN, epoch)).toBe("Age unknown");
  expect(reportAge(epoch, epoch + 59_999)).toBe("Less than 1 min ago");
  expect(reportAge(epoch, epoch + 60_000)).toBe("1 min ago");
  expect(reportAge(epoch, epoch + 3_600_000)).toBe("1 hr ago");
  expect(reportAge(epoch, epoch + 9_900_000)).toBe("2 hr 45 min ago");
});
