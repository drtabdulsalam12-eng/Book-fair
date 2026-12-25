import { useState, type FormEvent } from "react";
import { api, errorText } from "../api";
import { Field, Loaded, Notice, PageTitle } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import { isReader, type Publisher as House, type User } from "../types";

const rights: [string, string][] = [
  ["books.manage", "إدارة الكتب"],
  ["posts.publish", "النشر باسم الدار"],
  ["orders.manage", "إدارة الطلبات"],
  ["community.reply", "الرد باسم الدار"],
];
type Run = ReturnType<typeof useAction>["run"];
const read = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  return { form, text: (key: string) => String(form.get(key) ?? "").trim() };
};

export default function Publisher({ user }: { user: User }) {
  const employee = user.role === "publisher_employee";
  const house = useLoad<{ publisher: House | null; permissions?: string[] }>(
    employee ? "/publishers/current" : "/publishers/mine",
  );
  const { busy, notice, run } = useAction(house.reload);
  const publisher = house.data?.publisher;
  const owner = user.role === "publisher_owner";
  const canBooks =
    publisher?.status === "approved" && (owner || house.data?.permissions?.includes("books.manage"));

  return (
    <>
      <PageTitle title={publisher?.name ?? "دار النشر"} />
      <Notice notice={notice} />
      <Loaded loading={house.loading} error={house.error} retry={house.reload}>
        {isReader(user) && publisher?.status === "pending" && <p className="notice">طلبك قيد المراجعة.</p>}
        {isReader(user) && publisher?.status === "rejected" && (
          <p className="notice bad">رُفض الطلب السابق: {publisher.rejectionReason}. يمكنك إرسال طلب جديد.</p>
        )}
        {isReader(user) && (!publisher || publisher.status === "rejected") && (
          <Apply user={user} run={run} busy={busy} />
        )}
        {employee && !publisher && <p>لا توجد دار نشر مرتبطة بحسابك.</p>}
        {owner && publisher && <Profile publisher={publisher} run={run} busy={busy} />}
        {canBooks && <AddBook run={run} busy={busy} />}
        {canBooks && <Import />}
        {owner && <Staff run={run} busy={busy} />}
      </Loaded>
    </>
  );
}

function Apply({ user, run, busy }: { user: User; run: Run; busy: boolean }) {
  const send = (e: FormEvent<HTMLFormElement>) => {
    const { text } = read(e);
    void run("/publishers/apply", "POST", {
      name: text("name"),
      contactEmail: text("contactEmail"),
      description: text("description"),
      website: text("website") || undefined,
      documents: text("documents")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };
  return (
    <form className="panel" onSubmit={send}>
      <h2>طلب اعتماد دار نشر</h2>
      <Field label="اسم الدار" name="name" required minLength={2} maxLength={120} />
      <Field label="البريد الرسمي" name="contactEmail" type="email" defaultValue={user.email} required />
      <Field label="الموقع (اختياري)" name="website" type="url" placeholder="https://" dir="ltr" />
      <label className="field">
        <span>نبذة</span>
        <textarea name="description" maxLength={1200} rows={3} />
      </label>
      <label className="field">
        <span>روابط المستندات، رابط في كل سطر (٥ على الأكثر)</span>
        <textarea name="documents" dir="ltr" rows={3} />
      </label>
      <button className="primary" disabled={busy}>
        إرسال الطلب
      </button>
    </form>
  );
}

function Profile({ publisher: p, run, busy }: { publisher: House; run: Run; busy: boolean }) {
  const save = (e: FormEvent<HTMLFormElement>) => {
    const { text } = read(e);
    const number = (key: string) => (text(key) === "" ? null : Number(text(key)));
    void run("/publishers/mine", "PATCH", {
      name: text("name"),
      contactEmail: text("contactEmail"),
      website: text("website"),
      description: text("description"),
      address: text("address"),
      boothHall: text("boothHall"),
      boothNumber: text("boothNumber"),
      latitude: number("latitude"),
      longitude: number("longitude"),
    });
  };
  return (
    <details className="panel">
      <summary>بيانات الدار</summary>
      <form onSubmit={save}>
        <Field label="اسم الدار" name="name" defaultValue={p.name} required />
        <Field
          label="البريد الرسمي"
          name="contactEmail"
          type="email"
          defaultValue={p.contactEmail}
          required
        />
        <Field label="الموقع" name="website" type="url" defaultValue={p.website} dir="ltr" />
        <Field label="العنوان" name="address" defaultValue={p.address} />
        <Field label="صالة المعرض" name="boothHall" defaultValue={p.boothHall} />
        <Field label="رقم الجناح" name="boothNumber" defaultValue={p.boothNumber} />
        <Field
          label="خط العرض"
          name="latitude"
          type="number"
          step="any"
          min={-90}
          max={90}
          defaultValue={p.latitude ?? ""}
        />
        <Field
          label="خط الطول"
          name="longitude"
          type="number"
          step="any"
          min={-180}
          max={180}
          defaultValue={p.longitude ?? ""}
        />
        <label className="field">
          <span>نبذة</span>
          <textarea name="description" defaultValue={p.description} maxLength={1200} rows={3} />
        </label>
        <button className="primary" disabled={busy}>
          حفظ
        </button>
      </form>
    </details>
  );
}

function AddBook({ run, busy }: { run: Run; busy: boolean }) {
  const authors = useLoad<{ authors: { _id: string; name: string; authorProfile?: { penName?: string } }[] }>(
    "/authors",
  );
  const [translated, setTranslated] = useState(false);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    const element = e.currentTarget;
    const { text } = read(e);
    const ok = await run("/books", "POST", {
      title: text("title"),
      authorName: text("authorName"),
      authorId: text("authorId") || undefined,
      language: text("language"),
      isTranslated: translated,
      translatorName: text("translatorName") || undefined,
      pageCount: Number(text("pageCount")),
      category: text("category"),
      price: Number(text("price")),
      stock: Number(text("stock")),
      coverUrl: text("coverUrl") || undefined,
    });
    if (ok) element.reset();
  };
  return (
    <details className="panel">
      <summary>إضافة كتاب</summary>
      <form onSubmit={add}>
        <Field label="العنوان" name="title" required maxLength={180} />
        <Field label="اسم الكاتب" name="authorName" required maxLength={120} />
        <label className="field">
          <span>ربط بحساب كاتب</span>
          <select name="authorId">
            <option value="">بدون ربط</option>
            {authors.data?.authors.map((a) => (
              <option key={a._id} value={a._id}>
                {a.authorProfile?.penName || a.name}
              </option>
            ))}
          </select>
        </label>
        <Field label="اللغة" name="language" required maxLength={60} />
        <label className="check">
          <input type="checkbox" checked={translated} onChange={(e) => setTranslated(e.target.checked)} />{" "}
          الكتاب مترجم
        </label>
        {translated && <Field label="اسم المترجم" name="translatorName" required maxLength={120} />}
        <Field label="التصنيف" name="category" required maxLength={60} />
        <Field label="عدد الصفحات" name="pageCount" type="number" min={1} required />
        <Field label="السعر بالجنيه" name="price" type="number" min={0} step="0.01" required />
        <Field label="المخزون" name="stock" type="number" min={0} required />
        <Field label="رابط الغلاف (اختياري)" name="coverUrl" type="url" dir="ltr" />
        <button className="primary" disabled={busy}>
          إضافة
        </button>
      </form>
    </details>
  );
}

function Import() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return setNotice({ text: "الحد الأقصى ٨ ميجابايت.", ok: false });
    setBusy(true);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("تعذرت قراءة الملف."));
        reader.readAsDataURL(file);
      });
      const r = await api<{ message: string; data: { skipped: number; errors: string[] } }>(
        "/publishers/books/import",
        "POST",
        { fileName: file.name, fileBase64: dataUrl.split(",")[1] },
      );
      setNotice({
        text: [
          r.message,
          r.data.skipped ? `صفوف متخطاة: ${r.data.skipped}.` : "",
          ...r.data.errors.slice(0, 5),
        ].join(" "),
        ok: true,
      });
    } catch (e) {
      setNotice({ text: errorText(e), ok: false });
    } finally {
      setBusy(false);
      input.value = "";
    }
  }
  return (
    <details className="panel">
      <summary>استيراد كتب من Excel</summary>
      <p>
        الأعمدة المطلوبة: عنوان الكتاب، المؤلف، اللغة، عدد الصفحات، التصنيف، السعر، المخزون. الملفات بصيغة
        xlsx فقط.
      </p>
      <label className="field">
        <span>ملف Excel</span>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => void upload(e.currentTarget)} />
      </label>
      {busy && (
        <p className="quiet" role="status">
          جارٍ الاستيراد…
        </p>
      )}
      <Notice notice={notice} />
    </details>
  );
}

type Person = {
  _id: string;
  name: string;
  email: string;
  isActive?: boolean;
  publisherPermissions?: string[];
  permissions?: string[];
};

function Staff({ run, busy }: { run: Run; busy: boolean }) {
  const staff = useLoad<{ employees: Person[] }>("/publishers/mine");
  const invites = useLoad<{ invites: Person[] }>("/publishers/invites");
  const act = async (path: string, method: string, body?: unknown) => {
    const ok = await run(path, method, body);
    staff.reload();
    invites.reload();
    return ok;
  };
  const invite = async (e: FormEvent<HTMLFormElement>) => {
    const element = e.currentTarget;
    const { form, text } = read(e);
    if (
      await act("/publishers/employees/invite", "POST", {
        name: text("name"),
        email: text("email"),
        permissions: form.getAll("permissions"),
      })
    )
      element.reset();
  };
  return (
    <details className="panel">
      <summary>الموظفون</summary>
      <form onSubmit={invite}>
        <Field label="اسم الموظف" name="name" required minLength={2} />
        <Field label="بريده" name="email" type="email" required />
        <fieldset className="checks">
          <legend>الصلاحيات</legend>
          {rights.map(([id, name]) => (
            <label key={id}>
              <input type="checkbox" name="permissions" value={id} defaultChecked={id === "books.manage"} />{" "}
              {name}
            </label>
          ))}
        </fieldset>
        <button className="primary" disabled={busy}>
          إرسال الدعوة
        </button>
      </form>
      <ul className="list">
        {staff.data?.employees.map((p) => (
          <li key={p._id}>
            <div>
              <h3>{p.name}</h3>
              <small>
                {p.email} · {p.isActive ? "نشط" : "موقوف"}
              </small>
            </div>
            {p.isActive && (
              <>
                <fieldset className="checks">
                  <legend>الصلاحيات</legend>
                  {rights.map(([id, name]) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={p.publisherPermissions?.includes(id) ?? false}
                        onChange={(e) =>
                          void act(`/publishers/employees/${p._id}/permissions`, "PATCH", {
                            permissions: e.target.checked
                              ? [...(p.publisherPermissions ?? []), id]
                              : p.publisherPermissions?.filter((x) => x !== id),
                          })
                        }
                      />{" "}
                      {name}
                    </label>
                  ))}
                </fieldset>
                <button
                  disabled={busy}
                  onClick={() =>
                    window.confirm(`إلغاء وصول ${p.name}؟`) &&
                    void act(`/publishers/employees/${p._id}`, "DELETE")
                  }
                >
                  إلغاء الوصول
                </button>
              </>
            )}
          </li>
        ))}
        {invites.data?.invites.map((p) => (
          <li key={p._id}>
            <div>
              <h3>{p.name}</h3>
              <small>{p.email} · دعوة لم تُقبل</small>
            </div>
            <button disabled={busy} onClick={() => void act(`/publishers/invites/${p._id}`, "DELETE")}>
              إلغاء الدعوة
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
