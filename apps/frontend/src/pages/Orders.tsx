import { useState } from "react";
import { Loaded, Notice, PageTitle, money } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import { isReader, type Order, type User } from "../types";

const states: Record<string, string> = {
  placed: "وصل الطلب",
  accepted: "قيد التجهيز",
  ready: "جاهز للاستلام",
  out_for_delivery: "خرج للتوصيل",
  delivered: "تم التسليم",
  received: "تم الاستلام",
  cancelled: "ملغي",
};
const nameOf = (party: Order["buyerId"] | Order["publisherId"]) =>
  typeof party === "object" ? party.name : "";

export default function Orders({ user }: { user: User }) {
  const buyer = isReader(user);
  const orders = useLoad<{ orders: Order[] }>(buyer ? "/orders/mine" : "/orders/publisher");
  const { busy, notice, run } = useAction(orders.reload);
  const [openOnly, setOpenOnly] = useState(false);
  const shown = (orders.data?.orders ?? []).filter(
    (o) => !openOnly || !["delivered", "received", "cancelled"].includes(o.status),
  );
  const move = (o: Order, status: string) => void run(`/orders/${o._id}/status`, "PATCH", { status });
  const cancel = (work: () => void) => window.confirm("إلغاء هذا الطلب؟") && work();

  return (
    <>
      <PageTitle title={buyer ? "طلباتي" : "طلبات الدار"} />
      <label className="check">
        <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> الطلبات
        المفتوحة فقط
      </label>
      <Notice notice={notice} />
      <Loaded
        loading={orders.loading}
        error={orders.error}
        retry={orders.reload}
        empty={shown.length === 0}
        emptyText="لا توجد طلبات."
      >
        <ul className="list">
          {shown.map((o) => (
            <li key={o._id}>
              <div>
                <h2>
                  {buyer ? nameOf(o.publisherId) : nameOf(o.buyerId)}{" "}
                  <bdi className="order-no">#{o._id.slice(-6)}</bdi>
                </h2>
                <p>{o.items.map((i) => `${i.title} (${i.quantity})`).join("، ")}</p>
                <small>
                  {money(o.total)} · {o.fulfillment === "pickup" ? "استلام من الجناح" : "توصيل"} ·{" "}
                  {new Date(o.createdAt).toLocaleDateString("ar-EG")}
                </small>
              </div>
              <b>{states[o.status] ?? o.status}</b>
              <div className="row-actions">
                {buyer && o.status === "placed" && (
                  <button disabled={busy} onClick={() => cancel(() => void run(`/orders/${o._id}/cancel`))}>
                    إلغاء الطلب
                  </button>
                )}
                {buyer && o.status === "delivered" && (
                  <button disabled={busy} onClick={() => void run(`/orders/${o._id}/confirm-receipt`)}>
                    أكّد الاستلام
                  </button>
                )}
                {!buyer && o.status === "placed" && (
                  <button disabled={busy} onClick={() => move(o, "accepted")}>
                    قبول
                  </button>
                )}
                {!buyer && o.status === "accepted" && (
                  <button
                    disabled={busy}
                    onClick={() => move(o, o.fulfillment === "pickup" ? "ready" : "out_for_delivery")}
                  >
                    {o.fulfillment === "pickup" ? "جاهز للاستلام" : "خرج للتوصيل"}
                  </button>
                )}
                {!buyer && ["ready", "out_for_delivery"].includes(o.status) && (
                  <button disabled={busy} onClick={() => move(o, "delivered")}>
                    تم التسليم
                  </button>
                )}
                {!buyer && ["placed", "accepted"].includes(o.status) && (
                  <button disabled={busy} onClick={() => cancel(() => move(o, "cancelled"))}>
                    إلغاء
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Loaded>
    </>
  );
}
