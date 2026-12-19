import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

/** Shown when a request succeeded but there is nothing to chart. */
export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="empty" role="status">
      <p className="empty__title">{title}</p>
      {children && <div className="empty__body">{children}</div>}
      {action}
    </div>
  );
}
