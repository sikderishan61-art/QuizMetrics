import { EMPTY_OPTIONS, hasErrors, parseOptions } from "../options";

describe("parseOptions", () => {
  it("sends nothing when the form is empty", () => {
    const { options, errors } = parseOptions(EMPTY_OPTIONS);
    expect(options).toEqual({});
    expect(hasErrors(errors)).toBe(false);
  });

  it("maps filled fields to the backend parameter names", () => {
    const { options } = parseOptions({
      passMark: "60",
      missingPolicy: "zero",
      easyThreshold: "85",
      hardThreshold: "35.5",
    });
    expect(options).toEqual({
      pass_mark_percent: 60,
      missing_policy: "zero",
      easy_threshold_percent: 85,
      hard_threshold_percent: 35.5,
    });
  });

  it("rejects values outside 0–100 and non-numbers", () => {
    const { errors } = parseOptions({ ...EMPTY_OPTIONS, passMark: "101", easyThreshold: "abc" });
    expect(errors.passMark).toMatch(/between 0 and 100/);
    expect(errors.easyThreshold).toMatch(/number/);
  });

  it("requires the hard threshold to be below the easy threshold", () => {
    const { errors } = parseOptions({ ...EMPTY_OPTIONS, easyThreshold: "40", hardThreshold: "40" });
    expect(errors.hardThreshold).toMatch(/lower than the easy/);
  });
});
