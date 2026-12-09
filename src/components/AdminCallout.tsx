import type { ReactNode } from "react";

export function AdminCallout({
  tone,
  children,
}: {
  tone: "warn" | "error" | "ok";
  children: ReactNode;
}) {
  return <div className={`admin-callout admin-callout-${tone}`}>{children}</div>;
}

export function AdminUnsavedNotice() {
  return (
    <AdminCallout tone="warn">
      Changes are not saved. Save keeps them. Cancel drops them.
    </AdminCallout>
  );
}
