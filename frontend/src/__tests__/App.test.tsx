import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { analysisFixture, csvFile, jsonResponse } from "../test/fixtures";

afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  it("starts on the upload page with the dashboard link disabled", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Upload quiz results" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dashboard" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Upload" })).toHaveAttribute("aria-current", "page");
  });

  it("goes from upload to dashboard and back, moving focus to the main region", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(analysisFixture)));
    render(<App />);

    await userEvent.upload(screen.getByLabelText(/Quiz results/), csvFile());
    await userEvent.click(screen.getByRole("button", { name: "Analyse results" }));

    expect(await screen.findByRole("heading", { level: 1, name: /Results: class-a.csv/ })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Dashboard" })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Upload another file" }));
    expect(screen.getByRole("heading", { level: 1, name: "Upload quiz results" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();

    // The previous result stays reachable from the navigation.
    await userEvent.click(screen.getByRole("button", { name: "Dashboard" }));
    expect(screen.getByRole("heading", { level: 1, name: /Results: class-a.csv/ })).toBeInTheDocument();
  });

  it("has a skip link and a labelled primary navigation", () => {
    render(<App />);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
  });
});
