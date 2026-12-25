import { useEffect } from "react";
import { useAction, useLoad } from "../hooks";

type Item = { _id: string; title: string; body: string; readAt: string | null };

export default function Notifications() {
  const list = useLoad<{ notifications: Item[] }>("/notifications");
  const { busy, run } = useAction(list.reload);
  const { reload } = list;

  useEffect(() => {
    const timer = window.setInterval(() => document.visibilityState === "visible" && reload(), 60_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const unread = list.data?.notifications.filter((n) => !n.readAt) ?? [];
  if (!unread.length) return null;
  return (
    <details className="notifications">
      <summary>إشعارات جديدة ({unread.length})</summary>
      {unread.slice(0, 5).map((n) => (
        <p key={n._id}>
          <b>{n.title}.</b> {n.body}
        </p>
      ))}
      <button disabled={busy} onClick={() => void run("/notifications/read-all", "PATCH")}>
        تعليمها كمقروءة
      </button>
    </details>
  );
}
