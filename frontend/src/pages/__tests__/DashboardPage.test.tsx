import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { analysisFixture, multiTopicFixture } from "../../test/fixtures";
import { ApiError } from "../../services/apiError";
import type { AnalysisResponse } from "../../types/api";
import { DashboardPage } from "../DashboardPage";

function renderResult(result: AnalysisResponse, onUploadAnother = vi.fn()) {
  return render(<DashboardPage state={{ status: "success", data: result }} onUploadAnother={onUploadAnother} />);
}

describe("DashboardPage: success", () => {
  it("shows average score, pass rate, student count and question count from the response", () => {
    renderResult(analysisFixture);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Results: class-a.csv");
    const metrics = screen.getByRole("region", { name: "Key metrics" });
    const stat = (label: string) => within(metrics).getByText(label).closest("div");
    expect(stat("Average score")).toHaveTextContent("56.3%");
    expect(stat("Average score")).toHaveTextContent("36 of 64 marks");
    expect(stat("Pass rate")).toHaveTextContent("50.0%");
    expect(stat("Pass rate")).toHaveTextContent("2 of 4 passed");
    expect(stat("Students")).toHaveTextContent("4");
    expect(stat("Questions")).toHaveTextContent("3");
    expect(stat("Highest score")).toHaveTextContent("100.0%");
    expect(stat("Lowest score")).toHaveTextContent("12.5%");
    expect(stat("Median student score")).toHaveTextContent("56.3%");
  });

  it("renders the anonymous student table", () => {
    renderResult(analysisFixture);
    const students = screen.getByRole("region", { name: "Student results, ranked" });
    expect(within(students).getAllByRole("row")).toHaveLength(5); // header + 4
    expect(within(students).getByRole("cell", { name: "S01" })).toBeInTheDocument();
  });

  it("gives each chart a text summary and a data table, and hides the graphic from assistive tech", () => {
    const { container } = renderResult(multiTopicFixture);
    for (const name of ["Score distribution", "Question difficulty", "Topic performance"]) {
      const figure = screen.getByRole("figure", { name });
      expect(figure).toHaveAccessibleDescription(/\S/);
      expect(within(figure).getByText("View data as a table")).toBeInTheDocument();
    }
    expect(screen.getByRole("figure", { name: "Topic performance" })).toHaveAccessibleDescription(
      /Strongest: Algebra \(85\.0%\)\. Weakest: Geometry \(25\.0%\)/,
    );
    expect(screen.getByRole("figure", { name: "Question difficulty" })).toHaveAccessibleDescription(
      "5 questions: 1 easy, 1 medium, 2 hard, 1 not classified.",
    );
    expect(container.querySelectorAll(".chart__plot[aria-hidden='true']")).toHaveLength(3);
  });

  it("lists weak topics with the gap to the average and flags those needing attention", () => {
    renderResult(multiTopicFixture);
    const insights = screen.getByRole("region", { name: "Weak-topic insights" });
    const list = within(insights).getByRole("list", { name: /Weakest topics/ });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2); // Geometry 25 and Statistics 50 are below 60; Calculus has too few responses
    expect(items[0]).toHaveTextContent("Geometry");
    expect(items[0]).toHaveTextContent("35 points below the overall average of 60.0%");
    expect(items[0]).toHaveTextContent("Needs attention");
    expect(items[0]).toHaveTextContent("2 of its 2 questions are classed as hard");
    expect(items[1]).toHaveTextContent("Statistics");
    expect(items[1]).not.toHaveTextContent("Needs attention");
    expect(within(insights).getByText(/Not compared \(too few responses\): Calculus/)).toBeInTheDocument();
    expect(within(insights).getByText(/Q3/)).toBeInTheDocument();
  });

  it("withholds the student table and distribution, showing the server note, when the sample is too small", () => {
    const small: AnalysisResponse = {
      ...analysisFixture,
      students: { ...analysisFixture.students, sufficient: false, median_percentage: null, note: "Only 2 students: class statistics are unreliable." },
      anonymous_students: { n_students: 2, sufficient: false, note: "Too few students to show individual results.", table: [], distribution: [] },
    };
    renderResult(small);
    expect(screen.queryByRole("region", { name: "Student results, ranked" })).not.toBeInTheDocument();
    expect(screen.queryByRole("figure", { name: "Score distribution" })).not.toBeInTheDocument();
    expect(screen.getByText("Too few students to show individual results.")).toBeInTheDocument();
    expect(screen.getByText("Only 2 students: class statistics are unreliable.")).toBeInTheDocument();
  });

  it("shows a dash for null statistics", () => {
    renderResult({
      ...analysisFixture,
      overall: { ...analysisFixture.overall, percentage: null },
      students: { ...analysisFixture.students, median_percentage: null, pass_rate_percent: null, highest_percentage: null, lowest_percentage: null },
    });
    const metrics = screen.getByRole("region", { name: "Key metrics" });
    expect(within(metrics).getAllByText("—").length).toBeGreaterThanOrEqual(4);
  });

  it("labels questions without enough responses instead of inventing a difficulty", () => {
    renderResult(analysisFixture);
    const questions = screen.getByRole("region", { name: "Results for each question" });
    expect(within(questions).getByText("Medium")).toBeInTheDocument();
    expect(within(questions).getByText("Not enough responses")).toBeInTheDocument();
  });

  it("calls onUploadAnother", async () => {
    const onUploadAnother = vi.fn();
    renderResult(analysisFixture, onUploadAnother);
    await userEvent.click(screen.getByRole("button", { name: "Upload another file" }));
    expect(onUploadAnother).toHaveBeenCalled();
  });
});

describe("DashboardPage: QA regressions", () => {
  it("shows fractional settings exactly instead of rounding them", () => {
    renderResult({
      ...analysisFixture,
      students: { ...analysisFixture.students, pass_mark_percent: 37.5 },
      config: { ...analysisFixture.config, easy_threshold_percent: 72.5, hard_threshold_percent: 33.5 },
    });
    expect(screen.getByText(/pass mark 37\.5%/)).toBeInTheDocument();
    expect(screen.getByText(/Easy at 72\.5% or above; hard below 33\.5%/)).toBeInTheDocument();
  });

  it("uses singular wording and never 'less than nothing' for tiny gaps in the insights", () => {
    const result: AnalysisResponse = {
      ...multiTopicFixture,
      overall: { ...multiTopicFixture.overall, percentage: 51 },
      topics: multiTopicFixture.topics.map((t) =>
        t.topic === "Statistics" ? { ...t, success_rate_percent: 50 } : t.topic === "Geometry" ? { ...t, success_rate_percent: 50.97 } : t,
      ),
    };
    renderResult(result);
    const insights = screen.getByRole("region", { name: "Weak-topic insights" });
    expect(within(insights).getByText(/1 point below the overall average/)).toBeInTheDocument();
    expect(within(insights).getByText(/less than 0\.1 points below/)).toBeInTheDocument();
    expect(insights).not.toHaveTextContent(/(?<![\d.])[01] points/);
  });
});

describe("DashboardPage: other states", () => {
  it("shows a loading state", () => {
    render(<DashboardPage state={{ status: "loading" }} onUploadAnother={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading results…");
  });

  it("shows the API error and offers a retry for network failures", async () => {
    const onRetry = vi.fn();
    const error = new ApiError({ kind: "network", message: "Could not reach the server." });
    render(<DashboardPage state={{ status: "error", error }} onUploadAnother={vi.fn()} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("shows an empty state when the analysis contains no responses", async () => {
    const onUploadAnother = vi.fn();
    const empty: AnalysisResponse = {
      ...analysisFixture,
      overall: { ...analysisFixture.overall, percentage: null, n_responses: 0, n_students: 0, n_questions: 0 },
      questions: [],
      topics: [],
    };
    renderResult(empty, onUploadAnother);
    expect(screen.getByText("There is nothing to chart")).toBeInTheDocument();
    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Upload another file" })[1]);
    expect(onUploadAnother).toHaveBeenCalled();
  });

  it("shows a prompt to upload when there is no request yet", () => {
    render(<DashboardPage state={{ status: "idle" }} onUploadAnother={vi.fn()} />);
    expect(screen.getByText("No results yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload quiz results" })).toBeInTheDocument();
  });
});
