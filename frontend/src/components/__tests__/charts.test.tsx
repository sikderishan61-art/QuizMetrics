import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { multiTopicFixture } from "../../test/fixtures";
import type { Insights } from "../../lib/insights";
import { deriveInsights } from "../../lib/insights";
import { DifficultyChart } from "../charts/DifficultyChart";
import { ScoreDistributionChart } from "../charts/ScoreDistributionChart";
import { TopicPerformanceChart } from "../charts/TopicPerformanceChart";
import { EmptyState } from "../EmptyState";
import { WeakTopicInsights } from "../WeakTopicInsights";

describe("chart figures", () => {
  it("topic chart exposes every topic and flag in its data table", async () => {
    render(<TopicPerformanceChart result={multiTopicFixture} />);
    const figure = screen.getByRole("figure", { name: "Topic performance" });
    await userEvent.click(within(figure).getByText("View data as a table"));
    const table = within(figure).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    expect(within(table).getByRole("cell", { name: "Geometry" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "Too few responses" })).toBeInTheDocument();
  });

  it("explains the * marker for low-sample topics in a visible footnote", () => {
    render(<TopicPerformanceChart result={multiTopicFixture} />);
    expect(screen.getByText(/Grey bar: too few responses/)).toBeVisible();
  });

  it("shows no footnote when every topic has enough responses", () => {
    render(<TopicPerformanceChart result={{ ...multiTopicFixture, topics: multiTopicFixture.topics.filter((t) => t.sufficient) }} />);
    expect(screen.queryByText(/Grey bar/)).not.toBeInTheDocument();
  });

  it("distribution chart table lists each band with its count", () => {
    render(<ScoreDistributionChart result={multiTopicFixture} />);
    const table = screen.getByRole("table", { hidden: true });
    expect(within(table).getByRole("cell", { name: "50–100%", hidden: true })).toBeInTheDocument();
  });

  it("difficulty chart table includes the unclassified group", () => {
    render(<DifficultyChart result={multiTopicFixture} />);
    expect(screen.getByRole("cell", { name: "Not classified", hidden: true })).toBeInTheDocument();
  });

  it("each figure's graphic is aria-hidden so only the text alternatives are announced", () => {
    const { container } = render(
      <>
        <TopicPerformanceChart result={multiTopicFixture} />
        <ScoreDistributionChart result={multiTopicFixture} />
        <DifficultyChart result={multiTopicFixture} />
      </>,
    );
    const plots = container.querySelectorAll(".chart__plot");
    expect(plots).toHaveLength(3);
    plots.forEach((plot) => expect(plot).toHaveAttribute("aria-hidden", "true"));
  });
});

describe("WeakTopicInsights", () => {
  const base: Insights = { average: 60, weakTopics: [], lowSampleTopics: [], hardestQuestions: [], comparableTopics: 3 };

  it("says so when nothing is weak", () => {
    render(<WeakTopicInsights insights={base} />);
    expect(screen.getByRole("status")).toHaveTextContent("No topic is below the overall average of 60.0%");
  });

  it("explains when no topic has enough data", () => {
    render(<WeakTopicInsights insights={{ ...base, comparableTopics: 0 }} />);
    expect(screen.getByRole("status")).toHaveTextContent("No topic has enough responses");
  });

  it("renders weak topics from real derived insights", () => {
    render(<WeakTopicInsights insights={deriveInsights(multiTopicFixture)} />);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Needs attention")).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("announces its title and shows an action", () => {
    render(<EmptyState title="Nothing here" action={<button type="button">Go</button>} />);
    expect(screen.getByRole("status")).toHaveTextContent("Nothing here");
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
  });
});
