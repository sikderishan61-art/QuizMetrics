import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Alert } from "../Alert";
import { BarList } from "../BarList";
import { Button } from "../Button";
import { DataTable } from "../DataTable";
import { DifficultyBadge } from "../DifficultyBadge";
import { ErrorBoundary } from "../ErrorBoundary";
import { ErrorPanel } from "../ErrorPanel";
import { LoadingState } from "../LoadingState";
import { ApiError } from "../../services/apiError";

describe("Button", () => {
  it("is disabled and busy while loading", () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("type", "button");
  });
});

describe("Alert and LoadingState", () => {
  it("errors use role=alert, other variants use role=status", () => {
    render(
      <>
        <Alert variant="error" title="Bad" />
        <Alert variant="info" title="FYI" />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Bad");
    expect(screen.getByRole("status")).toHaveTextContent("FYI");
  });

  it("LoadingState announces its label", () => {
    render(<LoadingState label="Analysing…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Analysing…");
  });
});

describe("DataTable", () => {
  const columns = [
    { header: "Name", cell: (r: { name: string; n: number }) => r.name },
    { header: "Count", cell: (r: { name: string; n: number }) => r.n, numeric: true },
  ];

  it("renders a named region with column headers and rows", () => {
    render(
      <DataTable caption="People" columns={columns} rows={[{ name: "Ada", n: 3 }]} getRowKey={(r) => r.name} />,
    );
    const region = screen.getByRole("region", { name: "People" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("columnheader", { name: "Count" })).toHaveAttribute("scope", "col");
    expect(within(region).getByRole("cell", { name: "Ada" })).toBeInTheDocument();
  });

  it("shows the empty message instead of an empty table", () => {
    render(<DataTable caption="People" columns={columns} rows={[]} getRowKey={(r) => r.name} emptyMessage="No people." />);
    expect(screen.getByText("No people.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("BarList and DifficultyBadge", () => {
  it("exposes values as text and hides the bars from assistive tech", () => {
    const { container } = render(<BarList unit="students" items={[{ label: "0–49%", value: 2 }, { label: "50–100%", value: 4 }]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
    expect(screen.getByText("0–49%")).toBeInTheDocument();
  });

  it("labels every difficulty in words, including unclassified", () => {
    render(
      <>
        <DifficultyBadge difficulty="easy" />
        <DifficultyBadge difficulty="hard" />
        <DifficultyBadge difficulty={null} />
      </>,
    );
    expect(screen.getByText("Easy")).toBeInTheDocument();
    expect(screen.getByText("Hard")).toBeInTheDocument();
    expect(screen.getByText("Not enough responses")).toBeInTheDocument();
  });
});

describe("ErrorPanel", () => {
  it("lists row and column problems for an invalid CSV", () => {
    const error = new ApiError({
      kind: "http",
      status: 422,
      code: "invalid_csv",
      message: "The CSV has 1 problem(s) in 1 row(s). Fix them and upload the file again.",
      details: {
        valid: false,
        summary: { total_rows: 3, valid_rows: 2, invalid_rows: 1, error_count: 1, error_counts: { negative_marks: 1 }, errors_truncated: false },
        errors: [{ code: "negative_marks", message: "marks_obtained cannot be negative.", row: 3, column: "marks_obtained", value: "-1" }],
      },
    });
    render(<ErrorPanel error={error} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The CSV has 1 problem(s)");
    const table = screen.getByRole("table");
    expect(within(table).getByRole("cell", { name: "marks_obtained" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "marks_obtained cannot be negative." })).toBeInTheDocument();
  });

  it("offers a retry for network errors only", async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorPanel error={new ApiError({ kind: "network", message: "Could not reach the server." })} onRetry={onRetry} />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<ErrorPanel error={new ApiError({ kind: "http", status: 415, code: "unsupported_media_type", message: "Only .csv files can be uploaded." })} onRetry={onRetry} />);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("lists invalid request parameters", () => {
    const error = new ApiError({
      kind: "http",
      status: 422,
      code: "validation_error",
      message: "Invalid request.",
      details: [{ loc: ["query", "pass_mark_percent"], message: "must be at most 100", type: "less_than_equal" }],
    });
    render(<ErrorPanel error={error} />);
    expect(screen.getByText(/pass_mark_percent/)).toBeInTheDocument();
  });
});

describe("ErrorBoundary", () => {
  it("shows a message instead of crashing", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Boom(): never {
      throw new Error("boom");
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });
});
