import type { ReactNode } from "react";
import { NAMA_APLIKASI } from "@/lib/aplikasi";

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
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-primary-soft px-2 py-1 text-xs font-semibold text-primary">BPKAD Kab. Tulang Bawang</span>
          <span className="text-xs text-muted">{crumbs ?? NAMA_APLIKASI}</span>
        </div>
        <h1 className="mt-2 mb-1 text-[1.375rem] font-bold">{title}</h1>
        {subtitle && <div className="text-[0.8125rem] text-muted">{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

/** Kartu KPI bergradien seperti halaman BPKAD SIAPTUBA: label kecil + angka. */
export function StatCard({ label, value, hint }: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="gradient-card px-4 py-3">
      <p className="mb-0.5 text-[0.8rem] font-medium opacity-90">{label}</p>
      <p className="text-[1.35rem] leading-tight font-bold">{value}</p>
      {hint && <p className="mt-0.5 text-xs opacity-80">{hint}</p>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-5 py-10 text-center text-muted">{children}</div>;
}
