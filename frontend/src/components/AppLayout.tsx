import type { ReactNode, RefObject } from "react";

export type View = "upload" | "dashboard";

interface AppLayoutProps {
  view: View;
  canViewDashboard: boolean;
  onNavigate: (view: View) => void;
  mainRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

export function AppLayout({ view, canViewDashboard, onNavigate, mainRef, children }: AppLayoutProps) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="container site-header__inner">
          <p className="brand">QuizMetrics</p>
          <nav aria-label="Primary">
            <ul className="nav">
              <li>
                <button
                  type="button"
                  className="nav__link"
                  aria-current={view === "upload" ? "page" : undefined}
                  onClick={() => onNavigate("upload")}
                >
                  Upload
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="nav__link"
                  aria-current={view === "dashboard" ? "page" : undefined}
                  disabled={!canViewDashboard}
                  onClick={() => onNavigate("dashboard")}
                >
                  Dashboard
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="container main">
        {children}
      </main>
      <footer className="container footer">
        <p>Uploaded files are analysed in memory and are not stored.</p>
      </footer>
    </>
  );
}
