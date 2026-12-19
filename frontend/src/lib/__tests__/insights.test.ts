import { analysisFixture, multiTopicFixture } from "../../test/fixtures";
import type { AnalysisResponse } from "../../types/api";
import { deriveInsights } from "../insights";

describe("deriveInsights", () => {
  it("returns sufficient topics below the average, weakest first", () => {
    const { weakTopics } = deriveInsights(multiTopicFixture);
    expect(weakTopics.map((t) => t.topic)).toEqual(["Geometry", "Statistics"]);
    expect(weakTopics[0]).toMatchObject({ gap: 35, needsAttention: true, nQuestions: 2, nHardQuestions: 2 });
    expect(weakTopics[1].needsAttention).toBe(false); // 50% is above the 40% hard threshold
  });

  it("never compares topics the API flagged as insufficient", () => {
    const insights = deriveInsights(multiTopicFixture);
    expect(insights.weakTopics.map((t) => t.topic)).not.toContain("Calculus");
    expect(insights.lowSampleTopics).toEqual(["Calculus"]);
    expect(insights.comparableTopics).toBe(3);
  });

  it("limits weak topics to three", () => {
    const topics = ["A", "B", "C", "D", "E"].map((topic, i) => ({
      ...analysisFixture.topics[0],
      topic,
      success_rate_percent: 10 + i,
    }));
    const result: AnalysisResponse = { ...analysisFixture, topics };
    expect(deriveInsights(result).weakTopics.map((t) => t.topic)).toEqual(["A", "B", "C"]);
  });

  it("lists the hardest questions lowest success rate first", () => {
    expect(deriveInsights(multiTopicFixture).hardestQuestions.map((q) => q.question_id)).toEqual(["Q3", "Q2"]);
  });

  it("returns no weak topics when the overall average is unknown", () => {
    const result: AnalysisResponse = { ...multiTopicFixture, overall: { ...multiTopicFixture.overall, percentage: null } };
    expect(deriveInsights(result).weakTopics).toEqual([]);
  });

  it("returns no weak topics when every topic is at or above the average", () => {
    const result: AnalysisResponse = { ...analysisFixture, overall: { ...analysisFixture.overall, percentage: 50 } };
    expect(deriveInsights(result).weakTopics).toEqual([]);
  });
});
