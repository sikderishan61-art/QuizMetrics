import type { ReactNode } from "react";

interface AlertProps {
  variant: "error" | "warning" | "info";
  title?: string;
  children?: ReactNode;
}

export function Alert({ variant, title, children }: AlertProps) {
  return (
    <div className={`alert alert--${variant}`} role={variant === "error" ? "alert" : "status"}>
      {title && <p className="alert__title">{title}</p>}
      {children && <div className="alert__body">{children}</div>}
    </div>
  );
}
