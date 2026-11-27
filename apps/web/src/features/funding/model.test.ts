import { describe, expect, it } from "vitest";
import {
  acceptsPledges,
  barPercent,
  fieldErrors,
  goalSchema,
  pledgeSchema,
  rupiahDigits,
  supporterLabel,
} from "./model";

const pledge = {
  amount: 250_000,
  anonymous: false,
  displayName: "Andini Lestari",
  supporterType: "alumni",
  message: "",
  acknowledgeSimulation: true,
};

describe("funding progress", () => {
  it("F9.3 caps the bar at 100 but keeps lower values", () => {
    expect(barPercent(60)).toBe(60);
    expect(barPercent(140)).toBe(100);
    expect(barPercent(-5)).toBe(0);
  });

  it("F9.1 reads rupiah typed with dots or prefix", () => {
    expect(rupiahDigits("Rp4.500.000")).toBe(4_500_000);
    expect(rupiahDigits("")).toBeNaN();
  });

  it("F9.2 accepts pledges only while open and before the end date", () => {
    expect(acceptsPledges({ status: "open", openUntil: "2026-12-01" }, "2026-12-01")).toBe(true);
    expect(acceptsPledges({ status: "open", openUntil: "2026-11-30" }, "2026-12-01")).toBe(false);
    expect(acceptsPledges({ status: "closed", openUntil: "2026-12-31" }, "2026-12-01")).toBe(false);
  });

  it("F9.2 labels unknown supporter types as other", () => {
    expect(supporterLabel("small_sponsor")).toBe("Small sponsor");
    expect(supporterLabel("bank")).toBe("Other");
  });
});

describe("funding forms", () => {
  it("F9.1 keeps the goal target between Rp10.000 and Rp1.000.000.000", () => {
    const base = { title: "Transport vouchers", purpose: "", openUntil: "2026-12-31" };
    expect(goalSchema.safeParse({ ...base, targetAmount: 4_500_000 }).success).toBe(true);
    const low = goalSchema.safeParse({ ...base, targetAmount: 9_999 });
    expect(low.success).toBe(false);
    if (!low.success) expect(fieldErrors(low.error).targetAmount).toContain("Rp10.000");
    expect(goalSchema.safeParse({ ...base, targetAmount: Number.NaN }).success).toBe(false);
  });

  it("F9.2 requires the simulation acknowledgement", () => {
    const result = pledgeSchema.safeParse({ ...pledge, acknowledgeSimulation: false });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).acknowledgeSimulation).toBe(
        "Confirm that this pledge is a simulation.",
      );
  });

  it("F9.2 needs a name unless anonymous, and drops the name when anonymous", () => {
    const named = pledgeSchema.safeParse({ ...pledge, displayName: " " });
    expect(named.success).toBe(false);
    const anonymous = pledgeSchema.parse({ ...pledge, anonymous: true });
    expect(anonymous.displayName).toBe("");
  });

  it("F9.2 limits the message to 200 characters", () => {
    expect(pledgeSchema.safeParse({ ...pledge, message: "a".repeat(201) }).success).toBe(false);
  });
});
