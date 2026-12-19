import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { analysisFixture, csvFile, jsonResponse } from "../../test/fixtures";
import { UploadPage } from "../UploadPage";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(impl: () => Promise<Response>) {
  const spy = vi.fn((..._args: unknown[]) => impl());
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("UploadPage", () => {
  it("asks for a file when submitted empty", async () => {
    const spy = stubFetch(async () => jsonResponse(analysisFixture));
    render(<UploadPage onAnalysed={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));
    expect(screen.getByText("Choose a CSV file to upload.")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects a non-CSV file before uploading and links the error to the input", async () => {
    const spy = stubFetch(async () => jsonResponse(analysisFixture));
    render(<UploadPage onAnalysed={vi.fn()} />);
    const input = screen.getByLabelText(/Quiz results/);
    await userEvent.upload(input, new File(["x"], "results.xlsx"), { applyAccept: false });
    expect(screen.getByText("Only .csv files can be uploaded.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));
    expect(spy).not.toHaveBeenCalled();
  });

  it("blocks invalid settings without calling the server", async () => {
    const spy = stubFetch(async () => jsonResponse(analysisFixture));
    render(<UploadPage onAnalysed={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText(/Quiz results/), csvFile());
    await userEvent.type(screen.getByLabelText(/Pass mark/), "150");
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));
    expect(screen.getByText("Enter a value between 0 and 100.")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });

  it("shows a loading state, then hands the result to the parent", async () => {
    let finish: (r: Response) => void = () => {};
    const spy = stubFetch(() => new Promise<Response>((resolve) => (finish = resolve)));
    const onAnalysed = vi.fn();
    render(<UploadPage onAnalysed={onAnalysed} />);

    await userEvent.upload(screen.getByLabelText(/Quiz results/), csvFile());
    await userEvent.type(screen.getByLabelText(/Pass mark/), "60");
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));

    expect(await screen.findByRole("button", { name: "Analysing…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Analysing your file…");
    expect(String(spy.mock.calls[0][0])).toContain("pass_mark_percent=60");

    finish(jsonResponse(analysisFixture));
    await waitFor(() => expect(onAnalysed).toHaveBeenCalledWith(analysisFixture));
  });

  it("shows row-level problems from an invalid_csv response", async () => {
    stubFetch(async () =>
      jsonResponse(
        {
          error: {
            code: "invalid_csv",
            message: "The CSV has 1 problem(s) in 1 row(s). Fix them and upload the file again.",
            details: {
              valid: false,
              summary: { total_rows: 2, valid_rows: 1, invalid_rows: 1, error_count: 1, error_counts: { zero_max_marks: 1 }, errors_truncated: false },
              errors: [{ code: "zero_max_marks", message: "max_marks must be greater than zero.", row: 2, column: "max_marks", value: "0" }],
            },
          },
        },
        422,
      ),
    );
    const onAnalysed = vi.fn();
    render(<UploadPage onAnalysed={onAnalysed} />);
    await userEvent.upload(screen.getByLabelText(/Quiz results/), csvFile());
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The CSV has 1 problem(s)");
    expect(screen.getByRole("cell", { name: "max_marks must be greater than zero." })).toBeInTheDocument();
    expect(onAnalysed).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Analyse results" })).toBeEnabled();
  });

  it("recovers from a network error with Try again", async () => {
    let calls = 0;
    stubFetch(async () => {
      calls += 1;
      if (calls === 1) throw new TypeError("Failed to fetch");
      return jsonResponse(analysisFixture);
    });
    const onAnalysed = vi.fn();
    render(<UploadPage onAnalysed={onAnalysed} />);
    await userEvent.upload(screen.getByLabelText(/Quiz results/), csvFile());
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(onAnalysed).toHaveBeenCalledTimes(1));
    expect(calls).toBe(2);
  });
});
