import { useEffect, useState, type ReactNode } from "react";
import type { Hall, HallBooth } from "../../../backend/src/core/types";
import { api, setToken } from "../lib/api";
import { go, useAction, useApp, useData } from "../lib/app";
import { booth, hallName, num, tr } from "../lib/i18n";
import { HallMap } from "../ui/hallmap";
import { Field, Problem, Select, Skeleton, Title } from "../ui/kit";

const sections = () => [
  ["users", tr("الحسابات", "Accounts")],
  ["publishers", tr("مراجعة الدور", "Publishers")],
  ["authors", tr("طلبات الكتّاب", "Authors")],
  ["maps", tr("الخرائط", "Maps")],
  ["events", tr("الفعاليات", "Events")],
  ["reports", tr("الإشراف على المحتوى", "Moderation")],
  ["pdfs", tr("مراجعة PDF", "PDF review")],
  ["stats", tr("التحليلات", "Analytics")],
];

export { sections as adminSections };

export function Admin({ section = "publishers" }: { section?: string }) {
  const { setMe } = useApp();
  const queue = useData("/admin/queue");
  const size: Record<string, number> = queue.data
    ? {
        publishers: queue.data.publishers.length,
        authors: queue.data.authors.length,
        events: queue.data.events.length,
        reports: queue.data.reports.length,
        pdfs: queue.data.pdfs.length,
        maps: queue.data.booths.length,
      }
    : {};
  return (
    <div className="admin">
      <aside>
        <span className="brand">BOOKVERSE</span>
        {sections().map(([id, name]) => (
          <a key={id} href={`#/admin/${id}`} aria-current={section === id ? "page" : undefined}>
            {name}
            {size[id] ? ` (${num(size[id])})` : ""}
          </a>
        ))}
        <a href="#/community">{tr("المجتمع", "Community")}</a>
        <a href="#/assistant">AI</a>
        <a href="#/settings">{tr("الإعدادات", "Settings")}</a>
        <button
          onClick={async () => {
            await api("POST", "/auth/logout").catch(() => {});
            setToken("");
            setMe(null);
            go("/login");
          }}
        >
          {tr("خروج", "Sign out")}
        </button>
      </aside>
      <main>
        <Title>{sections().find((s) => s[0] === section)?.[1]}</Title>
        {queue.error ? (
          <Problem message={queue.error} />
        ) : section === "users" ? (
          <Accounts />
        ) : section === "maps" ? (
          <Maps requests={queue.data?.booths ?? []} />
        ) : section === "stats" ? (
          <Stats />
        ) : !queue.data ? (
          <Skeleton />
        ) : (
          <>
            <Queue section={section} data={queue.data} />
            {section === "publishers" && <Approved />}
          </>
        )}
      </main>
    </div>
  );
}

function Decision({ path, children }: { path: string; children: ReactNode }) {
  const [reason, setReason] = useState("");
  const { busy, run } = useAction();
  const send = (approve: boolean) => run(() => api("POST", path, { approve, reason }), tr("اتسجّل القرار.", "Saved."));
  return (
    <div className="box">
      {children}
      <Field label={tr("سبب الرفض (يصل لصاحب الطلب)", "Rejection reason")} value={reason} onChange={setReason} />
      <div className="actions">
        <button className="btn" disabled={busy} onClick={() => send(true)}>
          {tr("موافقة", "Approve")}
        </button>
        <button className="btn danger" disabled={busy || !reason.trim()} onClick={() => send(false)}>
          {tr("رفض مع السبب", "Reject")}
        </button>
      </div>
    </div>
  );
}

function FileLink({ id, name }: { id: string; name: string }) {
  const { run } = useAction();
  return (
    <button
      className="link"
      onClick={() =>
        run(async () => {
          const f = await api("GET", `/files/${id}`);
          const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: f.type }));
          Object.assign(document.createElement("a"), { href: url, download: name }).click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        })
      }
    >
      {name} ({tr("تحميل", "download")})
    </button>
  );
}

function Suspend({ kind, id, name }: { kind: "publisher" | "author"; id: string; name: string }) {
  const { busy, run } = useAction();
  return (
    <button
      className="btn danger small"
      disabled={busy}
      onClick={() => {
        const reason = prompt(tr(`سبب إيقاف ${name}؟ هيوصل لصاحب الحساب.`, `Why suspend ${name}? They will see this.`))?.trim();
        if (reason) void run(() => api("POST", "/admin/suspend", { kind, id, reason }), tr("اتوقف.", "Suspended."));
      }}
    >
      {tr("إيقاف", "Suspend")}
    </button>
  );
}

function Approved() {
  const { data } = useData<{ id: string; name: string }[]>("/admin/publishers");
  const { busy, run } = useAction();
  return (
    <>
      <h2>{tr("دور النشر الظاهرة", "Visible publishers")}</h2>
      {data?.map((p) => (
        <div key={p.id} className="line">
          <span>
            <b>{p.name}</b>
            {p.id.startsWith("demo-") && <small>{tr("بيانات تجريبية", "Sample data")}</small>}
          </span>
          <Suspend kind="publisher" id={p.id} name={p.name} />
        </div>
      ))}
      {data && !data.length && <p className="muted">{tr("لسه مفيش دور.", "None yet.")}</p>}
      {data?.some((p) => p.id.startsWith("demo-")) && (
        <button
          className="btn danger"
          disabled={busy}
          onClick={() => {
            if (confirm(tr("هتتمسح كل الدور والكتب التجريبية نهائياً. متأكد؟", "Delete all sample publishers and books for good?")))
              void run(() => api("POST", "/admin/remove-samples"), tr("اتمسحت البيانات التجريبية.", "Sample data removed."));
          }}
        >
          {tr("امسح البيانات التجريبية", "Remove sample data")}
        </button>
      )}
    </>
  );
}

function Accounts() {
  const { data } = useData<{ id: string; name: string; email: string; role: string }[]>("/admin/users");
  return (
    <>
      {data?.map((u) => (
        <div key={u.id} className="line">
          <span>
            <b>{u.name}</b>
            <small>{u.email}</small>
          </span>
          <small>{u.role}</small>
          {u.role === "author" && <Suspend kind="author" id={u.id} name={u.name} />}
        </div>
      ))}
    </>
  );
}

function Queue({ section, data }: { section: string; data: any }) {
  const { busy, run } = useAction();
  const list: any[] = data[section] ?? [];
  if (!list.length) return <p className="muted">{tr("مفيش طلبات بانتظار المراجعة.", "Nothing waiting for review.")}</p>;
  return (
    <>
      {list.map((item) => {
        if (section === "publishers")
          return (
            <Decision key={item.id} path={`/admin/publishers/${item.id}`}>
              <h2>{item.name}</h2>
              <p>
                {item.owner}، {item.email}، {item.phone}
              </p>
              <p>{item.about}</p>
              {item.booths.map((b: any) => (
                <p key={b.id}>
                  {b.name}، {booth(b.hall, b.code)}
                </p>
              ))}
              {item.docs.map((d: any) => (
                <p key={d.kind}>
                  {d.kind === "license" ? tr("السجل أو الترخيص", "Licence") : tr("بطاقة المسؤول", "ID card")}:{" "}
                  <FileLink id={d.fileId} name={d.name} />
                </p>
              ))}
            </Decision>
          );
        if (section === "authors")
          return (
            <Decision key={item.id} path={`/admin/authors/${item.id}`}>
              <h2>{item.penName}</h2>
              <p>{item.email}</p>
              <p>{item.bio}</p>
              <p>{item.works}</p>
              {item.link && (
                <p>
                  <a href={item.link} target="_blank" rel="noreferrer noopener">
                    {item.link}
                  </a>
                </p>
              )}
            </Decision>
          );
        if (section === "events")
          return (
            <Decision key={item.id} path={`/admin/events/${item.id}`}>
              <h2>{item.title}</h2>
              <p>
                {item.publisher}، {item.speaker}، {item.date} {item.time}، {hallName(item.hall)}
              </p>
              <p>{item.about}</p>
            </Decision>
          );
        if (section === "pdfs")
          return (
            <Decision key={item.id} path={`/admin/pdfs/${item.id}`}>
              <h2>{item.title}</h2>
              <p>{item.author}</p>
              <a href={`#/read/${item.id}`}>{tr("افتح الملف للفحص", "Open to inspect")}</a>
            </Decision>
          );
        return (
          <div className="box" key={item.id}>
            <p>
              <b>{item.type === "post" ? tr("منشور", "Post") : tr("رد", "Reply")}:</b> {item.excerpt}
            </p>
            <p>
              {tr("السبب", "Reason")}: {item.reason}
            </p>
            <div className="actions">
              <button
                className="btn danger"
                disabled={busy}
                onClick={() => run(() => api("POST", `/admin/reports/${item.id}`, { remove: true }))}
              >
                {tr("حذف المحتوى", "Remove")}
              </button>
              <button
                className="btn ghost"
                disabled={busy}
                onClick={() => run(() => api("POST", `/admin/reports/${item.id}`, { remove: false }))}
              >
                {tr("إبقاؤه", "Keep")}
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}

function Maps({ requests }: { requests: any[] }) {
  const { data } = useData<{ halls: Hall[]; owners: Record<string, string> }>("/admin/halls");
  const { data: publishers } = useData<any[]>("/admin/publishers");
  const [id, setId] = useState("1");
  const [booths, setBooths] = useState<HallBooth[]>([]);
  const [selected, setSelected] = useState("");
  const [edit, setEdit] = useState({ code: "", row: "0", col: "0" });
  const [publisherId, setPublisher] = useState("");
  const { busy, run } = useAction();
  const hall = data?.halls.find((h) => h.id === id);
  useEffect(() => {
    if (hall) setBooths(hall.draft);
  }, [id, data]);
  if (!data || !hall) return <Skeleton />;
  const pick = (code: string) => {
    const b = booths.find((x) => x.code === code)!;
    setSelected(code);
    setEdit({ code, row: String(b.row), col: String(b.col) });
  };
  const apply = () => {
    const next = { code: edit.code.trim().toUpperCase(), row: Number(edit.row), col: Number(edit.col) };
    if (!next.code) return;
    setBooths([...booths.filter((b) => b.code !== selected && b.code !== next.code), next]);
    setSelected(next.code);
  };
  const save = (publish: boolean) =>
    run(
      () => api("PUT", `/admin/halls/${id}`, { booths, publish }),
      publish ? tr("اتنشرت النسخة الجديدة.", "New version published.") : tr("اتحفظت المسودة.", "Draft saved."),
    );
  const owner = data.owners[`${id}:${selected}`];
  return (
    <>
      <p>
        <small>
          {tr(
            `النسخة ${num(hall.version)} منشورة. الزوار لا يرون التعديل إلا عند النشر. المنقّط أجنحة بدون دار.`,
            `Version ${hall.version} is live. Dashed booths have no publisher.`,
          )}
        </small>
      </p>
      <div className="chips">
        {data.halls.map((h) => (
          <button
            key={h.id}
            className="chip"
            aria-pressed={h.id === id}
            onClick={() => {
              setId(h.id);
              setSelected("");
            }}
          >
            {hallName(h.id)}
          </button>
        ))}
      </div>
      <HallMap
        hall={{ ...hall, booths }}
        to={selected}
        free={booths.filter((b) => !data.owners[`${id}:${b.code}`]).map((b) => b.code)}
        onPick={pick}
        visitor={false}
      />
      <div className="pair">
        <Field
          label={tr("رقم الجناح", "Booth")}
          value={edit.code}
          onChange={(code) => setEdit({ ...edit, code })}
          dir="ltr"
        />
        <Field
          label={tr("الصف", "Row")}
          type="number"
          min={0}
          max={19}
          value={edit.row}
          onChange={(row) => setEdit({ ...edit, row })}
        />
        <Field
          label={tr("العمود", "Column")}
          type="number"
          min={0}
          max={19}
          value={edit.col}
          onChange={(col) => setEdit({ ...edit, col })}
        />
      </div>
      <div className="actions">
        <button className="btn ghost" onClick={apply}>
          {selected ? tr("تعديل الجناح", "Update booth") : tr("إضافة جناح", "Add booth")}
        </button>
        {selected && (
          <button
            className="btn danger"
            disabled={Boolean(owner)}
            onClick={() => {
              setBooths(booths.filter((b) => b.code !== selected));
              setSelected("");
              setEdit({ code: "", row: "0", col: "0" });
            }}
          >
            {tr("حذف", "Delete")}
          </button>
        )}
      </div>
      {selected && (
        <div className="box">
          <p>
            <b>{booth(id, selected)}</b>: {owner || tr("بدون دار", "Unassigned")}
          </p>
          {!owner && (
            <Select
              label={tr("تعيين دار", "Assign a publisher")}
              value={publisherId}
              onChange={setPublisher}
              empty={tr("اختر", "Choose")}
              options={(publishers ?? []).map((p) => [p.id, p.name])}
            />
          )}
          {owner ? (
            <button
              className="link bad"
              disabled={busy}
              onClick={() => {
                const p = publishers?.find((x) => x.booths.some((b: any) => b.hall === id && b.code === selected));
                if (p)
                  void run(() =>
                    api("POST", "/admin/assign", { publisherId: p.id, hall: id, code: selected, release: true }),
                  );
              }}
            >
              {tr("إخلاء الجناح", "Release booth")}
            </button>
          ) : (
            <button
              className="btn ghost"
              disabled={busy || !publisherId}
              onClick={() => run(() => api("POST", "/admin/assign", { publisherId, hall: id, code: selected }))}
            >
              {tr("تعيين", "Assign")}
            </button>
          )}
        </div>
      )}
      <div className="actions">
        <button className="btn ghost" disabled={busy} onClick={() => save(false)}>
          {tr("حفظ المسودة", "Save draft")}
        </button>
        <button className="btn" disabled={busy} onClick={() => save(true)}>
          {tr(`نشر النسخة ${num(hall.version + 1)}`, `Publish version ${hall.version + 1}`)}
        </button>
      </div>
      {requests.length > 0 && (
        <>
          <h2>{tr("طلبات الأجنحة", "Booth requests")}</h2>
          {requests.map((r) => (
            <div className="line" key={r.id}>
              <span>
                <b>{r.name}</b>
                <small>{r.note}</small>
              </span>
              <button className="btn small" onClick={() => run(() => api("POST", `/admin/booth-requests/${r.id}`))}>
                {tr("تم", "Done")}
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function Stats() {
  const [days, setDays] = useState("7");
  const { data } = useData(`/admin/stats?days=${days}`);
  const names: Record<string, string> = {
    search: tr("عمليات البحث", "Searches"),
    view: tr("مشاهدة الكتب", "Book views"),
    wish: tr("إضافة للأمنيات", "Wishlist adds"),
  };
  const max = Math.max(1, ...(data?.top.map((t: any) => t.count) ?? []));
  return (
    <>
      <Select
        label={tr("الفترة", "Period")}
        value={days}
        onChange={setDays}
        options={[
          ["1", tr("اليوم", "Last day")],
          ["7", tr("آخر ٧ أيام", "7 days")],
          ["30", tr("آخر ٣٠ يوم", "30 days")],
        ]}
      />
      <p>
        <small>
          {tr(
            "بيانات مجمّعة من غير أسماء، وممن وافقوا على الإحصاءات فقط.",
            "Aggregated, without names, from visitors who opted in.",
          )}
        </small>
      </p>
      {!data ? (
        <Skeleton />
      ) : (
        <>
          <div className="figures">
            <div>
              <b>{num(data.users)}</b>
              <small>{tr("حساب", "Accounts")}</small>
            </div>
            <div>
              <b>{num(data.books)}</b>
              <small>{tr("كتاب", "Books")}</small>
            </div>
            {Object.entries(names).map(([k, n]) => (
              <div key={k}>
                <b>{num(data.counts[k] ?? 0)}</b>
                <small>{n}</small>
              </div>
            ))}
          </div>
          <h2>{tr("الأكثر بحثاً", "Top searches")}</h2>
          {data.top.length ? (
            data.top.map((t: any) => (
              <div className="bar" key={t.q}>
                <span>
                  <span>{t.q}</span>
                  <small>{num(t.count)}</small>
                </span>
                <div className="progress">
                  <i style={{ width: `${(100 * t.count) / max}%` }} />
                </div>
              </div>
            ))
          ) : (
            <p className="muted">{tr("لا توجد عمليات بحث مسجّلة بعد.", "No recorded searches yet.")}</p>
          )}
        </>
      )}
    </>
  );
}
