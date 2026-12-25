import { apiAvailable } from "../api";

// Source for the dates and hall maps: the State Information Service announcement.
const SOURCE =
  "https://sis.gov.eg/ar/%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2-%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%85%D9%8A/%D8%A7%D9%84%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1-%D9%88%D8%A7%D9%84%D8%AA%D9%82%D8%A7%D8%B1%D9%8A%D8%B1/%D9%87%D9%8A%D8%A6%D8%A9-%D8%A7%D9%84%D9%83%D8%AA%D8%A7%D8%A8-%D8%AA%D8%B9%D9%84%D9%86-%D8%AE%D8%B1%D8%A7%D8%A6%D8%B7-%D8%B5%D8%A7%D9%84%D8%A7%D8%AA-%D9%85%D8%B9%D8%B1%D8%B6-%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9-%D8%A7%D9%84%D8%AF%D9%88%D9%84%D9%8A-%D9%84%D9%84%D9%83%D8%AA%D8%A7%D8%A8-%D9%81%D9%89-%D8%AF%D9%88%D8%B1%D8%AA%D9%87-%D8%A7%D9%84%D9%8058/";
const MAPS = "https://gate.ahram.org.eg/media/News/2026/12/16/2026-639330508948970439-897-76962e.pdf";

export default function Fair() {
  return (
    <article className="fair">
      <div className="fair-head">
        <h1>معرض القاهرة الدولي للكتاب، الدورة ٥٨</h1>
        <p className="date-stamp">
          <b>٢٠ يناير</b>
          <span>إلى ٢ فبراير ٢٠٢٧</span>
        </p>
      </div>

      <dl className="facts">
        <dt>المكان</dt>
        <dd>مركز مصر للمعارض الدولية، التجمع الخامس</dd>
        <dt>ضيف الشرف</dt>
        <dd>دولة قطر</dd>
        <dt>خرائط الصالات</dt>
        <dd>
          <a href={MAPS} target="_blank" rel="noopener noreferrer">
            ملف الخرائط (PDF، موقع بوابة الأهرام)
          </a>
        </dd>
      </dl>

      <p className="source">
        المصدر:{" "}
        <a href={SOURCE} target="_blank" rel="noopener noreferrer">
          إعلان الهيئة العامة للاستعلامات
        </a>
        . المواعيد قد تتغير، فراجع الإعلان الرسمي قبل الزيارة. BOOKVERSE مشروع مستقل وليس الموقع الرسمي
        للمعرض.
      </p>

      <h2>قبل أن تذهب</h2>
      <ul className="tips">
        <li>افتح ملف الخرائط على هاتفك قبل الوصول، فقد تكون الشبكة ضعيفة داخل الصالات.</li>
        <li>اكتب أسماء الكتب التي تبحث عنها واسم دار كل كتاب، ثم رتّبها حسب الصالة.</li>
        <li>راجع ما عندك في البيت حتى لا تشتري نسخة ثانية بالخطأ.</li>
      </ul>

      {apiAvailable ? (
        <p>
          <a href="#/books">تصفّح كتب دور النشر</a> أو <a href="#/register">أنشئ حسابًا</a> لتحفظ قائمة أمنياتك.
        </p>
      ) : (
        <p className="notice">
          هذه النسخة المنشورة للعرض فقط: التسجيل والكتالوج غير مفعّلين لأن خادم الموقع لم يُربط بعد.
        </p>
      )}
    </article>
  );
}
