import { analysisFixture, multiTopicFixture } from "../../test/fixtures";
import {
  describeDifficulty,
  describeDistribution,
  describeTopics,
  difficultyData,
  distributionData,
  topicData,
} from "../chartData";

describe("chart data and text alternatives", () => {
  it("describes the distribution in words", () => {
    expect(describeDistribution(distributionData(analysisFixture))).toBe(
      "4 students across 2 score bands: 2 students in 0–49%; 2 students in 50–100%. Every band has the same number of students.",
    );
  });

  it("handles an empty distribution", () => {
    expect(describeDistribution([])).toBe("No students to show.");
  });

  it("marks low-sample topics on the axis label and skips them in the summary range", () => {
    const data = topicData(multiTopicFixture);
    expect(data.find((d) => d.topic === "Calculus")?.label).toBe("Calculus *");
    const text = describeTopics(data, 60);
    expect(text).toContain("Strongest: Algebra (85.0%). Weakest: Geometry (25.0%).");
    expect(text).toContain("The overall average is 60.0%.");
    expect(text).toContain("1 topic has too few responses to compare.");
  });

  it("copes with topics that are all too small to compare, and with none", () => {
    const small = topicData({ ...analysisFixture, topics: [{ ...analysisFixture.topics[0], sufficient: false }] });
    expect(describeTopics(small, null)).toContain("too few responses to compare");
    expect(describeTopics([], null)).toBe("No topics to show.");
  });

  it("summarises difficulty counts", () => {
    expect(describeDifficulty(difficultyData({ easy: 1, medium: 0, hard: 2, unclassified: 0 }))).toBe(
      "3 questions: 1 easy, 0 medium, 2 hard, 0 not classified.",
    );
    expect(describeDifficulty(difficultyData({ easy: 0, medium: 0, hard: 0, unclassified: 0 }))).toBe("No questions to show.");
  });
});
