import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { back, go, type BookView } from "../lib/app";
import { categoryName, languageName, num, tr } from "../lib/i18n";
import { Icon } from "./icons";

export function Back({ title, aside }: { title?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="topbar">
      <button className="iconbtn" onClick={back} aria-label={tr("رجوع", "Back")}>
        <Icon name="back" />
      </button>
      {title && <span className="topbar-title">{title}</span>}
      {aside}
    </header>
  );
}
export const Title = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div className="title">
    <h1>{children}</h1>
    {note && <p className="muted">{note}</p>}
  </div>
);

export function Field({
  label,
  hint,
  value,
  onChange,
  type = "text",
  ...rest
}: {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange(v: string): void;
  type?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control">
        <input
          id={id}
          type={type === "password" && show ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...rest}
        />
        {type === "password" && (
          <button
            type="button"
            className="iconbtn"
            onClick={() => setShow(!show)}
            aria-label={tr("إظهار كلمة السر", "Show password")}
          >
            <Icon name="eye" />
          </button>
        )}
      </div>
      {hint && <small>{hint}</small>}
    </div>
  );
}
export function Area({
  label,
  value,
  onChange,
  max,
  ...rest
}: {
  label: string;
  value: string;
  onChange(v: string): void;
  max: number;
  placeholder?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      <small>
        {num(value.length)} {tr("من", "of")} {num(max)}
      </small>
    </div>
  );
}
export function Select({
  label,
  value,
  onChange,
  options,
  empty,
}: {
  label: string;
  value: string;
  onChange(v: string): void;
  options: [string, string][];
  empty?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
export function Toggle({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: string;
  checked: boolean;
  onChange(v: boolean): void;
}) {
  return (
    <label className="line toggle">
      <span>
        <b>{label}</b>
        {note && <small>{note}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
export function Check({
  children,
  checked,
  onChange,
}: {
  children: ReactNode;
  checked: boolean;
  onChange(v: boolean): void;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
export function Chips({
  options,
  selected,
  onToggle,
}: {
  options: [string, string][];
  selected: string[];
  onToggle(id: string): void;
}) {
  return (
    <div className="chips">
      {options.map(([id, text]) => (
        <button
          type="button"
          key={id}
          className="chip"
          aria-pressed={selected.includes(id)}
          onClick={() => onToggle(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
export const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: [string, string, number?][];
  value: string;
  onChange(v: string): void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([id, text, count]) => (
        <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)}>
          {text}
          {count !== undefined && <sup>{num(count)}</sup>}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function Steps({ step, of }: { step: number; of: number }) {
  return (
    <div className="steps" aria-label={`${step}/${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < step ? "on" : ""} />
      ))}
    </div>
  );
}

export function Shelf({ gap = false }: { gap?: boolean }) {
  return (
    <svg className="empty-art" viewBox="0 0 160 70" aria-hidden="true">
      <rect x="28" y="8" width="16" height="56" fill="#c7a577" stroke="#593a25" />
      <rect x="46" y="22" width="16" height="42" fill="#d8c299" stroke="#593a25" />
      <rect x="66" y="16" width="20" height="48" fill="none" stroke="#7a5336" strokeDasharray="4 3" />
      {gap && <rect x="108" y="12" width="14" height="52" fill="#7a5336" transform="rotate(10 115 40)" />}
      <rect x="10" y="64" width="140" height="4" rx="2" fill="#493325" />
    </svg>
  );
}
export function Empty({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Shelf />
      <h2>{title}</h2>
      {note && <p className="muted">{note}</p>}
      {children}
    </div>
  );
}
export const Skeleton = ({ rows = 4 }: { rows?: number }) => (
  <div aria-busy="true" aria-label={tr("جاري التحميل", "Loading")}>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="skeleton">
        <i />
        <p>
          <b />
          <b />
          <b />
        </p>
      </div>
    ))}
  </div>
);
export function Problem({ message }: { message: string }) {
  return (
    <div className="empty" role="alert">
      <h2>{message}</h2>
      <p className="muted">{tr("جرّب تاني بعد شوية.", "Please try again shortly.")}</p>
      <button className="btn" onClick={() => location.reload()}>
        {tr("حاول تاني", "Retry")}
      </button>
      <button className="btn ghost" onClick={() => go("/")}>
        {tr("ارجع للرئيسية", "Go home")}
      </button>
    </div>
  );
}

export const Plate = ({ hall, code }: { hall: string; code: string }) => (
  <span className="plate">
    <b>{code}</b>
    <small>
      {tr("صالة", "Hall")} {num(Number(hall))}
    </small>
  </span>
);
export const Cover = ({
  book,
  small,
}: {
  book: { title: string; author: string; category: string };
  small?: boolean;
}) => (
  <div className={`cover c-${book.category}${small ? " small" : ""}`} aria-hidden="true">
    <small>{categoryName(book.category)}</small>
    <b>{book.title}</b>
    <small>{book.author}</small>
  </div>
);
export function Stars({ value, onChange, label }: { value: number; onChange?(v: number): void; label: string }) {
  return (
    <div className="stars" role="group" aria-label={`${label}: ${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          className={n <= value ? "on" : ""}
          onClick={() => onChange?.(n)}
          aria-label={`${n}`}
        >
          {n <= value ? "★" : "☆"}
        </button>
      ))}
    </div>
  );
}

export const Score = ({ book }: { book: BookView }) => (
  <small className="score">
    {book.ratings
      ? tr(`★ ${num(Math.round(book.rating * 10) / 10)} من ٥ (${num(book.ratings)} تقييم)`, `★ ${Math.round(book.rating * 10) / 10} of 5 (${book.ratings} ratings)`)
      : tr("لسه من غير تقييم", "Not rated yet")}
    {book.readers > 0 && tr(`، قرأه ${num(book.readers)}`, `, ${book.readers} finished it`)}
  </small>
);

export function BookRow({ book, action, note }: { book: BookView; action?: ReactNode; note?: ReactNode }) {
  const at = book.publisher?.booths[0];
  return (
    <article className="row">
      <a className="row-main" href={`#/book/${book.id}`}>
        {at && <Plate hall={at.hall} code={at.code} />}
        <span>
          <b className="book-title">{book.title}</b>
          <span>
            {book.author}
            {book.publisher && `، ${book.publisher.name}`}
          </span>
          <small>
            {num(book.pages)} {tr("صفحة", "pages")}، {languageName(book.language)}
            {book.price > 0 && `، ${num(book.price)} ${tr("ج.م", "EGP")}`}
            {book.discount > 0 && <em> {tr(`خصم ${num(book.discount)}٪`, `${book.discount}% off`)}</em>}
            {!book.available && <em className="bad"> {tr("غير متوفر", "Not available")}</em>}
          </small>
          <Score book={book} />
          {note}
        </span>
      </a>
      {action}
    </article>
  );
}

export function Qr({ value }: { value: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: 440, color: { dark: "#2e2016", light: "#f4eddd" } }).then(setSrc, () =>
      setSrc(""),
    );
  }, [value]);
  return src ? <img className="qr" src={src} alt={tr("رمز QR", "QR code")} /> : <div className="qr" />;
}

export const Avatar = ({ name, src }: { name: string; src?: string }) =>
  src ? <img className="avatar" src={src} alt="" /> : <span className="avatar" aria-hidden="true">{name.slice(0, 1)}</span>;
