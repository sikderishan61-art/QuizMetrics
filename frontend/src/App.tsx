import { useEffect, useRef, useState } from "react";
import { AppLayout, type View } from "./components/AppLayout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { DashboardPage } from "./pages/DashboardPage";
import { UploadPage } from "./pages/UploadPage";
import type { AnalysisResponse } from "./types/api";

export default function App() {
  const [view, setView] = useState<View>("upload");
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const firstRender = useRef(true);

  // Move focus to the page content after navigating, so keyboard and screen-reader users
  // land on the new page instead of staying on the control that was just activated.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
    window.scrollTo?.({ top: 0 });
  }, [view]);

  function handleAnalysed(next: AnalysisResponse) {
    setResult(next);
    setView("dashboard");
  }

  return (
    <AppLayout view={view} canViewDashboard={result !== null} onNavigate={setView} mainRef={mainRef}>
      <ErrorBoundary>
        {view === "dashboard" && result ? (
          <DashboardPage state={{ status: "success", data: result }} onUploadAnother={() => setView("upload")} />
        ) : (
          <UploadPage onAnalysed={handleAnalysed} />
        )}
      </ErrorBoundary>
    </AppLayout>
  );
}
