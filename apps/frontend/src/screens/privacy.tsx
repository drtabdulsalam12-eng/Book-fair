import { tr } from "../lib/i18n";
import { Back, Title } from "../ui/kit";

export function Privacy() {
  const sections: [string, string][] = [
    [
      tr("ما الذي نحفظه", "What we keep"),
      tr(
        "اسمك وبريدك ورقم موبايلك إن أضفته، وكلمة سرك مشفّرة، وأمنياتك ورفوفك وحجوزاتك ومنشوراتك وتذاكرك. مستندات دور النشر يراها صاحبها والإدارة فقط.",
        "Your name, email, optional phone, a hashed password, and your wishlist, shelves, reservations, posts and tickets. Publisher documents are visible to their owner and administrators only.",
      ),
    ],
    [
      tr("الترشيح والإحصاءات", "Recommendations and statistics"),
      tr(
        "لا تعمل إلا بموافقتك، ويمكنك إيقافها من الإعدادات. الإحصاءات بلا أسماء.",
        "Both need your consent and can be turned off in settings. Statistics carry no names.",
      ),
    ],
    [
      tr("خدمات خارجية", "Outside services"),
      tr(
        "عند تشغيل الخادم قد يُرسل بريدك لخدمة إرسال الرسائل. المساعد يعمل داخل التطبيق، وصورة الغلاف تُقرأ على جهازك ولا تُرسل.",
        "With a server, your email goes to the mail service. The assistant runs inside the app, and cover photos are read on your device.",
      ),
    ],
    [
      tr("النسخة التجريبية", "Demo version"),
      tr(
        "بدون خادم، كل ما تكتبه يبقى على جهازك فقط، ولا تستخدم بيانات أو مستندات حقيقية.",
        "Without a server, everything stays on your device. Do not use real data or documents.",
      ),
    ],
    [
      tr("الحجز والدفع", "Reservations and payment"),
      tr(
        "لا يوجد دفع داخل التطبيق. الحجز يمكن إلغاؤه قبل التسليم، والبيع واسترجاعه بينك وبين دار النشر.",
        "There is no in-app payment. A reservation can be cancelled before handover; sales and returns are between you and the publisher.",
      ),
    ],
    [
      tr("المحتوى", "Content"),
      tr(
        "يُمنع نشر المسيء أو ما لا تملك حقه. يمكن لأي مستخدم الإبلاغ، وللإدارة الحذف.",
        "No abusive or infringing content. Anyone can report, and administrators can remove it.",
      ),
    ],
    [
      tr("حذف البيانات", "Deleting data"),
      tr("يمكن للقارئ حذف حسابه من الإعدادات.", "Readers can delete their account in settings."),
    ],
  ];
  return (
    <main>
      <Back />
      <Title
        note={tr(
          "تطبيق مستقل، غير تابع للهيئة المنظمة للمعرض.",
          "Independent app, not affiliated with the fair's organisers.",
        )}
      >
        {tr("الخصوصية والشروط", "Privacy and terms")}
      </Title>
      {sections.map(([h, t]) => (
        <section key={h}>
          <h2>{h}</h2>
          <p>{t}</p>
        </section>
      ))}
    </main>
  );
}
