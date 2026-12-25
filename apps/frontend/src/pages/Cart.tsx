import { useState } from "react";
import { api, errorText } from "../api";
import { Loaded, Notice, PageTitle, money } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import type { CartItem } from "../types";

export default function Cart() {
  const cart = useLoad<{ items: CartItem[] }>("/cart");
  const { busy, notice, setNotice, run } = useAction(cart.reload);
  const [fulfillment, setFulfillment] = useState("pickup");
  const [sending, setSending] = useState(false);
  const items = cart.data?.items ?? [];
  const total = items.reduce((sum, i) => sum + (i.bookId?.price ?? 0) * i.quantity, 0);

  async function checkout() {
    setSending(true);
    setNotice(null);
    // One order per publisher. The server removes ordered books from the cart in the same transaction.
    const groups = new Map<string, CartItem[]>();
    for (const item of items) {
      const id = item.bookId?.publisherId?._id;
      if (id) groups.set(id, [...(groups.get(id) ?? []), item]);
    }
    let sent = 0;
    try {
      for (const [publisherId, list] of groups) {
        await api("/orders", "POST", {
          publisherId,
          fulfillment,
          items: list.map((i) => ({ bookId: i.bookId!._id, quantity: i.quantity })),
        });
        sent++;
      }
      setNotice({ text: "أرسلنا طلبك إلى دور النشر. تابعه من صفحة طلباتي.", ok: true });
    } catch (e) {
      setNotice({
        text: `${errorText(e)} أُرسل ${sent} من ${groups.size} طلبات، والباقي ما زال في السلة.`,
        ok: false,
      });
    } finally {
      setSending(false);
      cart.reload();
    }
  }

  return (
    <>
      <PageTitle title="السلة">كل دار نشر تستلم طلبًا منفصلًا. لا يوجد دفع إلكتروني.</PageTitle>
      <Notice notice={notice} />
      <Loaded
        loading={cart.loading}
        error={cart.error}
        retry={cart.reload}
        empty={items.length === 0}
        emptyText="السلة فارغة."
      >
        <ul className="list">
          {items.map((item) => (
            <li key={item._id}>
              <div>
                <h2>{item.bookId?.title ?? "كتاب لم يعد متاحًا"}</h2>
                <small>
                  {item.bookId?.publisherId?.name}
                  {item.bookId && ` · ${money(item.bookId.price)}`}
                </small>
              </div>
              {item.bookId && (
                <label className="qty">
                  الكمية
                  <select
                    value={item.quantity}
                    disabled={busy}
                    onChange={(e) =>
                      void run(`/cart/${item.bookId!._id}`, "POST", { quantity: Number(e.target.value) })
                    }
                  >
                    {Array.from({ length: 10 }, (_, n) => (
                      <option key={n + 1}>{n + 1}</option>
                    ))}
                  </select>
                </label>
              )}
              <button disabled={busy} onClick={() => void run(`/cart/${item._id}`, "DELETE")}>
                حذف
              </button>
            </li>
          ))}
        </ul>
        <div className="checkout">
          <label className="field">
            <span>طريقة الاستلام</span>
            <select value={fulfillment} onChange={(e) => setFulfillment(e.target.value)}>
              <option value="pickup">من جناح الدار، والدفع هناك</option>
              <option value="cod">توصيل، والدفع عند الاستلام</option>
            </select>
          </label>
          <p>
            الإجمالي: <b>{money(total)}</b>
          </p>
          <button className="primary" disabled={sending || busy} onClick={() => void checkout()}>
            {sending ? "جارٍ الإرسال…" : "إرسال الطلب"}
          </button>
        </div>
      </Loaded>
    </>
  );
}
