import type { ReactNode } from "react";

type Tone = "primary" | "secondary" | "success" | "warning" | "danger" | "info";

const BADGE: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary",
  secondary: "bg-secondary-soft text-body",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger-ink",
  info: "bg-info-soft text-info-ink",
};

export function Badge({ tone = "secondary", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE[tone]}`}>
      {children}
    </span>
  );
}

export const SEVERITY_TONE = { E: "danger", W: "warning", I: "info" } as const;

export function SeverityBadge({ s }: { s: "E" | "W" | "I" }) {
  const label = { E: "Error", W: "Warning", I: "Info" }[s];
  return <Badge tone={SEVERITY_TONE[s]}>{label}</Badge>;
}

export function Card({ title, action, children, className = "", bodyClass = "p-5" }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, action, crumbs }: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  crumbs?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {crumbs && <div className="mb-1 text-xs text-muted">{crumbs}</div>}
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-body">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ icon, label, value, tone = "primary", hint }: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
}) {
  const border = {
    primary: "border-primary", secondary: "border-muted", success: "border-success",
    warning: "border-warning", danger: "border-danger", info: "border-info",
  }[tone];
  return (
    <div className={`card border-b-2 ${border} p-5`}>
      <div className="mb-2 flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-md ${BADGE[tone]}`}>{icon}</span>
        <span className="text-2xl font-semibold text-heading">{value}</span>
      </div>
      <p className="text-body">{label}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-5 py-10 text-center text-muted">{children}</div>;
}
