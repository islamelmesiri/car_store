"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchAnalyticsSummary,
  isAnalyticsSetupError,
  type AnalyticsPeriod,
  type AnalyticsPeriodKey,
  type AnalyticsSummary,
  type AnalyticsTopItem,
} from "@/lib/analytics";
import { isSupabaseConfigured } from "@/lib/supabase";

const PERIODS: Array<{ key: AnalyticsPeriodKey; title: string; hint: string }> = [
  { key: "today", title: "النهارده", hint: "من أول اليوم بتوقيت القاهرة" },
  { key: "last7", title: "آخر 7 أيام", hint: "شاملة النهارده، بتوقيت القاهرة" },
  { key: "last30", title: "آخر 30 يوم", hint: "شاملة النهارده، بتوقيت القاهرة" },
];

const PAGE_LABELS: Record<string, string> = {
  "/": "الصفحة الرئيسية",
  "/shop": "كل المنتجات",
  "/offers": "العروض",
  "/collections": "التصنيفات",
  "/favorites": "المفضلة",
  "/checkout": "إتمام الطلب",
  "/order-success": "تم استلام الطلب",
  "/about": "من نحن",
  "/contact": "تواصل معنا",
  "/faq": "الأسئلة الشائعة",
};

function formatNumber(value: number): string {
  return value.toLocaleString("ar-EG");
}

function pageLabel(item: AnalyticsTopItem): string {
  if (item.label) return item.label;
  if (PAGE_LABELS[item.path]) return PAGE_LABELS[item.path];
  if (item.path.startsWith("/cars/")) return `ماركة: ${item.path.slice("/cars/".length)}`;
  if (item.path.startsWith("/collections/")) {
    return `تصنيف: ${item.path.slice("/collections/".length)}`;
  }
  if (item.path.startsWith("/products/")) {
    return item.path.slice("/products/".length);
  }
  return item.path;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        padding: "9px 0",
        borderTop: "1px solid var(--admin-line)",
      }}
    >
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PeriodCard({
  title,
  hint,
  period,
}: {
  title: string;
  hint: string;
  period: AnalyticsPeriod;
}) {
  const conversion =
    period.uniqueVisitors > 0
      ? `${((period.orders / period.uniqueVisitors) * 100).toLocaleString("ar-EG", {
          maximumFractionDigits: 1,
        })}٪`
      : "—";

  return (
    <section
      style={{
        background: "var(--admin-graphite)",
        border: "1px solid var(--admin-line)",
        borderRadius: 12,
        padding: 18,
        minWidth: 0,
      }}
    >
      <h3 style={{ margin: "0 0 4px" }}>{title}</h3>
      <p className="muted small" style={{ margin: "0 0 8px" }}>
        {hint}
      </p>
      <Metric label="زوار مميزين" value={formatNumber(period.uniqueVisitors)} />
      <Metric label="زيارات (جلسات)" value={formatNumber(period.visits)} />
      <Metric label="مشاهدات صفحات" value={formatNumber(period.pageViews)} />
      <Metric label="ضغطات واتساب" value={formatNumber(period.whatsappClicks)} />
      <Metric label="طلبات مسجلة" value={formatNumber(period.orders)} />
      <Metric label="نسبة التحويل لطلب" value={conversion} />
    </section>
  );
}

function TopList({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: AnalyticsTopItem[];
  emptyText: string;
}) {
  return (
    <section className="panel" style={{ margin: 0, minWidth: 0 }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      {!items.length ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>الصفحة / المنتج</th>
                <th>المشاهدات</th>
                <th>زوار مميزين</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.path}>
                  <td>
                    <div>{pageLabel(item)}</div>
                    <div className="muted small" dir="ltr" style={{ textAlign: "right" }}>
                      {item.path}
                    </div>
                  </td>
                  <td>{formatNumber(item.views)}</td>
                  <td>{formatNumber(item.uniqueVisitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AdminAnalyticsTab() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<AnalyticsPeriodKey>("last30");
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [loadError, setLoadError] = useState("");
  const [setupMissing, setSetupMissing] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    setSetupMissing(false);
    try {
      setSummary(await fetchAnalyticsSummary());
    } catch (error) {
      setSummary(null);
      setSetupMissing(isAnalyticsSetupError(error));
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    fetchAnalyticsSummary()
      .then((result) => {
        if (!cancelled) setSummary(result);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSummary(null);
          setSetupMissing(isAnalyticsSetupError(error));
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasAnyData = summary
    ? Object.values(summary.periods).some(
        (period) =>
          period.uniqueVisitors > 0 ||
          period.pageViews > 0 ||
          period.whatsappClicks > 0 ||
          period.orders > 0,
      )
    : false;

  return (
    <div className="panel">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 8px" }}>الإحصائيات</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 760 }}>
            عدد الزوار والزيارات ومشاهدات الصفحات وضغطات واتساب والطلبات المسجلة.
            العد بيبدأ بعد تركيب التحديث وتشغيل ملف SQL، والزيارات اللي قبل كده مش
            متسجلة ومش هتظهر.
          </p>
        </div>
        <button className="btn ghost small" type="button" onClick={() => void load()} disabled={loading}>
          {loading ? "جارٍ التحديث…" : "تحديث الأرقام"}
        </button>
      </div>

      {!isSupabaseConfigured ? (
        <div className="warn">
          Supabase مش مفعّل في نسخة الموقع دي، فالإحصائيات مش هتتسجل ولا هتظهر.
        </div>
      ) : null}

      {loading ? <p className="muted" style={{ marginTop: 18 }}>جارٍ تحميل الإحصائيات…</p> : null}

      {!loading && loadError ? (
        <div className="warn" role="alert">
          {setupMissing ? (
            <>
              <strong>لسه خطوة SQL ناقصة.</strong>
              <br />
              افتح Supabase ← SQL Editor ← اعمل Query جديدة، والصق محتوى ملف{" "}
              <span dir="ltr">auto-zone-analytics-supabase.sql</span> وشغّله مرة واحدة،
              وبعدين ارجع هنا ودوس «تحديث الأرقام». مش محتاج تضغط حفظ ونشر في الأدمن.
            </>
          ) : (
            <>
              <strong>تعذر تحميل الإحصائيات.</strong>
              <br />
              جرّب «تحديث الأرقام» تاني. لو المشكلة فضلت، ابعت صورة الشاشة دي للدعم.
              <br />
              <span className="small" dir="ltr">
                {loadError}
              </span>
            </>
          )}
        </div>
      ) : null}

      {!loading && !loadError && summary ? (
        <>
          {!hasAnyData ? (
            <div className="warn">
              لسه مفيش زيارات متسجلة. أول ما عميل يفتح الموقع بعد التركيب وتشغيل SQL،
              الأرقام هتبدأ تظهر هنا. صفحة الأدمن نفسها مش بتتحسب.
            </div>
          ) : null}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
              gap: 14,
              marginTop: 18,
            }}
          >
            {PERIODS.map((period) => (
              <PeriodCard
                key={period.key}
                title={period.title}
                hint={period.hint}
                period={summary.periods[period.key]}
              />
            ))}
          </div>

          <div className="admin-row" aria-label="فترة أكثر الصفحات والمنتجات">
            {PERIODS.map((period) => (
              <button
                key={period.key}
                type="button"
                className={`btn small ${selectedPeriod === period.key ? "" : "ghost"}`}
                onClick={() => setSelectedPeriod(period.key)}
              >
                الأكثر مشاهدة: {period.title}
              </button>
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
              gap: 14,
              marginTop: 18,
            }}
          >
            <TopList
              title="أكثر الصفحات مشاهدة"
              items={summary.topPages[selectedPeriod]}
              emptyText="لسه مفيش مشاهدات صفحات في الفترة دي."
            />
            <TopList
              title="أكثر المنتجات مشاهدة"
              items={summary.topProducts[selectedPeriod]}
              emptyText="لسه مفيش مشاهدات لصفحات منتجات في الفترة دي."
            />
          </div>

          <p className="muted small" style={{ marginTop: 18 }}>
            «زائر مميز» معناه متصفح مجهول الهوية، مش شخص معروف بالاسم. نفس الشخص لو
            دخل من الموبايل والكمبيوتر بيتحسب مرتين، ولو مسح بيانات المتصفح بيتحسب
            كزائر جديد. ضغطة واتساب بتتحسب لما يدوس الزرار، حتى لو مبعتش الرسالة بعدها.
            الطلبات هنا هي الطلبات المسجلة في الموقع من غير الملغية، ونسبة التحويل =
            الطلبات ÷ الزوار المميزين.
            {summary.generatedAt
              ? ` آخر تحديث: ${new Date(summary.generatedAt).toLocaleString("ar-EG", {
                  timeZone: summary.timezone || "Africa/Cairo",
                })} بتوقيت القاهرة.`
              : ""}
          </p>
        </>
      ) : null}
    </div>
  );
}
