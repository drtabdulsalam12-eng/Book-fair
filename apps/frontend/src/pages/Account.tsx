import { useState, type FormEvent } from "react";
import { api, errorText, session } from "../api";
import { Field, Notice, PageTitle } from "../components/ui";
import { useAction } from "../hooks";
import { roleName, type User } from "../types";

/** Both sensitive changes use the same two steps: password, then the emailed code. */
function CodeFlow({
  user,
  kind,
  onDone,
}: {
  user: User;
  kind: "change-password" | "delete-account";
  onDone: (message: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, notice, setNotice, run } = useAction();
  const deleting = kind === "delete-account";

  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const code = String(form.get("code"));
    try {
      const r = await api(
        `/auth/${kind}/confirm`,
        "POST",
        deleting
          ? { currentPassword: password, code, confirmation: "DELETE" }
          : { currentPassword: password, code, newPassword: String(form.get("newPassword")) },
      );
      onDone(r.message ?? "تم.");
    } catch (error) {
      setNotice({ text: errorText(error), ok: false });
    }
  }

  return (
    <>
      {!sent ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(`/auth/${kind}/request-code`, "POST", { currentPassword: password }).then(setSent);
          }}
        >
          <Field
            label="كلمة المرور الحالية"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className={deleting ? "danger" : "primary"} disabled={busy}>
            أرسل كود التأكيد إلى {user.email}
          </button>
        </form>
      ) : (
        <form onSubmit={confirm}>
          <Field
            label="الكود"
            name="code"
            inputMode="numeric"
            dir="ltr"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
          {!deleting && (
            <Field
              label="كلمة المرور الجديدة"
              name="newPassword"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          )}
          {deleting && (
            <label className="check">
              <input type="checkbox" required /> أفهم أن الحذف نهائي
            </label>
          )}
          <button className={deleting ? "danger" : "primary"}>
            {deleting ? "احذف حسابي" : "تغيير كلمة المرور"}
          </button>
        </form>
      )}
      <Notice notice={notice} />
    </>
  );
}

export default function Account({
  user,
  onSignedOut,
}: {
  user: User;
  onSignedOut: (message: string) => void;
}) {
  const done = (message: string) => {
    session.clear();
    onSignedOut(message);
  };
  return (
    <>
      <PageTitle title="حسابي">
        {user.name} · {roleName[user.role]} · {user.email}
      </PageTitle>
      <section className="panel">
        <h2>تغيير كلمة المرور</h2>
        <CodeFlow user={user} kind="change-password" onDone={done} />
      </section>
      <details className="panel">
        <summary>حذف الحساب</summary>
        {["owner", "publisher_owner"].includes(user.role) ? (
          <p>حساب مالك المنصة أو مالك دار النشر لا يُحذف قبل نقل الملكية.</p>
        ) : (
          <>
            <p>
              يُحذف ملفك ومشاركاتك وتعليقاتك ورفوفك وسلتك. تبقى سجلات الطلبات المكتملة بدون بياناتك. يجب أن
              تكون طلباتك كلها مستلمة أو ملغاة.
            </p>
            <CodeFlow user={user} kind="delete-account" onDone={done} />
          </>
        )}
      </details>
    </>
  );
}
