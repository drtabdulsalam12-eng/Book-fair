import type { InputHTMLAttributes, ReactNode } from "react";

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...input} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Notice({ notice }: { notice: { text: string; ok: boolean } | null }) {
  if (!notice) return null;
  return (
    <p className={notice.ok ? "notice ok" : "notice bad"} role={notice.ok ? "status" : "alert"}>
      {notice.text}
    </p>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-title">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}

/** Shows one of: loading, error with retry, empty message, or the content. */
export function Loaded({
  loading,
  error,
  retry,
  empty,
  emptyText,
  children,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  if (error)
    return (
      <div className="notice bad" role="alert">
        {error}{" "}
        <button type="button" className="link" onClick={retry}>
          إعادة المحاولة
        </button>
      </div>
    );
  if (loading && empty !== false)
    return (
      <p className="quiet" role="status">
        جارٍ تحميل البيانات…
      </p>
    );
  if (empty) return <p className="quiet">{emptyText}</p>;
  return <>{children}</>;
}

export const money = (value: number) => `${value.toLocaleString("ar-EG")} جنيه`;
