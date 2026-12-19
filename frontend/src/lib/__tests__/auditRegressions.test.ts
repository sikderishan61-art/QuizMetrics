import { describeDistribution, topicData } from "../chartData";
import { formatSetting } from "../format";
import { describeGap } from "../insights";
import { multiTopicFixture } from "../../test/fixtures";
import { truncateLabel } from "../../components/charts/TopicPerformanceChart";

describe("QA regression: settings are shown exactly as configured", () => {
  it.each([
    [37.5, "37.5%"],
    [72.5, "72.5%"],
    [50, "50%"],
    [0, "0%"],
    [100, "100%"],
  ])("formatSetting(%s)", (value, text) => expect(formatSetting(value)).toBe(text));

  it("shows a dash for a missing value", () => {
    expect(formatSetting(null)).toBe("—");
    expect(formatSetting(undefined)).toBe("—");
  });
});

describe("QA regression: gap wording", () => {
  it.each([
    [35, "35 points"],
    [1, "1 point"],
    [1.04, "1 point"],
    [1.5, "1.5 points"],
    [0.04, "less than 0.1 points"],
    [0.05, "0.1 points"],
    [12.34, "12.3 points"],
  ])("describeGap(%s)", (gap, text) => expect(describeGap(gap)).toBe(text));
});

describe("QA regression: distribution text never claims a unique largest group on a tie", () => {
  const band = (name: string, students: number) => ({ band: name, students });

  it("names one largest group when there is one", () => {
    expect(describeDistribution([band("A", 1), band("B", 3)])).toMatch(/The largest group is B\.$/);
  });

  it("names tied groups", () => {
    expect(describeDistribution([band("A", 3), band("B", 3), band("C", 1)])).toMatch(
      /The largest groups, tied, are A and B\.$/,
    );
  });

  it("says so when every band is equal", () => {
    expect(describeDistribution([band("A", 2), band("B", 2)])).toMatch(/Every band has the same number of students\.$/);
  });

  it("does not say 'every band is equal' for a single band", () => {
    expect(describeDistribution([band("All", 5)])).toMatch(/The largest group is All\.$/);
  });
});

describe("QA regression: topic chart labels", () => {
  it("shortens long names to one line with an ellipsis and keeps short names intact", () => {
    expect(truncateLabel("Algebra", 14)).toBe("Algebra");
    const long = truncateLabel("Quadratic Equations and Inequalities (Advanced Level)", 22);
    expect(long).toHaveLength(22);
    expect(long.endsWith("…")).toBe(true);
  });

  it("marks low-sample topics with * on the axis label while the data keeps the real name", () => {
    const calculus = topicData(multiTopicFixture).find((d) => d.topic === "Calculus");
    expect(calculus).toMatchObject({ label: "Calculus *", topic: "Calculus", sufficient: false });
  });
});
