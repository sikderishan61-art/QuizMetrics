import { formatBytes, formatNumber, formatPercent } from "../format";

describe("formatPercent", () => {
  it("formats numbers with one decimal by default", () => {
    expect(formatPercent(56.25)).toBe("56.3%");
    expect(formatPercent(50, 0)).toBe("50%");
  });
  it("shows a dash for null or undefined", () => {
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");
  });
});

describe("formatNumber / formatBytes", () => {
  it("adds separators and trims decimals", () => {
    expect(formatNumber(1234567.891)).toBe("1,234,567.89");
    expect(formatNumber(null)).toBe("—");
  });
  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
