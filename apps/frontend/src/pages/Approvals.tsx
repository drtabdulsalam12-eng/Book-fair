import { Loaded, Notice, PageTitle } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import type { Publisher } from "../types";

export default function Approvals() {
  const pending = useLoad<{ publishers: Publisher[] }>("/owner/publishers/pending");
  const { busy, notice, run } = useAction(pending.reload);
  const review = (id: string, decision: "approved" | "rejected") => {
    const reason = decision === "rejected" ? window.prompt("سبب الرفض") : "";
    if (reason !== null) void run(`/owner/publishers/${id}/review`, "PATCH", { decision, reason });
  };
  return (
    <>
      <PageTitle title="طلبات دور النشر" />
      <Notice notice={notice} />
      <Loaded
        loading={pending.loading}
        error={pending.error}
        retry={pending.reload}
        empty={!pending.data?.publishers.length}
        emptyText="لا توجد طلبات معلقة."
      >
        <ul className="list">
          {pending.data?.publishers.map((p) => (
            <li key={p._id}>
              <div>
                <h2>{p.name}</h2>
                <p>{p.description}</p>
                <small>{p.contactEmail}</small>
                {p.documents
                  ?.filter((u) => /^https?:\/\//i.test(u))
                  .map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="doc">
                      مستند {i + 1}
                    </a>
                  ))}
              </div>
              <div className="row-actions">
                <button disabled={busy} onClick={() => review(p._id, "approved")}>
                  اعتماد
                </button>
                <button disabled={busy} onClick={() => review(p._id, "rejected")}>
                  رفض
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Loaded>
    </>
  );
}
