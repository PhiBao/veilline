import type { ReactNode } from "react";

export default function Notice({
  kind = "info",
  children,
}: {
  kind?: "info" | "success" | "error";
  children: ReactNode;
}) {
  const cls =
    kind === "success"
      ? "notice notice-success"
      : kind === "error"
        ? "notice notice-error"
        : "notice";
  return (
    <div className={cls} role={kind === "error" ? "alert" : "status"} aria-live="polite">
      {children}
    </div>
  );
}
