import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  Activity,
  ArrowUpRight,
  ArrowRight,
  BarChart3,
  BadgeCheck,
  Boxes,
  CalendarDays,
  Calculator,
  ClipboardList,
  Clock3,
  ContactRound,
  FileText,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lightbulb,
  LockKeyhole,
  LogOut,
  MessageSquareText,
  MoreHorizontal,
  Package,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Share2,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  UserRound,
  UserPlus,
  Pencil,
  Trash2,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { apiRequest } from "./api.js";

const initialToast = { id: 0, type: "", message: "" };
const moneyFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});
const reportMoneyFormatter = new Intl.NumberFormat("bn-BD", {
  maximumFractionDigits: 0,
  numberingSystem: "beng",
});
const unitPriceFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const reportUnitPriceFormatter = new Intl.NumberFormat("bn-BD", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  numberingSystem: "beng",
});
const reportCountFormatter = new Intl.NumberFormat("bn-BD", {
  maximumFractionDigits: 3,
  numberingSystem: "beng",
});
const reportPrintDateFormatter = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "long",
  year: "numeric",
  numberingSystem: "beng",
});
const reportPrintTimeFormatter = new Intl.DateTimeFormat("bn-BD", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  numberingSystem: "beng",
});

function ReportPrintFooter({ printedBy, printedAt: initialPrintedAt, show = true }) {
  const [printedAt, setPrintedAt] = useState(initialPrintedAt || null);

  useEffect(() => {
    function updatePrintTimestamp() {
      flushSync(() => setPrintedAt(new Date()));
    }

    window.addEventListener("beforeprint", updatePrintTimestamp);
    return () => window.removeEventListener("beforeprint", updatePrintTimestamp);
  }, []);

  if (!show || !printedAt) return null;

  return (
    <div className="report-print-footer">
      প্রিন্টের তারিখ: {reportPrintDateFormatter.format(printedAt)} · প্রিন্টের সময়: {reportPrintTimeFormatter.format(printedAt)} · প্রিন্টকারী: {printedBy || "—"}
    </div>
  );
}

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});
const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";
const SALES_AMOUNT_FIELDS = new Set([
  "labor_cost",
  "delivery_cost",
  "vat_amount",
  "discount_amount",
  "payment_received",
  "special_discount_amount",
]);
const SALES_ITEM_NUMBER_FIELDS = new Set(["quantity", "unit_price"]);
const BENGALI_QUANTITY_PATTERN = "[০-৯0-9]{1,9}([.][০-৯0-9]{1,3})?";
const BENGALI_AMOUNT_PATTERN = "[০-৯0-9]{1,10}([.][০-৯0-9]{1,2})?";
const BENGALI_SIGNED_AMOUNT_PATTERN = "-?[০-৯0-9]{1,10}([.][০-৯0-9]{1,2})?";
const BENGALI_FORMATTED_AMOUNT_PATTERN = "(?:[০-৯0-9]{1,3}(?:,[০-৯0-9]{2,3})*|[০-৯0-9]+)(?:[.][০-৯0-9]{1,2})?";

function normalizeBengaliDigits(value) {
  return String(value ?? "").replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
}

function formatBengaliDigits(value) {
  return String(value ?? "").replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)]);
}

function localDateInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localMonthStartInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
}

function formatBengaliReportDate(value) {
  return new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${value}T00:00:00Z`));
}

function ShopPrintHeader({ shop, className = "" }) {
  const memoHeading = shop?.memo_heading?.trim();
  const shopName = memoHeading || shop?.shop_name || "মিতালী রেডিও ইলেকট্রিক";
  const shopLabel = memoHeading || !shop?.id
    ? shopName
    : new RegExp(`\\(\\s*Shop-${shop.id}\\s*\\)\\s*$`, "i").test(shopName)
      ? shopName
      : `${shopName} (Shop-${shop.id})`;
  return (
    <div className={`print-shop-heading ${className}`.trim()}>
      <strong>{shopLabel}</strong>
      {shop?.address ? <span>{shop.address}</span> : null}
      {shop?.contact_number ? <span>{shop.contact_number}</span> : null}
    </div>
  );
}

function formatMoney(value) {
  const amount = Number(value);
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function formatReportMoney(value) {
  const amount = Number(value);
  return reportMoneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function formatUnitPriceMoney(value) {
  const amount = Number(value);
  return unitPriceFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function formatReportUnitPriceMoney(value) {
  const amount = Number(value);
  return reportUnitPriceFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function roundLineTotal(quantity, unitPrice) {
  const total = Number(quantity) * Number(unitPrice);
  return Number.isFinite(total) ? Math.round(total) : 0;
}

function formatReceiptQuantity(value) {
  const quantity = Number(value);
  return reportCountFormatter.format(Number.isFinite(quantity) ? quantity : 0);
}

function promptDeletionReason(recordLabel, showToast) {
  const input = window.prompt(`“${recordLabel}” মুছে ফেলার কারণ লিখুন (আবশ্যক):`);
  if (input === null) return null;
  const reason = input.trim();
  const length = Array.from(reason).length;
  if (length === 0 || length > 500) {
    showToast("error", "মুছে ফেলার কারণ লিখুন (সর্বোচ্চ ৫০০ অক্ষর)।");
    return null;
  }
  return reason;
}

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast.message) return undefined;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast.message) return null;

  return (
    <div
      className={`toast toast-${toast.type}`}
      role={toast.type === "error" ? "alert" : "status"}
    >
      <span className="toast-icon">
        {toast.type === "error" ? "!" : toast.type === "info" ? <Info size={19} /> : <BadgeCheck size={19} />}
      </span>
      <span>{toast.message}</span>
      <button
        className="toast-close"
        type="button"
        aria-label="বার্তা বন্ধ করুন"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}

function BrandMark({ small = false }) {
  return (
    <div className={`brand-mark ${small ? "brand-mark-small" : ""}`}>
      <span className="brand-mark-red" />
      <Zap aria-hidden="true" size={small ? 21 : 27} fill="currentColor" />
    </div>
  );
}

function LoginPage({ onLogin, busy, showToast }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);

  async function handleSubmit(event) {
    event?.preventDefault?.();
    if (!username.trim() || !password) {
      showToast("error", "ব্যবহারকারীর নাম ও পাসওয়ার্ড লিখুন।");
      return;
    }

    await onLogin(username.trim(), password, remember);
  }

  return (
    <main className="page-shell">
      <section className="login-layout">
        <aside className="brand-panel">
          <div className="brand-panel-pattern" aria-hidden="true" />
          <div className="brand-panel-content">
            <div className="brand-topline">
              <BrandMark />
              <span className="brand-topline-copy">আপনার বিশ্বস্ত ইলেকট্রিক পার্টনার</span>
            </div>

            <div className="brand-copy">
              <p className="eyebrow">বিসমিল্লাহির রাহমানির রাহিম</p>
              <p className="brand-kicker">মেসার্স</p>
              <h1>
                মিতালী
                <span>রেডিও ইলেকট্রিক</span>
              </h1>
              <div className="brand-underline" />
              <p className="brand-description">
                সব ধরনের বৈদ্যুতিক পণ্য, দেশি-বিদেশি বৈদ্যুতিক সরঞ্জামাদি
                পাইকারি ও খুচরা বিক্রেতা।
              </p>
            </div>

            <div className="shop-illustration" aria-hidden="true">
              <div className="illustration-glow" />
              <div className="bulb-halo">
                <Lightbulb size={78} strokeWidth={1.35} />
              </div>
              <div className="electric-orbit orbit-one" />
              <div className="electric-orbit orbit-two" />
              <div className="illustration-spark spark-one">✦</div>
              <div className="illustration-spark spark-two">✦</div>
              <div className="illustration-chip">
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>

            <div className="brand-footer">
              <span className="wholesale-badge">
                <Store size={15} />
                পাইকারি বিক্রয়ের বিশ্বস্ত প্রতিষ্ঠান
              </span>
              <p>
                <span className="green-dot" />
                দোকানের হিসাব এখন এক জায়গায়
              </p>
            </div>
          </div>
          <div className="panel-swoosh panel-swoosh-green" />
          <div className="panel-swoosh panel-swoosh-red" />
        </aside>

        <section className="form-panel" aria-labelledby="login-title">
          <div className="mobile-brand">
            <BrandMark small />
            <span>মিতালী রেডিও ইলেকট্রিক</span>
          </div>

          <div className="login-card">
            <div className="login-heading">
              <span className="login-icon">
                <LockKeyhole size={23} />
              </span>
              <p className="login-overline">স্বাগতম</p>
              <h2 id="login-title">আপনার অ্যাকাউন্টে লগইন করুন</h2>
              <p className="login-hint">দোকানের সফটওয়্যার ব্যবহার করতে তথ্য দিন</p>
            </div>

            <form className="login-form" onSubmit={handleSubmit} noValidate>
              <label className="field-label" htmlFor="username">
                ব্যবহারকারীর নাম
              </label>
              <div className="input-wrap">
                <UserRound className="input-icon" size={19} aria-hidden="true" />
                <input
                  autoComplete="username"
                  id="username"
                  name="username"
                  placeholder="আপনার ইউজারনেম লিখুন"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  disabled={busy}
                />
              </div>

              <div className="password-label-row">
                <label className="field-label" htmlFor="password">
                  পাসওয়ার্ড
                </label>
              </div>
              <div className="input-wrap">
                <KeyRound className="input-icon" size={19} aria-hidden="true" />
                <input
                  autoComplete="current-password"
                  id="password"
                  name="password"
                  placeholder="আপনার পাসওয়ার্ড লিখুন"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy}
                />
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>

              <label className="remember-row">
                <input
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  type="checkbox"
                />
                <span className="custom-checkbox" />
                <span>লগইন মনে রাখুন</span>
              </label>

              <button className="submit-button" disabled={busy} type="submit">
                {busy ? (
                  <>
                    <span className="button-spinner" />
                    যাচাই করা হচ্ছে...
                  </>
                ) : (
                  <>
                    লগইন করুন
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            </form>

            <div className="secure-note">
              <ShieldCheck size={16} />
              <span>আপনার তথ্য সুরক্ষিত ও গোপন রাখা হয়</span>
            </div>
          </div>

          <div className="form-bottom">
            <span>মেসার্স মিতালী রেডিও ইলেকট্রিক</span>
            <span className="bottom-divider">•</span>
            <span>ফেনী, বাংলাদেশ</span>
            <a
              className="system-credit"
              href="https://a2technologiesbd.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              System By A2 Technologies
            </a>
          </div>
        </section>
      </section>

      <footer className="page-footer">
        <span>© {new Date().getFullYear()} মিতালী রেডিও ইলেকট্রিক</span>
        <span>সততা • গুণগত মান • বিশ্বস্ততা</span>
        <a
          className="system-credit"
          href="https://a2technologiesbd.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          System By A2 Technologies
        </a>
      </footer>
    </main>
  );
}

const DASHBOARD_TABS = [
  { id: "overview", label: "ওভারভিউ", icon: LayoutDashboard },
  {
    id: "setup",
    label: "সেটআপ",
    icon: Settings,
    description: "দোকানের পণ্য, গ্রাহক, সরবরাহকারী ও ব্যাংক হিসাব",
    modules: [
      { key: "user-management", title: "ইউজার ও পারমিশন", detail: "কর্মচারীর অ্যাকাউন্ট ও প্রবেশাধিকার", icon: ShieldCheck },
      { key: "shop-management", title: "দোকান পরিচালনা", detail: "দোকান, মেমো ও যোগাযোগের তথ্য", icon: Store },
      { key: "warehouse-management", title: "গুদাম সেটআপ", detail: "কেন্দ্রীয় গুদাম ও যোগাযোগের তথ্য", icon: Boxes },
      { key: "product-setup", title: "পণ্য সেটআপ", detail: "পণ্যের নাম, দাম ও স্টক", icon: PackagePlus },
      { key: "customer-setup", title: "কাস্টমার সেটআপ", detail: "গ্রাহকের তথ্য ও বাকি হিসাব", icon: Users },
      { key: "supplier-setup", title: "সাপ্লায়ার সেটআপ", detail: "সরবরাহকারী, বাকি ও ব্যাংক তথ্য", icon: Truck },
      { key: "bank-setup", title: "ব্যাংক সেটআপ", detail: "ব্যাংক হিসাব ও প্রারম্ভিক ব্যালেন্স", icon: Landmark },
    ],
  },
  {
    id: "purchase",
    label: "ক্রয় ও স্টক",
    icon: Package,
    description: "পণ্য ক্রয়, মজুত এবং সরবরাহকারীর লেনদেন",
    modules: [
      { key: "purchase-create", title: "নতুন ক্রয়", detail: "সাপ্লায়ারের ক্রয় এন্ট্রি", icon: Receipt },
      { key: "warehouse-transfer", title: "গুদাম থেকে দোকানে স্টক", detail: "গুদামের পণ্য দোকানের স্টকে স্থানান্তর করুন", icon: Truck },
      { key: "shop-stock-transfer", title: "দোকান থেকে দোকানে স্টক", detail: "এক দোকানের স্টক অন্য দোকানে স্থানান্তর করুন", icon: Store },
      { key: "supplier-return", title: "সাপ্লায়ার রিটার্ন", detail: "ক্রয়ের পণ্য ফেরত দিয়ে দোকান স্টক কমান", icon: RotateCcw },
      { key: "stock-damage", title: "ড্যামেজ স্টক", detail: "নষ্ট পণ্য এন্ট্রি করে স্টক সমন্বয়", icon: Package },
      { key: "stock-correction", title: "স্টক সমন্বয়", detail: "ভুল opening/current stock কারণসহ বাড়ান বা কমান", icon: PackagePlus },
      { title: "কম স্টকের পণ্য", detail: "পুনরায় অর্ডার করার তালিকা", icon: Package },
      { key: "supplier-payment", title: "সাপ্লায়ার পেমেন্ট", detail: "নগদ বা ব্যাংকে পাওনা পরিশোধ", icon: Wallet },
    ],
  },
  {
    id: "sales",
    label: "বিক্রয়",
    icon: ShoppingCart,
    description: "বিক্রয়, রিটার্ন এবং কাস্টমার পেমেন্ট",
    modules: [
      { key: "sales-create", title: "নতুন বিক্রয়", detail: "কাস্টমার বিল তৈরি করুন", icon: ShoppingCart },
      { key: "quotation-create", title: "কোটেশন", detail: "কাস্টমার বা কোম্পানির জন্য পণ্যের মূল্য প্রস্তাব তৈরি ও প্রিন্ট করুন", icon: FileText },
      { key: "sales-return", title: "কাস্টমার রিটার্ন", detail: "আগের বিলের পণ্য ফেরত ও বকেয়া সমন্বয়", icon: RotateCcw },
      { key: "customer-refund", title: "কাস্টমারকে টাকা ফেরত", detail: "নগদ বা ব্যাংকে টাকা ফেরত দিয়ে কাস্টমার লেজার সমন্বয় করুন", icon: Wallet },
      { key: "customer-payment", title: "বাকি আদায়", detail: "কাস্টমারের কাছ থেকে নগদ বা ব্যাংকে পেমেন্ট গ্রহণ", icon: Wallet },
    ],
  },
  {
    id: "warranty",
    label: "ওয়ারেন্টি",
    icon: Wrench,
    description: "ওয়ারেন্টি ক্লেইম ও সার্ভিসের অবস্থা",
    modules: [
      { title: "নতুন ক্লেইম", detail: "পণ্যের সার্ভিস অনুরোধ নথিভুক্ত করুন", icon: PackagePlus },
      { title: "ক্লেইম তালিকা", detail: "চলমান ও সম্পন্ন ক্লেইম দেখুন", icon: ClipboardList },
      { title: "ওয়ারেন্টি স্টক", detail: "সার্ভিসে থাকা পণ্যের হিসাব", icon: Boxes },
    ],
  },
  {
    id: "banking",
    label: "অন্যান্য হিসাব",
    icon: Landmark,
    description: "ব্যাংক ও নগদ হিসাবের জমা-খরচ ও লেনদেন",
    modules: [
      { key: "bank-transactions", title: "ব্যাংক জমা ও উত্তোলন", detail: "ব্যাংক ব্যালেন্স ও জমা/উত্তোলনের হিসাব", icon: Landmark },
      { key: "other-accounts", title: "অন্যান্য জমা খরচ", detail: "বেতন, ভাড়া, বিল ও দৈনন্দিন জমা-খরচের হিসাব", icon: Activity },
    ],
  },
  {
    id: "reports",
    label: "রিপোর্ট",
    icon: BarChart3,
    description: "দোকানের বিক্রয়, লাভ ও হিসাবের সারাংশ",
    modules: [
      { key: "sales-report", title: "বিক্রয় রিপোর্ট", detail: "বিল খুঁজুন, হিসাব দেখুন ও মেমো পুনরায় প্রিন্ট করুন", icon: BarChart3 },
      { key: "customer-returns-report", title: "কাস্টমার রিটার্ন রিপোর্ট", detail: "তারিখ অনুযায়ী ফেরত আসা পণ্য ও মোট হিসাব দেখুন", icon: RotateCcw },
      { key: "purchase-report", title: "ক্রয় / চালান রিপোর্ট", detail: "তারিখ, সাপ্লায়ার ও চালান অনুযায়ী ক্রয় দেখুন", icon: Receipt },
      { key: "profit-loss", title: "লাভ-ক্ষতি", detail: "বিক্রয়, ফেরত ও FIFO ক্রয়মূল্য থেকে মোট লাভ দেখুন", icon: Activity },
      { key: "customer-ledger", title: "কাস্টমার লেজার", detail: "কাস্টমারের বাকি ও তারিখভিত্তিক লেনদেন দেখুন ও প্রিন্ট করুন", icon: ContactRound },
      { key: "customer-payments-report", title: "বাকি আদায় রিপোর্ট", detail: "তারিখ অনুযায়ী কাস্টমার আদায় দেখুন; অ্যাডমিন সম্পাদনা ও মুছতে পারবেন", icon: Wallet },
      { key: "customer-refunds-report", title: "কাস্টমার রিফান্ড রিপোর্ট", detail: "তারিখ অনুযায়ী টাকা ফেরত দেখুন; অ্যাডমিন সম্পাদনা ও মুছতে পারবেন", icon: Wallet },
      { key: "customer-due-list", title: "কাস্টমার বকেয়া তালিকা", detail: "যেসব কাস্টমারের কাছে টাকা পাওনা আছে, তালিকা ও মোট বকেয়া দেখুন", icon: Users },
      { key: "supplier-ledger", title: "সাপ্লায়ার লেজার", detail: "সাপ্লায়ারের ক্রয়, রিটার্ন, পেমেন্ট ও বকেয়া দেখুন ও প্রিন্ট করুন", icon: Truck },
      { key: "supplier-payable-list", title: "মহাজন পাওনা তালিকা", detail: "যেসব সাপ্লায়ার/মহাজনকে টাকা দিতে হবে, তালিকা ও মোট পাওনা দেখুন", icon: Wallet },
      { key: "stock-report", title: "স্টক রিপোর্ট", detail: "তারিখভিত্তিক মজুত, ক্রয়, বিক্রয় ও সমন্বয়", icon: FileText },
      { key: "stock-transfer-report", title: "স্টক ট্রান্সফার রিপোর্ট", detail: "তারিখ অনুযায়ী কোন পণ্য কোথায় স্থানান্তর হয়েছে দেখুন", icon: Truck },
      { key: "warehouse-stock", title: "গুদাম স্টক রিপোর্ট", detail: "গুদামভিত্তিক মজুত দেখুন ও প্রিন্ট করুন", icon: Boxes },
      { key: "cashbook-report", title: "ক্যাশবুক রিপোর্ট", detail: "নগদ জমা-খরচ ও ব্যাংক জমা/উত্তোলনের ক্যাশ-পক্ষ দেখুন", icon: Wallet },
    ],
  },
];

const DASHBOARD_METRICS = [
  { key: "today_sales", label: "আজকের বিক্রয়", icon: ShoppingCart, color: "green", note: "আজকের নিট বিক্রয়" },
  { key: "today_cash_sales_and_collection", label: "আজকের মোট আদায়", icon: Wallet, color: "rose", note: "নগদ বিক্রয় ও বাকি আদায়" },
  { key: "today_purchases", label: "আজকের ক্রয়", icon: Receipt, color: "blue", note: "আজ দোকান ও গুদামে ক্রয়" },
  { key: "total_products", label: "মোট পণ্য", icon: Boxes, color: "amber", note: "ক্যাটালগে থাকা মোট পণ্য" },
  { key: "today_customer_payments", label: "আজকের বাকি আদায়", icon: Wallet, color: "rose", note: "আজ কাস্টমারের কাছ থেকে আদায়" },
  { key: "today_customer_returns", label: "কাস্টমার রিটার্ন", icon: RotateCcw, color: "amber", note: "আজ ফেরত আসা পণ্যের মোট" },
  { key: "sms_balance", label: "SMS ব্যালেন্স", icon: MessageSquareText, color: "blue", note: "SMS পাঠানোর অবশিষ্ট ব্যালেন্স" },
];

const ELECTRICAL_UNITS = [
  { value: "pcs", label: "পিস (Pcs)" },
  { value: "box", label: "বক্স (Box)" },
  { value: "set", label: "সেট (Set)" },
  { value: "meter", label: "মিটার (Meter)" },
  { value: "গজ", label: "গজ (Gaj)" },
  { value: "ফুট", label: "ফুট (Ft)" },
  { value: "গ্রাম", label: "গ্রাম (g)" },
  { value: "কেজি", label: "কেজি (Kg)" },
  { value: "roll", label: "রোল (Roll)" },
  { value: "coil", label: "কয়েল (Coil)" },
  { value: "pair", label: "জোড়া (Pair)" },
  { value: "pack", label: "প্যাকেট (Pack)" },
  { value: "dozen", label: "ডজন (Dozen)" },
  { value: "bundle", label: "বান্ডিল (Bundle)" },
  { value: "carton", label: "কার্টন (Carton)" },
];

const ELECTRICAL_CATEGORIES = [
  "লাইট ও বাল্ব",
  "ফ্যান",
  "সুইচ ও সকেট",
  "তার ও কেবল",
  "MCB ও সার্কিট ব্রেকার",
  "ডিস্ট্রিবিউশন বোর্ড ও বক্স",
  "প্লাগ, হোল্ডার ও কানেক্টর",
  "LED প্যানেল ও ডাউনলাইট",
  "টিউব লাইট ও অ্যাক্সেসরিজ",
  "LED ড্রাইভার ও পাওয়ার সাপ্লাই",
  "মাল্টিপ্লাগ ও এক্সটেনশন বোর্ড",
  "ইনসুলেশন টেপ ও কেবল টাই",
  "কনডুইট পাইপ ও ফিটিংস",
  "ব্যাটারি ও চার্জার",
  "IPS, UPS ও ইনভার্টার",
  "সোলার প্যানেল ও অ্যাক্সেসরিজ",
  "ভোল্টেজ স্ট্যাবিলাইজার",
  "মোটর ও পানির পাম্প",
  "ইলেকট্রিক আয়রন ও হিটার",
  "ডোরবেল ও কলিং বেল",
  "ইলেকট্রিক টুলস",
  "রেডিও ও অডিও পণ্য",
  "গৃহস্থালি বৈদ্যুতিক পণ্য",
  "অন্যান্য",
];

const PRODUCT_CATEGORY_KEYWORDS = [
  ["ইনসুলেশন টেপ ও কেবল টাই", ["insulation tape", "electrical tape", "cable tie", "ইনসুলেশন টেপ", "কেবল টাই"]],
  ["মাল্টিপ্লাগ ও এক্সটেনশন বোর্ড", ["multiplug", "multi plug", "multi-plug", "extension board", "মাল্টিপ্লাগ", "এক্সটেনশন বোর্ড"]],
  ["কনডুইট পাইপ ও ফিটিংস", ["conduit", "কনডুইট"]],
  ["LED ড্রাইভার ও পাওয়ার সাপ্লাই", ["led driver", "power supply", "ড্রাইভার", "পাওয়ার সাপ্লাই"]],
  ["LED প্যানেল ও ডাউনলাইট", ["led panel", "panel light", "downlight", "down light", "ডাউনলাইট", "প্যানেল লাইট"]],
  ["টিউব লাইট ও অ্যাক্সেসরিজ", ["tube light", "tubelight", "টিউব লাইট"]],
  ["MCB ও সার্কিট ব্রেকার", ["mcb", "circuit breaker", "সার্কিট ব্রেকার"]],
  ["ডিস্ট্রিবিউশন বোর্ড ও বক্স", ["distribution board", "db box", "ডিস্ট্রিবিউশন বোর্ড"]],
  ["প্লাগ, হোল্ডার ও কানেক্টর", ["plug", "holder", "connector", "প্লাগ", "হোল্ডার", "কানেক্টর"]],
  ["সুইচ ও সকেট", ["switch", "socket", "সুইচ", "সকেট"]],
  ["তার ও কেবল", ["wire", "cable", "তার", "কেবল"]],
  ["ব্যাটারি ও চার্জার", ["battery", "charger", "ব্যাটারি", "চার্জার"]],
  ["IPS, UPS ও ইনভার্টার", ["ips", "ups", "inverter", "ইনভার্টার"]],
  ["সোলার প্যানেল ও অ্যাক্সেসরিজ", ["solar", "সোলার"]],
  ["ভোল্টেজ স্ট্যাবিলাইজার", ["stabilizer", "স্ট্যাবিলাইজার"]],
  ["মোটর ও পানির পাম্প", ["motor", "water pump", "পাম্প"]],
  ["ইলেকট্রিক আয়রন ও হিটার", ["iron", "heater", "আয়রন", "হিটার"]],
  ["ডোরবেল ও কলিং বেল", ["doorbell", "calling bell", "ডোরবেল", "কলিং বেল"]],
  ["ইলেকট্রিক টুলস", ["electric tool", "drill", "soldering", "টুলস"]],
  ["রেডিও ও অডিও পণ্য", ["radio", "speaker", "audio", "রেডিও", "স্পিকার"]],
  ["ফ্যান", ["fan", "ফ্যান"]],
  ["লাইট ও বাল্ব", ["light", "lightbulb", "lighting", "flashlight", "bulb", "lamp", "লাইট", "বাল্ব"]],
  ["গৃহস্থালি বৈদ্যুতিক পণ্য", ["home appliance", "household appliance", "গৃহস্থালি"]],
];

function suggestProductCategory(productName) {
  const normalizedName = productName.trim().toLocaleLowerCase();
  for (const [category, keywords] of PRODUCT_CATEGORY_KEYWORDS) {
    if (keywords.some((keyword) => {
      const normalizedKeyword = keyword.toLocaleLowerCase();
      if (/^[a-z0-9 -]+$/i.test(normalizedKeyword)) {
        const words = normalizedKeyword.split(/\s+/).join("\\s+");
        return new RegExp(`(^|[^a-z0-9])${words}(?=$|[^a-z0-9])`, "i").test(normalizedName);
      }
      return normalizedName.includes(normalizedKeyword);
    })) {
      return category;
    }
  }
  return "";
}

const ELECTRICAL_BRANDS = [
  "এবিবি",
  "বিজলী",
  "বিআরবি",
  "এনার্জিপ্যাক",
  "হ্যাভেলস",
  "কে.ডি.কে.",
  "লুমিনাস",
  "মিয়াকো",
  "ন্যাশনাল",
  "অপল",
  "প্যানাসনিক",
  "ফিলিপস",
  "পলিক্যাব",
  "রহিমআফরোজ",
  "আরআর ক্যাবল",
  "স্নাইডার ইলেকট্রিক",
  "সিমেন্স",
  "সিঙ্গার",
  "সুপার স্টার",
  "ভিশন",
  "ওয়ালটন",
];

const ELECTRICAL_BRAND_TRANSLATIONS = {
  abb: "এবিবি",
  bizli: "বিজলী",
  brb: "বিআরবি",
  energypac: "এনার্জিপ্যাক",
  havells: "হ্যাভেলস",
  kdk: "কে.ডি.কে.",
  luminous: "লুমিনাস",
  miyako: "মিয়াকো",
  national: "ন্যাশনাল",
  opple: "অপল",
  panasonic: "প্যানাসনিক",
  philips: "ফিলিপস",
  polycab: "পলিক্যাব",
  rahimafrooz: "রহিমআফরোজ",
  "rr kabel": "আরআর ক্যাবল",
  "schneider electric": "স্নাইডার ইলেকট্রিক",
  siemens: "সিমেন্স",
  singer: "সিঙ্গার",
  "super star": "সুপার স্টার",
  vision: "ভিশন",
  walton: "ওয়ালটন",
};

function ProductSetupForm({
  token,
  shopId,
  shop,
  printedBy,
  onClose,
  onDataChanged,
  showToast,
  canEdit,
  canDelete,
  canCopyToAllShops,
}) {
  const [values, setValues] = useState({
    product_name: "",
    product_code: "",
    category: "",
    brand: "",
    unit: "",
    purchase_price: "",
    sale_price: "",
    current_stock: "",
    min_stock: "",
    tracks_serial_number: false,
  });
  const [customCategory, setCustomCategory] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [savedBrands, setSavedBrands] = useState([]);
  const [addingBrand, setAddingBrand] = useState(false);
  const [brandDraft, setBrandDraft] = useState("");
  const [copyToAllShops, setCopyToAllShops] = useState(true);
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(10);
  const [printingProducts, setPrintingProducts] = useState(false);
  const [productPrintTimestamp, setProductPrintTimestamp] = useState(null);
  const [categoryManuallySelected, setCategoryManuallySelected] = useState(false);

  async function loadProducts() {
    setLoadingProducts(true);
    try {
      const response = await apiRequest("/products/list.php", { token, shopId });
      setProducts(response.data.products);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingProducts(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/products/brands.php", { token, shopId }),
      apiRequest("/products/list.php", { token, shopId }),
    ])
      .then(([brandResponse, productResponse]) => {
        if (!active) return;
        setSavedBrands(brandResponse.data.brands);
        setProducts(productResponse.data.products);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  function startCreate() {
    setCategoryManuallySelected(false);
    setValues({
      product_name: "",
      product_code: "",
      category: "",
      brand: "",
      unit: "",
      purchase_price: "",
      sale_price: "",
      current_stock: "",
      min_stock: "",
      tracks_serial_number: false,
    });
    setCustomCategory("");
    setAddingCategory(false);
    setCategoryDraft("");
    setAddingBrand(false);
    setBrandDraft("");
    setCopyToAllShops(true);
    setEditingProduct(null);
    setShowEditor(true);
  }

  function startEdit(product) {
    setCategoryManuallySelected(Boolean(String(product.category || "").trim()));
    const categoryIsListed = ELECTRICAL_CATEGORIES.includes(product.category);
    setValues({
      product_name: product.product_name || "",
      product_code: product.product_code || "",
      category: product.category ? (categoryIsListed ? product.category : "__custom__") : "",
      brand: product.brand || "",
      unit: product.unit || "",
      purchase_price: product.purchase_price || "",
      sale_price: product.sale_price || "",
      current_stock: product.current_stock || "0",
      min_stock: product.min_stock || "0",
      tracks_serial_number: Boolean(product.tracks_serial_number),
    });
    setCustomCategory(categoryIsListed ? "" : product.category || "");
    setAddingCategory(false);
    setCategoryDraft("");
    setAddingBrand(false);
    setBrandDraft("");
    setEditingProduct(product);
    setShowEditor(true);
  }

  function printProducts() {
    setProductPrintTimestamp(new Date());
    setPrintingProducts(true);
    requestAnimationFrame(() => {
      window.print();
      setPrintingProducts(false);
    });
  }

  async function deleteProduct(product) {
    if (!window.confirm(`“${product.product_name}” পণ্যটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${product.product_name} পণ্য`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/products/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: product.id, reason }),
      });
      showToast("success", response.message);
      onDataChanged();
      await loadProducts();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    if (name === "product_name" && !categoryManuallySelected) {
      setValues((current) => ({
        ...current,
        product_name: value,
        category: suggestProductCategory(value),
      }));
      return;
    }
    setValues((current) => ({
      ...current,
      [name]: type === "checkbox"
        ? checked
        : ["purchase_price", "sale_price", "current_stock", "min_stock"].includes(name)
          ? normalizeBengaliDigits(value)
          : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.product_name.trim()) {
      showToast("error", "পণ্যের নাম লিখুন।");
      document.getElementById("product-name")?.focus();
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest(editingProduct ? "/products/update.php" : "/products/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...values,
          ...(editingProduct ? { id: editingProduct.id } : {}),
          ...(!editingProduct && canCopyToAllShops ? { copy_to_all_shops: copyToAllShops } : {}),
          category: values.category === "__custom__" ? customCategory.trim() : values.category,
          product_name: values.product_name.trim(),
        }),
      });
      const savedBrand = values.brand.trim();
      if (savedBrand) {
        setSavedBrands((current) => (
          current.some((brand) => brand.toLocaleLowerCase() === savedBrand.toLocaleLowerCase())
            ? current
            : [...current, savedBrand]
        ));
      }
      showToast("success", response.message);
      onDataChanged();
      await loadProducts();
      setShowEditor(false);
      setEditingProduct(null);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  function textField(name, label, placeholder, options = {}) {
    const { type = "text", suggestions, disabled = false } = options;
    const required = name === "product_name";
    const hasValue = Boolean(values[name].trim());
    const numericField = type === "number";
    return (
      <label className="product-form-field" htmlFor={`product-${name}`} key={name}>
        <span className="product-field-label">
          {label}
          {required ? (
            <span className="required-badge">আবশ্যক</span>
          ) : (
            <span className="optional-label">ঐচ্ছিক</span>
          )}
        </span>
        <input
          aria-required={required}
          autoComplete="off"
          className={[
            "product-field-control",
            required ? "product-required-field" : "",
            required && hasValue ? "has-value" : "",
          ].filter(Boolean).join(" ")}
          id={`product-${name}`}
          inputMode={numericField ? "decimal" : undefined}
          list={suggestions ? `product-${name}-suggestions` : undefined}
          maxLength={numericField ? 13 : undefined}
          name={name}
          onChange={updateField}
          pattern={numericField
            ? (name === "current_stock" || name === "min_stock"
              ? BENGALI_QUANTITY_PATTERN
              : BENGALI_AMOUNT_PATTERN)
            : undefined}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          type={numericField ? "text" : type}
          value={numericField ? formatBengaliDigits(values[name]) : values[name]}
        />
        {suggestions ? (
          <datalist id={`product-${name}-suggestions`}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        ) : null}
      </label>
    );
  }

  function unitField() {
    return (
      <label className="product-form-field" htmlFor="product-unit">
        <span className="product-field-label">
          ইউনিট
          <span className="optional-label">ঐচ্ছিক</span>
        </span>
        <SearchableSelect
          className="product-field-control product-select-control"
          id="product-unit"
          name="unit"
          onChange={updateField}
          options={[
            { value: "", label: "ইউনিট নির্বাচন করুন" },
            ...ELECTRICAL_UNITS.map(({ value, label }) => ({ value, label })),
          ]}
          placeholder="ইউনিট লিখে খুঁজুন"
          required={false}
          value={values.unit}
        />
      </label>
    );
  }

  function brandField() {
    const brands = [...new Set([values.brand, ...ELECTRICAL_BRANDS, ...savedBrands]
      .map((brand) => String(brand || "").trim())
      .filter(Boolean))];
    const brandOptions = brands.map((brand) => ({
      value: brand,
      label: ELECTRICAL_BRAND_TRANSLATIONS[brand.toLocaleLowerCase()] || brand,
    }));

    function addBrand() {
      const brand = brandDraft.trim();
      if (!brand) {
        showToast("error", "ব্র্যান্ডের নাম লিখুন।");
        return;
      }
      const brandLength = Array.from(brand).length;
      if (brandLength > 100) {
        showToast("error", "ব্র্যান্ডের নাম ১০০ অক্ষরের মধ্যে লিখুন।");
        return;
      }
      const existingBrand = brands.find(
        (option) => option.toLocaleLowerCase() === brand.toLocaleLowerCase(),
      );
      setValues((current) => ({ ...current, brand: existingBrand || brand }));
      setBrandDraft("");
      setAddingBrand(false);
    }

    return (
      <div className="product-form-field product-brand-field">
        <label className="product-field-label" htmlFor="product-brand">
          ব্র্যান্ড
          <span className="optional-label">ঐচ্ছিক</span>
        </label>
        <div className="product-brand-control">
          <SearchableSelect
            className="product-field-control product-select-control"
            id="product-brand"
            name="brand"
            onChange={updateField}
            options={[{ value: "", label: "ব্র্যান্ড নির্বাচন করুন" }, ...brandOptions]}
            placeholder="ব্র্যান্ড লিখে খুঁজুন"
            value={values.brand}
          />
          <button
            aria-label="নতুন ব্র্যান্ড যোগ করুন"
            className="product-brand-add-button"
            onClick={() => {
              setAddingBrand((current) => !current);
              setBrandDraft("");
            }}
            title="নতুন ব্র্যান্ড যোগ করুন"
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>
        {addingBrand ? (
          <>
            <div className="product-brand-create">
              <input
                aria-label="নতুন ব্র্যান্ডের নাম"
                autoComplete="off"
                className="product-field-control"
                maxLength={100}
                onChange={(event) => setBrandDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addBrand();
                  }
                }}
                placeholder="নতুন ব্র্যান্ডের নাম"
                value={brandDraft}
              />
              <button className="product-brand-confirm-button" onClick={addBrand} type="button">
                যোগ করুন
              </button>
              <button
                className="product-brand-cancel-button"
                onClick={() => {
                  setAddingBrand(false);
                  setBrandDraft("");
                }}
                type="button"
              >
                বাতিল
              </button>
            </div>
            <small className="product-brand-hint">
              পণ্য সংরক্ষণ করলে নতুন ব্র্যান্ডটি তালিকায় যুক্ত হবে।
            </small>
          </>
        ) : null}
      </div>
    );
  }

  function categoryField() {
    const isCustomCategory = values.category === "__custom__";
    const categories = [...new Set([
      values.category === "__custom__" ? customCategory : values.category,
      ...ELECTRICAL_CATEGORIES,
      ...products.map((product) => product.category),
    ]
      .map((category) => String(category || "").trim())
      .filter(Boolean))];
    const categoryOptions = categories.map((category) => ({ value: category, label: category }));

    function addCategory() {
      const category = categoryDraft.trim();
      if (!category) {
        showToast("error", "ক্যাটাগরির নাম লিখুন।");
        return;
      }
      if (Array.from(category).length > 100) {
        showToast("error", "ক্যাটাগরির নাম ১০০ অক্ষরের মধ্যে লিখুন।");
        return;
      }
      const existingCategory = categories.find(
        (option) => option.toLocaleLowerCase() === category.toLocaleLowerCase(),
      );
      setCategoryManuallySelected(true);
      setValues((current) => ({ ...current, category: existingCategory || category }));
      setCustomCategory("");
      setCategoryDraft("");
      setAddingCategory(false);
    }

    return (
      <div className="product-form-field product-category-field">
        <label className="product-field-label" htmlFor="product-category">
          ক্যাটাগরি
          <span className="optional-label">ঐচ্ছিক</span>
        </label>
        <div className="product-category-control">
          <SearchableSelect
            className="product-field-control product-select-control"
            id="product-category"
            name="category"
            onChange={(event) => {
              setCategoryManuallySelected(true);
              updateField(event);
            }}
            options={[
              { value: "", label: "ক্যাটাগরি নির্বাচন করুন" },
              ...categoryOptions,
              { value: "__custom__", label: "তালিকায় নেই — নিজে লিখুন" },
            ]}
            placeholder="ক্যাটাগরি লিখে খুঁজুন"
            value={values.category}
          />
          <button
            aria-label="নতুন ক্যাটাগরি যোগ করুন"
            className="product-category-add-button"
            onClick={() => {
              setAddingCategory((current) => !current);
              setCategoryDraft("");
            }}
            title="নতুন ক্যাটাগরি যোগ করুন"
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>
        {addingCategory ? (
          <>
            <div className="product-category-create">
              <input
                aria-label="নতুন ক্যাটাগরির নাম"
                autoComplete="off"
                className="product-field-control"
                maxLength={100}
                onChange={(event) => setCategoryDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCategory();
                  }
                }}
                placeholder="নতুন ক্যাটাগরির নাম"
                value={categoryDraft}
              />
              <button className="product-category-confirm-button" onClick={addCategory} type="button">
                যোগ করুন
              </button>
              <button
                className="product-category-cancel-button"
                onClick={() => {
                  setAddingCategory(false);
                  setCategoryDraft("");
                }}
                type="button"
              >
                বাতিল
              </button>
            </div>
            <small className="product-category-hint">
              পণ্য সংরক্ষণ করলে নতুন ক্যাটাগরিটি তালিকায় যুক্ত হবে।
            </small>
          </>
        ) : null}
        {isCustomCategory ? (
          <label className="product-form-field" htmlFor="product-custom-category">
            <span className="product-field-label">
              নতুন ক্যাটাগরির নাম
              <span className="optional-label">ঐচ্ছিক</span>
            </span>
            <input
              autoComplete="off"
              className="product-field-control"
              id="product-custom-category"
              maxLength={100}
              onChange={(event) => setCustomCategory(event.target.value)}
              placeholder="ক্যাটাগরির নাম লিখুন"
              value={customCategory}
            />
          </label>
        ) : null}
      </div>
    );
  }

  const normalizedProductSearch = productSearch.trim().toLocaleLowerCase();
  const filteredProducts = products.filter((product) => (
    [
      product.product_name,
      product.product_code,
      product.category,
      product.brand,
      product.unit,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase().includes(normalizedProductSearch))
  ));
  const productPageCount = Math.max(1, Math.ceil(filteredProducts.length / productPageSize));
  const currentProductPage = Math.min(productPage, productPageCount);
  const visibleProducts = filteredProducts.slice(
    (currentProductPage - 1) * productPageSize,
    currentProductPage * productPageSize,
  );

  return (
    <div className="product-modal-backdrop product-setup-backdrop">
      <section
        aria-labelledby="product-form-title"
        aria-modal="true"
        className="product-modal product-setup-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><PackagePlus size={22} /></span>
          <div>
            <h2 id="product-form-title">{editingProduct ? "পণ্য সম্পাদনা" : "নতুন পণ্য সেটআপ"}</h2>
            <p>পণ্যের তথ্য দিন; শুধু পণ্যের নাম আবশ্যক।</p>
          </div>
          <button
            aria-label="ফর্ম বন্ধ করুন"
            className="product-modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {showEditor ? (
        <form className="product-form" onSubmit={handleSubmit}>
          <div className="product-form-grid">
            {textField("product_name", "পণ্যের নাম", "যেমন: LED বাল্ব")}
            {textField("product_code", "পণ্য কোড / বারকোড", "বারকোড বা নিজস্ব কোড")}
            {categoryField()}
            {brandField()}
            {unitField()}
            {textField("purchase_price", "ক্রয়মূল্য (৳)", "0.00", { type: "number", min: "0", step: "0.01" })}
            {textField("sale_price", "বিক্রয়মূল্য (৳)", "0.00", { type: "number", min: "0", step: "0.01" })}
            {textField("current_stock", "বর্তমান দোকান স্টক", "0", {
              type: "number",
              min: "0",
              step: "0.001",
              disabled: Boolean(editingProduct?.has_transactions || editingProduct?.has_warehouse_stock),
            })}
            {textField("min_stock", "ন্যূনতম স্টক সীমা", "0", { type: "number", min: "0", step: "0.001" })}
          </div>
          {editingProduct?.has_transactions || editingProduct?.has_warehouse_stock ? (
            <p className="user-management-note product-stock-note">লেনদেন বা গুদাম স্টক আছে—এখানে সরাসরি স্টক বদলানো যাবে না। ভুল opening/current stock হলে ক্রয় ও স্টক → স্টক সমন্বয় থেকে কারণ লিখে পরিমাণ বাড়ান বা কমান।</p>
          ) : null}

          <label className="serial-option">
            <input
              checked={values.tracks_serial_number}
              name="tracks_serial_number"
              onChange={updateField}
              type="checkbox"
            />
            <span className="serial-checkbox" />
            <span>
              <strong>সিরিয়াল নম্বর রাখতে হবে</strong>
              <small>এই পণ্যের প্রতিটি ইউনিটের আলাদা সিরিয়াল নম্বর ট্র্যাক করুন।</small>
            </span>
          </label>

          {!editingProduct && canCopyToAllShops ? (
            <label className="serial-option product-copy-option">
              <input
                checked={copyToAllShops}
                onChange={(event) => setCopyToAllShops(event.target.checked)}
                type="checkbox"
              />
              <span className="serial-checkbox" />
              <span>
                <strong>সব সক্রিয় দোকানে পণ্যটি কপি করুন</strong>
                <small>অন্য দোকানে পণ্যের তথ্য ও দাম কপি হবে, তবে স্টক শূন্য থাকবে। আগে থেকে থাকা পণ্য বাদ যাবে।</small>
              </span>
            </label>
          ) : null}

          <footer className="product-form-actions">
            <span><span className="required-mark">*</span> আবশ্যক তথ্য</span>
            <div>
              <button
                className="product-cancel-button"
                disabled={saving}
                onClick={() => setShowEditor(false)}
                type="button"
              >
                বাতিল
              </button>
              <button className="product-save-button" disabled={saving} type="submit">
                {saving ? <span className="button-spinner" /> : <Save size={17} />}
                {saving ? "সংরক্ষণ হচ্ছে..." : editingProduct ? "পরিবর্তন সংরক্ষণ" : "পণ্য সংরক্ষণ"}
              </button>
            </div>
          </footer>
        </form>
        ) : (
          <div className="user-list-content">
            <div className="product-list-toolbar">
              <label className="product-list-search" htmlFor="product-list-search">
                <span>পণ্য খুঁজুন</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  id="product-list-search"
                  onChange={(event) => {
                    setProductSearch(event.target.value);
                    setProductPage(1);
                  }}
                  placeholder="নাম, কোড, ক্যাটাগরি বা ব্র্যান্ড"
                  type="search"
                  value={productSearch}
                />
              </label>
              <span className="product-list-count">
                {filteredProducts.length} / {products.length}টি পণ্য
              </span>
              <div className="product-list-toolbar-actions no-print">
                <button
                  className="user-action-button cashbook-print-button"
                  disabled={loadingProducts || filteredProducts.length === 0}
                  onClick={printProducts}
                  type="button"
                >
                  <Printer size={16} /> প্রিন্ট
                </button>
                <button className="product-save-button" onClick={startCreate} type="button">
                  <Plus size={17} /> নতুন পণ্য
                </button>
              </div>
            </div>
            {loadingProducts ? (
              <div className="user-list-empty"><span className="button-spinner" /> পণ্যের তালিকা লোড হচ্ছে...</div>
            ) : products.length === 0 ? (
              <div className="user-list-empty">এখনো কোনো পণ্য যোগ করা হয়নি।</div>
            ) : filteredProducts.length === 0 ? (
              <div className="user-list-empty">এই অনুসন্ধানে কোনো পণ্য পাওয়া যায়নি।</div>
            ) : (
              <div className="user-table-wrap product-setup-table-wrap">
                <table className="user-management-table product-setup-table">
                  <thead>
                    <tr>
                      <th scope="col">পণ্য / কোড</th>
                      <th scope="col">ক্যাটাগরি</th>
                      <th scope="col">ব্র্যান্ড</th>
                      <th scope="col">স্টক</th>
                      <th scope="col">ক্রয়মূল্য</th>
                      <th scope="col">বিক্রয়মূল্য</th>
                      <th scope="col">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleProducts.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <strong>{product.product_name}</strong>
                          <span className="user-table-secondary">{product.product_code || `#${product.id}`}</span>
                        </td>
                        <td>{product.category || "—"}</td>
                        <td>{product.brand || "—"}</td>
                        <td>{numberFormatter.format(Number(product.current_stock) || 0)} {product.unit || ""}</td>
                        <td>৳ {product.purchase_price === null || product.purchase_price === undefined || product.purchase_price === "" ? "—" : formatUnitPriceMoney(product.purchase_price)}</td>
                        <td>৳ {product.sale_price === null || product.sale_price === undefined || product.sale_price === "" ? "—" : formatUnitPriceMoney(product.sale_price)}</td>
                        <td>
                          <div className="user-list-actions">
                            {canEdit ? (
                              <button aria-label={`${product.product_name} এডিট করুন`} className="user-action-button product-action-edit" onClick={() => startEdit(product)} title="এডিট" type="button">
                                <Pencil size={16} />
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                aria-disabled={!product.can_delete}
                                aria-label={product.can_delete ? `${product.product_name} পণ্য মুছুন` : `${product.product_name} পণ্য মুছতে পারবেন না`}
                                className={`user-action-button user-action-delete product-action-trash${product.can_delete ? "" : " product-action-disabled"}`}
                                onClick={() => {
                                  if (product.can_delete) {
                                    deleteProduct(product);
                                  } else {
                                    showToast("error", product.has_transactions
                                      ? "এই পণ্যে লেনদেন আছে, তাই মুছে ফেলা যাবে না।"
                                      : "এই পণ্যে স্টক আছে, তাই মুছে ফেলা যাবে না।");
                                  }
                                }}
                                title={product.can_delete ? "পণ্য মুছুন" : product.has_transactions ? "লেনদেন আছে" : "স্টক আছে"}
                                type="button"
                              >
                                <Trash2 size={16} />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!loadingProducts && filteredProducts.length > 0 ? (
              <div className="product-list-pagination">
                <span>
                  {numberFormatter.format((currentProductPage - 1) * productPageSize + 1)}
                  {"–"}
                  {numberFormatter.format(Math.min(currentProductPage * productPageSize, filteredProducts.length))}
                  {" / "}
                  {numberFormatter.format(filteredProducts.length)}টি
                </span>
                <div>
                  <span className="product-list-page-size">
                    প্রতি পাতায়
                    {[10, 25, 50].map((size) => (
                      <button
                        aria-pressed={productPageSize === size}
                        className={productPageSize === size ? "product-list-page-size-active" : ""}
                        key={size}
                        onClick={() => {
                          setProductPageSize(size);
                          setProductPage(1);
                        }}
                        type="button"
                      >
                        {numberFormatter.format(size)}
                      </button>
                    ))}
                  </span>
                  <button disabled={currentProductPage <= 1} onClick={() => setProductPage(currentProductPage - 1)} type="button">আগের</button>
                  <strong>{numberFormatter.format(currentProductPage)} / {numberFormatter.format(productPageCount)}</strong>
                  <button disabled={currentProductPage >= productPageCount} onClick={() => setProductPage(currentProductPage + 1)} type="button">পরের</button>
                </div>
              </div>
            ) : null}
            {canDelete && products.some((product) => !product.can_delete) ? (
              <p className="user-management-note">লেনদেন বা স্টক থাকা পণ্য মুছতে পারবেন না; তবে অনুমতি থাকলে এডিট করা যাবে।</p>
            ) : null}
          </div>
        )}
        {printingProducts && !showEditor ? (
          <div className="product-setup-print-content">
            <header className="product-setup-print-heading">
              <ShopPrintHeader shop={shop} />
              <strong>পণ্য সেটআপ তালিকা</strong>
              <span>
                মোট পণ্য: {numberFormatter.format(filteredProducts.length)}
                {productSearch.trim() ? ` · অনুসন্ধান: ${productSearch.trim()}` : ""}
              </span>
            </header>
            <table className="user-management-table product-setup-table product-setup-print-table">
              <thead>
                <tr>
                  <th scope="col">পণ্য / কোড</th>
                  <th scope="col">ক্যাটাগরি</th>
                  <th scope="col">ব্র্যান্ড</th>
                  <th scope="col">স্টক</th>
                  <th scope="col">ক্রয়মূল্য</th>
                  <th scope="col">বিক্রয়মূল্য</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.product_name}</strong>
                      <span className="user-table-secondary">{product.product_code || `#${product.id}`}</span>
                    </td>
                    <td>{product.category || "—"}</td>
                    <td>{product.brand || "—"}</td>
                    <td>{numberFormatter.format(Number(product.current_stock) || 0)} {product.unit || ""}</td>
                    <td>৳ {product.purchase_price === null || product.purchase_price === undefined || product.purchase_price === "" ? "—" : formatUnitPriceMoney(product.purchase_price)}</td>
                    <td>৳ {product.sale_price === null || product.sale_price === undefined || product.sale_price === "" ? "—" : formatUnitPriceMoney(product.sale_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ReportPrintFooter printedBy={printedBy} printedAt={productPrintTimestamp} />
          </div>
        ) : null}
      </section>
    </div>
  );
}

const CUSTOMER_LEVELS = ["সাধারণ", "নিয়মিত", "প্রিমিয়াম", "বিশেষ"];

function CustomerSetupForm({
  token,
  shopId,
  onClose,
  onDataChanged,
  onCustomerCreated,
  showToast,
  canEdit,
  canDelete,
  initialShowEditor = false,
}) {
  const [values, setValues] = useState({
    customer_name: "",
    mobile_number: "",
    address: "",
    area: "",
    opening_balance: "",
    credit_limit: "",
    customer_level: "সাধারণ",
  });
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [showEditor, setShowEditor] = useState(initialShowEditor);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [saving, setSaving] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerPage, setCustomerPage] = useState(1);
  const [customerPageSize, setCustomerPageSize] = useState(10);

  async function loadCustomers() {
    setLoadingCustomers(true);
    try {
      const response = await apiRequest("/customers/list.php", { token, shopId });
      setCustomers(response.data.customers);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingCustomers(false);
    }
  }

  useEffect(() => {
    loadCustomers();
  }, [token, shopId]);

  function startCreate() {
    setValues({
      customer_name: "",
      mobile_number: "",
      address: "",
      area: "",
      opening_balance: "",
      credit_limit: "",
      customer_level: "সাধারণ",
    });
    setEditingCustomer(null);
    setShowEditor(true);
  }

  function startEdit(customer) {
    setValues({
      customer_name: customer.customer_name || "",
      mobile_number: customer.mobile_number || "",
      address: customer.address || "",
      area: customer.area || "",
      opening_balance: customer.opening_balance || "",
      credit_limit: customer.credit_limit || "",
      customer_level: customer.customer_level || "সাধারণ",
    });
    setEditingCustomer(customer);
    setShowEditor(true);
  }

  async function deleteCustomer(customer) {
    if (!window.confirm(`“${customer.customer_name}” কাস্টমারটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${customer.customer_name} কাস্টমার`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/customers/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: customer.id, reason }),
      });
      showToast("success", response.message);
      await loadCustomers();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: name === "opening_balance" || name === "credit_limit"
        ? normalizeBengaliDigits(value)
        : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.customer_name.trim()) {
      showToast("error", "কাস্টমারের নাম লিখুন।");
      document.getElementById("customer-name")?.focus();
      return;
    }
    const mobileNumber = values.mobile_number.trim();
    if (
      mobileNumber &&
      (!/^[0-9+().\-\s]+$/.test(mobileNumber) ||
        (mobileNumber.match(/[0-9]/g) || []).length < 7 ||
        (mobileNumber.match(/[0-9]/g) || []).length > 15)
    ) {
      showToast("error", "SMS পাঠানোর জন্য মোবাইল নম্বর ইংরেজি সংখ্যায় (৭–১৫ ডিজিট) লিখুন।");
      document.getElementById("customer-mobile-number")?.focus();
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest(editingCustomer ? "/customers/update.php" : "/customers/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...values,
          ...(editingCustomer ? { id: editingCustomer.id } : {}),
          customer_name: values.customer_name.trim(),
        }),
      });
      showToast("success", response.message);
      await loadCustomers();
      onDataChanged();
      if (!editingCustomer && response.data?.customer) {
        await onCustomerCreated?.(response.data.customer);
      }
      setShowEditor(false);
      setEditingCustomer(null);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  function field(name, label, placeholder, options = {}) {
    const { type = "text", min, step, multiline = false } = options;
    const required = name === "customer_name";
    const hasValue = Boolean(values[name].trim());
    const controlClass = [
      "product-field-control",
      required ? "product-required-field" : "",
      required && hasValue ? "has-value" : "",
    ].filter(Boolean).join(" ");
    const controlProps = {
      "aria-required": required,
      className: controlClass,
      id: `customer-${name.replaceAll("_", "-")}`,
      name,
      onChange: updateField,
      placeholder,
      required,
      value: values[name],
    };

    return (
      <label className="product-form-field" htmlFor={controlProps.id} key={name}>
        <span className="product-field-label">
          {label}
          {required ? (
            <span className="required-badge">আবশ্যক</span>
          ) : (
            <span className="optional-label">ঐচ্ছিক</span>
          )}
        </span>
        {multiline ? (
          <textarea {...controlProps} className={`${controlClass} customer-address-control`} rows={2} />
        ) : (
          <input
            {...controlProps}
            autoComplete={name === "mobile_number" ? "tel" : "off"}
            inputMode={type === "number" ? "decimal" : name === "mobile_number" ? "tel" : undefined}
            maxLength={type === "number" ? (min === undefined ? 14 : 13) : undefined}
            pattern={type === "number"
              ? (min === undefined ? BENGALI_SIGNED_AMOUNT_PATTERN : BENGALI_AMOUNT_PATTERN)
              : undefined}
            type={type === "number" ? "text" : type}
            value={type === "number" ? formatBengaliDigits(values[name]) : values[name]}
          />
        )}
        {name === "mobile_number" ? (
          <span className="customer-mobile-hint">SMS পাঠানোর জন্য ইংরেজি সংখ্যায় লিখুন।</span>
        ) : null}
      </label>
    );
  }

  const normalizedCustomerSearch = customerSearch.trim().toLocaleLowerCase();
  const filteredCustomers = customers.filter((customer) => (
    [
      customer.customer_name,
      customer.mobile_number,
      customer.area,
      customer.address,
      customer.customer_level,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase().includes(normalizedCustomerSearch))
  ));
  const customerPageCount = Math.max(1, Math.ceil(filteredCustomers.length / customerPageSize));
  const currentCustomerPage = Math.min(customerPage, customerPageCount);
  const visibleCustomers = filteredCustomers.slice(
    (currentCustomerPage - 1) * customerPageSize,
    currentCustomerPage * customerPageSize,
  );

  return (
    <div className="product-modal-backdrop">
      <section
        aria-labelledby="customer-form-title"
        aria-modal="true"
        className="product-modal customer-setup-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><Users size={22} /></span>
          <div>
            <h2 id="customer-form-title">{editingCustomer ? "কাস্টমার সম্পাদনা" : "নতুন কাস্টমার সেটআপ"}</h2>
            <p>সব তথ্য বাংলায়; শুধু কাস্টমারের নাম আবশ্যক।</p>
          </div>
          <button
            aria-label="ফর্ম বন্ধ করুন"
            className="product-modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {showEditor ? (
        <form className="product-form" onSubmit={handleSubmit}>
          <div className="product-form-grid">
            {field("customer_name", "কাস্টমারের নাম", "যেমন: আব্দুল করিম")}
            {field("mobile_number", "মোবাইল নম্বর", "যেমন: 01712345678")}
            {field("area", "এলাকা", "যেমন: ফেনী সদর")}
            {field("opening_balance", "পূর্বের বাকি (৳)", "0.00", {
              type: "number",
              step: "0.01",
            })}
            {field("credit_limit", "বাকি সীমা (৳)", "0.00", {
              type: "number",
              min: "0",
              step: "0.01",
            })}
            <label className="product-form-field" htmlFor="customer-customer-level">
              <span className="product-field-label">
                কাস্টমার লেভেল
                <span className="optional-label">ঐচ্ছিক</span>
              </span>
              <SearchableSelect
                className="product-field-control product-select-control"
                id="customer-customer-level"
                name="customer_level"
                onChange={updateField}
                options={CUSTOMER_LEVELS.map((level) => ({ value: level, label: level }))}
                placeholder="কাস্টমার লেভেল লিখে খুঁজুন"
                value={values.customer_level}
              />
            </label>
            {field("address", "ঠিকানা", "বাড়ি, সড়ক বা প্রতিষ্ঠানের ঠিকানা", {
              multiline: true,
            })}
          </div>

          <footer className="product-form-actions">
            <span><span className="required-mark">*</span> আবশ্যক তথ্য</span>
            <div>
              <button
                className="product-cancel-button"
                disabled={saving}
                onClick={() => setShowEditor(false)}
                type="button"
              >
                বাতিল
              </button>
              <button className="product-save-button" disabled={saving} type="submit">
                {saving ? <span className="button-spinner" /> : <Save size={17} />}
                {saving ? "সংরক্ষণ হচ্ছে..." : editingCustomer ? "পরিবর্তন সংরক্ষণ" : "কাস্টমার সংরক্ষণ"}
              </button>
            </div>
          </footer>
        </form>
        ) : (
          <div className="user-list-content">
            <div className="product-list-toolbar">
              <label className="product-list-search" htmlFor="customer-list-search">
                <span>কাস্টমার খুঁজুন</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  id="customer-list-search"
                  onChange={(event) => {
                    setCustomerSearch(event.target.value);
                    setCustomerPage(1);
                  }}
                  placeholder="নাম, মোবাইল, এলাকা বা ঠিকানা"
                  type="search"
                  value={customerSearch}
                />
              </label>
              <span className="product-list-count">
                {numberFormatter.format(filteredCustomers.length)} / {numberFormatter.format(customers.length)} জন
              </span>
              <button className="product-save-button" onClick={startCreate} type="button">
                <Plus size={17} /> নতুন কাস্টমার
              </button>
            </div>
            {loadingCustomers ? (
              <div className="user-list-empty"><span className="button-spinner" /> কাস্টমারের তালিকা লোড হচ্ছে...</div>
            ) : customers.length === 0 ? (
              <div className="user-list-empty">এখনো কোনো কাস্টমার যোগ করা হয়নি।</div>
            ) : filteredCustomers.length === 0 ? (
              <div className="user-list-empty">এই অনুসন্ধানে কোনো কাস্টমার পাওয়া যায়নি।</div>
            ) : (
              <div className="user-table-wrap customer-setup-table-wrap">
                <table className="user-management-table customer-setup-table">
                  <thead>
                    <tr>
                      <th scope="col">কাস্টমারের নাম</th>
                      <th scope="col">মোবাইল</th>
                      <th scope="col">এলাকা / লেভেল</th>
                      <th scope="col">পূর্বের বাকি</th>
                      <th scope="col">বাকি সীমা</th>
                      <th scope="col">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCustomers.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <strong>{customer.customer_name}</strong>
                          <span className="user-table-secondary">{customer.address || "ঠিকানা দেওয়া হয়নি"}</span>
                        </td>
                        <td>{customer.mobile_number || "—"}</td>
                        <td>{[customer.area, customer.customer_level].filter(Boolean).join(" · ") || "—"}</td>
                        <td>৳ {formatMoney(customer.opening_balance)}</td>
                        <td>৳ {customer.credit_limit === null || customer.credit_limit === undefined || customer.credit_limit === "" ? "—" : formatMoney(customer.credit_limit)}</td>
                        <td>
                          <div className="user-list-actions">
                            {canEdit ? (
                              <button aria-label={`${customer.customer_name} এডিট করুন`} className="user-action-button product-action-edit" onClick={() => startEdit(customer)} title="এডিট" type="button">
                                <Pencil size={16} />
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                aria-disabled={!customer.can_delete}
                                aria-label={customer.can_delete
                                  ? `${customer.customer_name} মুছুন`
                                  : `${customer.customer_name} কাস্টমার মুছতে পারবেন না`}
                                className={`user-action-button user-action-delete product-action-trash${customer.can_delete ? "" : " product-action-disabled"}`}
                                onClick={() => {
                                  if (customer.can_delete) {
                                    deleteCustomer(customer);
                                  } else {
                                    showToast("error", customer.has_transactions
                                      ? "এই কাস্টমারের লেনদেন আছে, তাই মুছে ফেলা যাবে না।"
                                      : "এই কাস্টমারের বকেয়া আছে, তাই মুছে ফেলা যাবে না।");
                                  }
                                }}
                                title={customer.can_delete ? "কাস্টমার মুছুন" : customer.has_transactions ? "লেনদেন আছে" : "বকেয়া আছে"}
                                type="button"
                              >
                                <Trash2 size={16} />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!loadingCustomers && filteredCustomers.length > 0 ? (
              <div className="product-list-pagination">
                <span>
                  {numberFormatter.format((currentCustomerPage - 1) * customerPageSize + 1)}
                  {"–"}
                  {numberFormatter.format(Math.min(currentCustomerPage * customerPageSize, filteredCustomers.length))}
                  {" / "}
                  {numberFormatter.format(filteredCustomers.length)} জন
                </span>
                <div>
                  <span className="product-list-page-size">
                    প্রতি পাতায়
                    {[10, 25, 50].map((size) => (
                      <button
                        aria-pressed={customerPageSize === size}
                        className={customerPageSize === size ? "product-list-page-size-active" : ""}
                        key={size}
                        onClick={() => {
                          setCustomerPageSize(size);
                          setCustomerPage(1);
                        }}
                        type="button"
                      >
                        {numberFormatter.format(size)}
                      </button>
                    ))}
                  </span>
                  <button disabled={currentCustomerPage <= 1} onClick={() => setCustomerPage(currentCustomerPage - 1)} type="button">আগের</button>
                  <strong>{numberFormatter.format(currentCustomerPage)} / {numberFormatter.format(customerPageCount)}</strong>
                  <button disabled={currentCustomerPage >= customerPageCount} onClick={() => setCustomerPage(currentCustomerPage + 1)} type="button">পরের</button>
                </div>
              </div>
            ) : null}
            {canDelete && customers.some((customer) => !customer.can_delete) ? (
              <p className="user-management-note">বিক্রয় লেনদেন বা বকেয়া থাকা কাস্টমার মুছতে পারবেন না।</p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function SupplierSetupForm({
  token,
  shopId,
  onClose,
  onDataChanged,
  onSupplierCreated,
  showToast,
  canEdit,
  canDelete,
  initialShowEditor = false,
}) {
  const [values, setValues] = useState({
    supplier_name: "",
    mobile_number: "",
    address: "",
    previous_balance: "",
    contact_person: "",
    contact_mobile: "",
    bank_details: "",
  });
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [showEditor, setShowEditor] = useState(initialShowEditor);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [saving, setSaving] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierPage, setSupplierPage] = useState(1);
  const [supplierPageSize, setSupplierPageSize] = useState(10);

  async function loadSuppliers() {
    setLoadingSuppliers(true);
    try {
      const response = await apiRequest("/suppliers/list.php", { token, shopId });
      setSuppliers(response.data.suppliers);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingSuppliers(false);
    }
  }

  useEffect(() => {
    loadSuppliers();
  }, [token, shopId]);

  function startCreate() {
    setValues({
      supplier_name: "",
      mobile_number: "",
      address: "",
      previous_balance: "",
      contact_person: "",
      contact_mobile: "",
      bank_details: "",
    });
    setEditingSupplier(null);
    setShowEditor(true);
  }

  function startEdit(supplier) {
    setValues({
      supplier_name: supplier.supplier_name || "",
      mobile_number: supplier.mobile_number || "",
      address: supplier.address || "",
      previous_balance: supplier.previous_balance || "",
      contact_person: supplier.contact_person || "",
      contact_mobile: supplier.contact_mobile || "",
      bank_details: supplier.bank_details || "",
    });
    setEditingSupplier(supplier);
    setShowEditor(true);
  }

  async function deleteSupplier(supplier) {
    if (!window.confirm(`“${supplier.supplier_name}” সাপ্লায়ারটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${supplier.supplier_name} সাপ্লায়ার`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/suppliers/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: supplier.id, reason }),
      });
      showToast("success", response.message);
      await loadSuppliers();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: name === "previous_balance" ? normalizeBengaliDigits(value) : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.supplier_name.trim()) {
      showToast("error", "সাপ্লায়ারের নাম লিখুন।");
      document.getElementById("supplier-supplier-name")?.focus();
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest(editingSupplier ? "/suppliers/update.php" : "/suppliers/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...values,
          ...(editingSupplier ? { id: editingSupplier.id } : {}),
          supplier_name: values.supplier_name.trim(),
        }),
      });
      showToast("success", response.message);
      await loadSuppliers();
      onDataChanged();
      if (!editingSupplier && response.data?.supplier) {
        onSupplierCreated?.(response.data.supplier);
      }
      setShowEditor(false);
      setEditingSupplier(null);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  function field(name, label, placeholder, options = {}) {
    const { type = "text", min, maxLength, inputMode, multiline = false } = options;
    const required = name === "supplier_name";
    const hasValue = Boolean(values[name].trim());
    const controlClass = [
      "product-field-control",
      required ? "product-required-field" : "",
      required && hasValue ? "has-value" : "",
    ].filter(Boolean).join(" ");
    const id = `supplier-${name.replaceAll("_", "-")}`;

    return (
      <label className="product-form-field" htmlFor={id} key={name}>
        <span className="product-field-label">
          {label}
          {required ? (
            <span className="required-badge">আবশ্যক</span>
          ) : (
            <span className="optional-label">ঐচ্ছিক</span>
          )}
        </span>
        {multiline ? (
          <textarea
            aria-required={required}
            className={`${controlClass} supplier-bank-details-control`}
            id={id}
            maxLength={maxLength}
            name={name}
            onChange={updateField}
            placeholder={placeholder}
            required={required}
            rows={6}
            value={values[name]}
          />
        ) : (
          <input
            aria-required={required}
            autoComplete={name.includes("mobile") ? "tel" : "off"}
            className={controlClass}
            id={id}
            inputMode={type === "number" ? "decimal" : inputMode}
            maxLength={type === "number" ? (min === undefined ? 14 : 13) : maxLength}
            name={name}
            onChange={updateField}
            pattern={type === "number"
              ? (min === undefined ? BENGALI_SIGNED_AMOUNT_PATTERN : BENGALI_AMOUNT_PATTERN)
              : undefined}
            placeholder={placeholder}
            required={required}
            type={type === "number" ? "text" : type}
            value={type === "number" ? formatBengaliDigits(values[name]) : values[name]}
          />
        )}
      </label>
    );
  }

  const normalizedSupplierSearch = supplierSearch.trim().toLocaleLowerCase();
  const filteredSuppliers = suppliers.filter((supplier) => (
    [
      supplier.supplier_name,
      supplier.mobile_number,
      supplier.address,
      supplier.contact_person,
      supplier.contact_mobile,
      supplier.bank_details,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase().includes(normalizedSupplierSearch))
  ));
  const supplierPageCount = Math.max(1, Math.ceil(filteredSuppliers.length / supplierPageSize));
  const currentSupplierPage = Math.min(supplierPage, supplierPageCount);
  const visibleSuppliers = filteredSuppliers.slice(
    (currentSupplierPage - 1) * supplierPageSize,
    currentSupplierPage * supplierPageSize,
  );

  return (
    <div className="product-modal-backdrop">
      <section
        aria-labelledby="supplier-form-title"
        aria-modal="true"
        className="product-modal supplier-setup-modal supplier-management-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><Truck size={22} /></span>
          <div>
            <h2 id="supplier-form-title">{editingSupplier ? "সাপ্লায়ার সম্পাদনা" : "নতুন সাপ্লায়ার সেটআপ"}</h2>
            <p>সাপ্লায়ারের যোগাযোগ, আগের ব্যালেন্স ও অনলাইন পেমেন্টের ব্যাংক তথ্য দিন।</p>
          </div>
          <button
            aria-label="ফর্ম বন্ধ করুন"
            className="product-modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {showEditor ? (
        <form className="product-form" onSubmit={handleSubmit}>
          <div className="product-form-grid">
            {field("supplier_name", "সাপ্লায়ারের নাম", "প্রতিষ্ঠান বা ব্যক্তির নাম", { maxLength: 180 })}
            {field("mobile_number", "মোবাইল নম্বর", "যেমন: ০১৭১২৩৪৫৬৭৮", { maxLength: 20, inputMode: "tel" })}
            {field("previous_balance", "পূর্বের ব্যালেন্স (৳)", "0.00", {
              type: "number",
              step: "0.01",
              inputMode: "decimal",
            })}
            {field("contact_person", "যোগাযোগ ব্যক্তির নাম", "যার সঙ্গে যোগাযোগ করবেন", { maxLength: 120 })}
            {field("contact_mobile", "যোগাযোগ ব্যক্তির মোবাইল", "যেমন: ০১৮১২৩৪৫৬৭৮", { maxLength: 20, inputMode: "tel" })}
            {field("address", "ঠিকানা", "সাপ্লায়ারের ঠিকানা", { maxLength: 255 })}
          </div>

          <h3 className="supplier-form-section-title">ব্যাংক তথ্য — RTGS / NPSB / অনলাইন পেমেন্ট</h3>
          {field(
            "bank_details",
            "এক বা একাধিক ব্যাংক হিসাবের তথ্য",
            "প্রতি ব্যাংক হিসাব আলাদা লাইনে লিখুন। যেমন:\nব্যাংক: সোনালী ব্যাংক | হিসাবের নাম: মেসার্স ABC | হিসাব নম্বর: 123456 | শাখা: ফেনী | রাউটিং: 123456789 | পদ্ধতি: RTGS\nব্যাংক: ডাচ্-বাংলা ব্যাংক | হিসাবের নাম: মেসার্স ABC | হিসাব নম্বর: 987654 | পদ্ধতি: NPSB",
            { multiline: true, maxLength: 4000 },
          )}

          <footer className="product-form-actions">
            <span><span className="required-mark">*</span> সাপ্লায়ারের নাম আবশ্যক</span>
            <div>
              <button
                className="product-cancel-button"
                disabled={saving}
                onClick={() => setShowEditor(false)}
                type="button"
              >
                বাতিল
              </button>
              <button className="product-save-button" disabled={saving} type="submit">
                {saving ? <span className="button-spinner" /> : <Save size={17} />}
                {saving ? "সংরক্ষণ হচ্ছে..." : editingSupplier ? "পরিবর্তন সংরক্ষণ" : "সাপ্লায়ার সংরক্ষণ"}
              </button>
            </div>
          </footer>
        </form>
        ) : (
          <div className="user-list-content">
            <div className="product-list-toolbar">
              <label className="product-list-search" htmlFor="supplier-list-search">
                <span>সাপ্লায়ার খুঁজুন</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  id="supplier-list-search"
                  onChange={(event) => {
                    setSupplierSearch(event.target.value);
                    setSupplierPage(1);
                  }}
                  placeholder="নাম, মোবাইল, যোগাযোগ বা ঠিকানা"
                  type="search"
                  value={supplierSearch}
                />
              </label>
              <span className="product-list-count">
                {numberFormatter.format(filteredSuppliers.length)} / {numberFormatter.format(suppliers.length)} জন
              </span>
              <button className="product-save-button" onClick={startCreate} type="button">
                <Plus size={17} /> নতুন সাপ্লায়ার
              </button>
            </div>
            {loadingSuppliers ? (
              <div className="user-list-empty"><span className="button-spinner" /> সাপ্লায়ারের তালিকা লোড হচ্ছে...</div>
            ) : suppliers.length === 0 ? (
              <div className="user-list-empty">এখনো কোনো সাপ্লায়ার যোগ করা হয়নি।</div>
            ) : filteredSuppliers.length === 0 ? (
              <div className="user-list-empty">এই অনুসন্ধানে কোনো সাপ্লায়ার পাওয়া যায়নি।</div>
            ) : (
              <div className="user-table-wrap supplier-setup-table-wrap">
                <table className="user-management-table supplier-setup-table">
                  <thead>
                    <tr>
                      <th scope="col">সাপ্লায়ারের নাম</th>
                      <th scope="col">মোবাইল / যোগাযোগ</th>
                      <th scope="col">পূর্বের ব্যালেন্স</th>
                      <th scope="col">ব্যাংক তথ্য</th>
                      <th scope="col">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSuppliers.map((supplier) => (
                      <tr key={supplier.id}>
                        <td>
                          <strong>{supplier.supplier_name}</strong>
                          <span className="user-table-secondary">{supplier.address || "ঠিকানা দেওয়া হয়নি"}</span>
                        </td>
                        <td>
                          {supplier.mobile_number || "—"}
                          {supplier.contact_person || supplier.contact_mobile ? (
                            <span className="user-table-secondary">
                              {[supplier.contact_person, supplier.contact_mobile].filter(Boolean).join(" · ")}
                            </span>
                          ) : null}
                        </td>
                        <td>৳ {formatMoney(supplier.previous_balance)}</td>
                        <td>
                          <span className={`supplier-bank-status ${supplier.bank_details ? "supplier-bank-status-present" : "supplier-bank-status-missing"}`}>
                            {supplier.bank_details ? "সংরক্ষিত" : "তথ্য নেই"}
                          </span>
                        </td>
                        <td>
                          <div className="user-list-actions">
                            {canEdit ? (
                              <button aria-label={`${supplier.supplier_name} এডিট করুন`} className="user-action-button product-action-edit" onClick={() => startEdit(supplier)} title="এডিট" type="button">
                                <Pencil size={16} />
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                aria-disabled={!supplier.can_delete}
                                aria-label={supplier.can_delete
                                  ? `${supplier.supplier_name} মুছুন`
                                  : `${supplier.supplier_name} সাপ্লায়ার মুছতে পারবেন না`}
                                className={`user-action-button user-action-delete product-action-trash${supplier.can_delete ? "" : " product-action-disabled"}`}
                                onClick={() => {
                                  if (supplier.can_delete) {
                                    deleteSupplier(supplier);
                                  } else {
                                    showToast("error", supplier.has_transactions
                                      ? "এই সাপ্লায়ারের লেনদেন আছে, তাই মুছে ফেলা যাবে না।"
                                      : "এই সাপ্লায়ারের বকেয়া আছে, তাই মুছে ফেলা যাবে না।");
                                  }
                                }}
                                title={supplier.can_delete ? "সাপ্লায়ার মুছুন" : supplier.has_transactions ? "লেনদেন আছে" : "বকেয়া আছে"}
                                type="button"
                              >
                                <Trash2 size={16} />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!loadingSuppliers && filteredSuppliers.length > 0 ? (
              <div className="product-list-pagination">
                <span>
                  {numberFormatter.format((currentSupplierPage - 1) * supplierPageSize + 1)}
                  {"–"}
                  {numberFormatter.format(Math.min(currentSupplierPage * supplierPageSize, filteredSuppliers.length))}
                  {" / "}
                  {numberFormatter.format(filteredSuppliers.length)} জন
                </span>
                <div>
                  <span className="product-list-page-size">
                    প্রতি পাতায়
                    {[10, 25, 50].map((size) => (
                      <button
                        aria-pressed={supplierPageSize === size}
                        className={supplierPageSize === size ? "product-list-page-size-active" : ""}
                        key={size}
                        onClick={() => {
                          setSupplierPageSize(size);
                          setSupplierPage(1);
                        }}
                        type="button"
                      >
                        {numberFormatter.format(size)}
                      </button>
                    ))}
                  </span>
                  <button disabled={currentSupplierPage <= 1} onClick={() => setSupplierPage(currentSupplierPage - 1)} type="button">আগের</button>
                  <strong>{numberFormatter.format(currentSupplierPage)} / {numberFormatter.format(supplierPageCount)}</strong>
                  <button disabled={currentSupplierPage >= supplierPageCount} onClick={() => setSupplierPage(currentSupplierPage + 1)} type="button">পরের</button>
                </div>
              </div>
            ) : null}
            {canDelete && suppliers.some((supplier) => !supplier.can_delete) ? (
              <p className="user-management-note">ক্রয়/পেমেন্ট লেনদেন বা বকেয়া থাকা সাপ্লায়ার মুছতে পারবেন না।</p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function BankSetupForm({ token, shopId, onClose, onDataChanged, showToast, canEdit, canDelete }) {
  const emptyValues = {
    bank_name: "",
    account_name: "",
    account_number: "",
    branch_name: "",
    routing_number: "",
    mobile_number: "",
    opening_balance: "0",
    note: "",
  };
  const [values, setValues] = useState(emptyValues);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  async function loadAccounts() {
    setLoading(true);
    try {
      const response = await apiRequest("/banks/list.php", { token, shopId });
      setAccounts(response.data.accounts);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAccounts();
  }, [token, shopId]);

  function startCreate() {
    setValues(emptyValues);
    setEditingAccount(null);
    setShowEditor(true);
  }

  function startEdit(account) {
    setValues({
      bank_name: account.bank_name || "",
      account_name: account.account_name || "",
      account_number: account.account_number || "",
      branch_name: account.branch_name || "",
      routing_number: account.routing_number || "",
      mobile_number: account.mobile_number || "",
      opening_balance: String(account.opening_balance ?? 0),
      note: account.note || "",
    });
    setEditingAccount(account);
    setShowEditor(true);
  }

  async function deleteAccount(account) {
    if (!account.can_delete) {
      showToast("error", account.has_transactions
        ? "লেনদেনে ব্যবহৃত ব্যাংক হিসাব মুছে ফেলা যাবে না।"
        : "প্রারম্ভিক ব্যালেন্স থাকা ব্যাংক হিসাব মুছে ফেলা যাবে না।");
      return;
    }
    if (!window.confirm(`“${account.bank_name} · ${account.account_name}” হিসাবটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${account.bank_name} · ${account.account_name} ব্যাংক হিসাব`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/banks/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: account.id, reason }),
      });
      showToast("success", response.message);
      await loadAccounts();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: name === "opening_balance" ? normalizeBengaliDigits(value) : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await apiRequest(editingAccount ? "/banks/update.php" : "/banks/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...values,
          ...(editingAccount ? { id: editingAccount.id } : {}),
        }),
      });
      showToast("success", response.message);
      await loadAccounts();
      onDataChanged();
      setShowEditor(false);
      setEditingAccount(null);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredAccounts = accounts.filter((account) => (
    [
      account.bank_name,
      account.account_name,
      account.account_number,
      account.branch_name,
      account.routing_number,
      account.mobile_number,
      account.note,
    ].filter(Boolean).some((value) => String(value).toLocaleLowerCase().includes(normalizedSearch))
  ));
  const pageCount = Math.max(1, Math.ceil(filteredAccounts.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleAccounts = filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function field(name, label, options = {}) {
    const { type = "text", maxLength, min, placeholder = "" } = options;
    const required = name === "bank_name" || name === "account_name";
    return (
      <label className="product-form-field" htmlFor={`bank-${name.replaceAll("_", "-")}`} key={name}>
        <span className="product-field-label">{label}{required ? <span className="required-badge">আবশ্যক</span> : <span className="optional-label">ঐচ্ছিক</span>}</span>
        <input
          autoComplete="off"
          className="product-field-control"
          id={`bank-${name.replaceAll("_", "-")}`}
          inputMode={type === "number" ? "decimal" : undefined}
          maxLength={type === "number" ? 13 : maxLength}
          name={name}
          onChange={updateField}
          pattern={type === "number" ? BENGALI_AMOUNT_PATTERN : undefined}
          placeholder={placeholder}
          required={required}
          type={type === "number" ? "text" : type}
          value={type === "number" ? formatBengaliDigits(values[name]) : values[name]}
        />
      </label>
    );
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="bank-setup-title" aria-modal="true" className="product-modal supplier-setup-modal bank-setup-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Landmark size={22} /></span>
          <div>
            <h2 id="bank-setup-title">{showEditor ? (editingAccount ? "ব্যাংক হিসাব সম্পাদনা" : "নতুন ব্যাংক হিসাব") : "ব্যাংক সেটআপ"}</h2>
            <p>ব্যাংক, অ্যাকাউন্টের তথ্য ও প্রারম্ভিক ব্যালেন্স পরিচালনা করুন।</p>
          </div>
          <button aria-label="ব্যাংক সেটআপ বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {showEditor ? (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="product-form-grid">
              {field("bank_name", "ব্যাংকের নাম", { maxLength: 180, placeholder: "যেমন: সোনালী ব্যাংক" })}
              {field("account_name", "হিসাবের নাম", { maxLength: 180, placeholder: "হিসাবের মালিকের নাম" })}
              {field("account_number", "হিসাব নম্বর", { maxLength: 100 })}
              {field("branch_name", "শাখার নাম", { maxLength: 120 })}
              {field("routing_number", "রাউটিং নম্বর", { maxLength: 30 })}
              {field("mobile_number", "মোবাইল নম্বর", { maxLength: 20, placeholder: "ব্যাংক হিসাবের যোগাযোগ নম্বর" })}
              {field("opening_balance", "প্রারম্ভিক ব্যালেন্স (৳)", { type: "number", min: "0", step: "0.01" })}
              {field("note", "নোট", { maxLength: 255 })}
            </div>
            <footer className="product-form-actions">
              <span><span className="required-mark">*</span> ব্যাংক ও হিসাবের নাম আবশ্যক</span>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={() => setShowEditor(false)} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : editingAccount ? "পরিবর্তন সংরক্ষণ" : "ব্যাংক হিসাব সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="user-list-content">
            <div className="product-list-toolbar">
              <label className="product-list-search" htmlFor="bank-account-search">
                <span>ব্যাংক হিসাব খুঁজুন</span>
                <input autoComplete="off" className="product-field-control" id="bank-account-search" onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }} placeholder="ব্যাংক, হিসাব নম্বর, শাখা বা মোবাইল" type="search" value={search} />
              </label>
              <span className="product-list-count">{numberFormatter.format(filteredAccounts.length)} / {numberFormatter.format(accounts.length)}টি হিসাব</span>
              <button className="product-save-button" onClick={startCreate} type="button"><Plus size={17} /> নতুন ব্যাংক হিসাব</button>
            </div>
            {loading ? (
              <div className="user-list-empty"><span className="button-spinner" /> ব্যাংক হিসাব লোড হচ্ছে...</div>
            ) : accounts.length === 0 ? (
              <div className="user-list-empty">এখনো কোনো ব্যাংক হিসাব যোগ করা হয়নি।</div>
            ) : filteredAccounts.length === 0 ? (
              <div className="user-list-empty">এই অনুসন্ধানে কোনো ব্যাংক হিসাব পাওয়া যায়নি।</div>
            ) : (
              <div className="user-table-wrap supplier-setup-table-wrap">
                <table className="user-management-table supplier-setup-table">
                  <thead><tr><th scope="col">ব্যাংক / হিসাব</th><th scope="col">হিসাব নম্বর / শাখা</th><th scope="col">যোগাযোগ</th><th scope="col">প্রারম্ভিক ব্যালেন্স</th><th scope="col">নোট</th><th scope="col">অ্যাকশন</th></tr></thead>
                  <tbody>
                    {visibleAccounts.map((account) => (
                      <tr key={account.id}>
                        <td><strong>{account.bank_name}</strong><span className="user-table-secondary">{account.account_name}</span></td>
                        <td>{account.account_number || "—"}<span className="user-table-secondary">{[account.branch_name, account.routing_number ? `রাউটিং ${account.routing_number}` : ""].filter(Boolean).join(" · ") || "—"}</span></td>
                        <td>{account.mobile_number || "—"}</td>
                        <td>৳ {formatMoney(account.opening_balance)}</td>
                        <td>{account.note || "—"}</td>
                        <td><div className="user-list-actions">
                          {canEdit ? <button aria-label={`${account.bank_name} হিসাব সম্পাদনা করুন`} className="user-action-button product-action-edit" onClick={() => startEdit(account)} title="এডিট" type="button"><Pencil size={16} /></button> : null}
                          {canDelete ? (
                            <button
                              aria-disabled={!account.can_delete}
                              aria-label={account.can_delete ? `${account.bank_name} হিসাব মুছুন` : `${account.bank_name} হিসাব মুছতে পারবেন না`}
                              className={`user-action-button user-action-delete product-action-trash${account.can_delete ? "" : " product-action-disabled"}`}
                              onClick={() => deleteAccount(account)}
                              title={account.can_delete ? "হিসাব মুছুন" : account.has_transactions ? "লেনদেনে ব্যবহৃত" : "প্রারম্ভিক ব্যালেন্স আছে"}
                              type="button"
                            ><Trash2 size={16} /></button>
                          ) : null}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!loading && filteredAccounts.length > 0 ? (
              <div className="product-list-pagination">
                <span>{numberFormatter.format((currentPage - 1) * pageSize + 1)}–{numberFormatter.format(Math.min(currentPage * pageSize, filteredAccounts.length))} / {numberFormatter.format(filteredAccounts.length)}টি</span>
                <div>
                  <span className="product-list-page-size">প্রতি পাতায়{[10, 25, 50].map((size) => (
                    <button aria-pressed={pageSize === size} className={pageSize === size ? "product-list-page-size-active" : ""} key={size} onClick={() => {
                      setPageSize(size);
                      setPage(1);
                    }} type="button">{numberFormatter.format(size)}</button>
                  ))}</span>
                  <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} type="button">আগের</button>
                  <strong>{numberFormatter.format(currentPage)} / {numberFormatter.format(pageCount)}</strong>
                  <button disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} type="button">পরের</button>
                </div>
              </div>
            ) : null}
            {canDelete && accounts.some((account) => !account.can_delete) ? (
              <p className="user-management-note">প্রারম্ভিক ব্যালেন্স বা লেনদেন থাকা ব্যাংক হিসাব মুছে ফেলা যাবে না।</p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function BankTransactionsPanel({ token, shopId, onClose, onDataChanged, showToast, canEdit, canDelete }) {
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [statementSummary, setStatementSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [filters, setFilters] = useState(() => ({
    date_from: localMonthStartInputValue(),
    date_to: localDateInputValue(),
    bank_account_id: "",
  }));
  const [values, setValues] = useState({
    bank_account_id: "",
    transaction_type: "deposit",
    transaction_date: localDateInputValue(),
    amount: "",
    note: "",
  });

  async function loadData(nextFilters = filters) {
    setLoading(true);
    setTransactions([]);
    setStatementSummary(null);
    try {
      const accountResponse = await apiRequest("/banks/list.php", { token, shopId });
      const nextAccounts = accountResponse.data.accounts;
      const selectedAccountId = nextAccounts.some((account) => String(account.id) === nextFilters.bank_account_id)
        ? nextFilters.bank_account_id
        : String(nextAccounts[0]?.id || "");
      const resolvedFilters = { ...nextFilters, bank_account_id: selectedAccountId };
      setAccounts(nextAccounts);
      setFilters(resolvedFilters);

      if (!selectedAccountId) return;

      const query = new URLSearchParams(resolvedFilters);
      const statementResponse = await apiRequest(`/banks/statement.php?${query.toString()}`, { token, shopId });
      setTransactions(statementResponse.data.transactions);
      setStatementSummary(statementResponse.data.summary);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token, shopId]);

  function startCreate() {
    setEditingTransaction(null);
    setValues({
      bank_account_id: String(accounts[0]?.id || ""),
      transaction_type: "deposit",
      transaction_date: localDateInputValue(),
      amount: "",
      note: "",
    });
    setShowEditor(true);
  }

  function startEdit(transaction) {
    setEditingTransaction(transaction);
    setValues({
      bank_account_id: String(transaction.bank_account_id),
      transaction_type: transaction.transaction_type,
      transaction_date: transaction.transaction_date,
      amount: String(transaction.amount),
      note: transaction.note || "",
    });
    setShowEditor(true);
  }

  function updateValue(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: name === "amount" ? normalizeBengaliDigits(value) : value,
    }));
  }

  async function submitTransaction(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await apiRequest(
        editingTransaction ? "/banks/transaction-update.php" : "/banks/transaction-create.php",
        {
          method: "POST",
          token,
          shopId,
          body: JSON.stringify({
            ...values,
            ...(editingTransaction ? { id: editingTransaction.id } : {}),
          }),
        },
      );
      showToast("success", response.message);
      setShowEditor(false);
      setEditingTransaction(null);
      await loadData(filters);
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteTransaction(transaction) {
    const title = transaction.transaction_type === "deposit" ? "ব্যাংকে জমা" : "ব্যাংক উত্তোলন";
    if (!window.confirm(`${title} ৳${formatMoney(transaction.amount)} লেনদেনটি মুছবেন?`)) return;
    const reason = promptDeletionReason(`${title} · ${transaction.bank_name}`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/banks/transaction-delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: transaction.id, reason }),
      });
      showToast("success", response.message);
      await loadData(filters);
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  const totalBalance = accounts.reduce((total, account) => total + Number(account.current_balance || 0), 0);

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="bank-transactions-title" aria-modal="true" className="product-modal stock-report-modal bank-transactions-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Landmark size={22} /></span>
          <div>
            <h2 id="bank-transactions-title">{showEditor ? (editingTransaction ? "ব্যাংক লেনদেন সম্পাদনা" : "নতুন ব্যাংক জমা / উত্তোলন") : "ব্যাংক লেনদেন"}</h2>
            <p>ব্যাংকে জমা হলে ব্যাংক ব্যালেন্স বাড়বে; উত্তোলন হলে কমবে। ক্যাশবুকে জমা/খরচ বিপরীত পাশে দেখাবে।</p>
          </div>
          <button aria-label="ব্যাংক লেনদেন বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {showEditor ? (
          <form className="product-form" onSubmit={submitTransaction}>
            <div className="product-form-grid">
              <label className="product-form-field">
                <span className="product-field-label">লেনদেনের ধরন</span>
                <select className="product-field-control" name="transaction_type" onChange={updateValue} required value={values.transaction_type}>
                  <option value="deposit">ব্যাংকে জমা (ক্যাশ খরচ)</option>
                  <option value="withdrawal">ব্যাংক উত্তোলন (ক্যাশ জমা)</option>
                </select>
              </label>
              <label className="product-form-field">
                <span className="product-field-label">ব্যাংক হিসাব</span>
                <select className="product-field-control" name="bank_account_id" onChange={updateValue} required value={values.bank_account_id}>
                  <option value="">ব্যাংক হিসাব বাছুন</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.bank_name} · {account.account_name}{account.account_number ? ` · ${account.account_number}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="product-form-field">
                <span className="product-field-label">তারিখ</span>
                <input className="product-field-control" name="transaction_date" onChange={updateValue} required type="date" value={values.transaction_date} />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">টাকার পরিমাণ (৳)</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  inputMode="decimal"
                  maxLength={13}
                  name="amount"
                  onChange={updateValue}
                  pattern={BENGALI_AMOUNT_PATTERN}
                  required
                  type="text"
                  value={formatBengaliDigits(values.amount)}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">বিবরণ</span>
                <input className="product-field-control" maxLength={500} name="note" onChange={updateValue} value={values.note} />
              </label>
            </div>
            <footer className="product-form-actions">
              <span>{values.transaction_type === "deposit" ? "ব্যাংক ব্যালেন্স + · ক্যাশবুক খরচ" : "ব্যাংক ব্যালেন্স − · ক্যাশবুক জমা"}</span>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={() => setShowEditor(false)} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || accounts.length === 0} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : editingTransaction ? "পরিবর্তন সংরক্ষণ" : "লেনদেন সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="user-list-content">
            <section aria-labelledby="bank-summary-title" className="bank-summary-report">
              <div className="bank-summary-report-heading">
                <h3 id="bank-summary-title">ব্যাংক সারাংশ</h3>
                <span>{numberFormatter.format(accounts.length)}টি হিসাব</span>
              </div>
              {accounts.length ? (
                <div className="user-table-wrap bank-summary-table-wrap">
                  <table className="user-management-table">
                    <thead><tr><th>ব্যাংকের নাম</th><th>হিসাবের নাম</th><th>হিসাব নম্বর</th><th>বর্তমান ব্যালেন্স (৳)</th></tr></thead>
                    <tbody>
                      {accounts.map((account) => (
                        <tr key={account.id}>
                          <td><strong>{account.bank_name}</strong></td>
                          <td>{account.account_name}</td>
                          <td>{account.account_number || "—"}</td>
                          <td><strong>৳ {formatBengaliDigits(formatMoney(account.current_balance))}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot><tr><th colSpan="3">মোট ব্যাংক ব্যালেন্স</th><th>৳ {formatBengaliDigits(formatMoney(totalBalance))}</th></tr></tfoot>
                  </table>
                </div>
              ) : !loading ? (
                <div className="user-list-empty">প্রথমে সেটআপ → ব্যাংক সেটআপ থেকে ব্যাংক হিসাব যোগ করুন।</div>
              ) : null}
            </section>
            <div className="bank-statement-section">
              <h3>ব্যাংকভিত্তিক বিবরণী</h3>
            <form className="sales-report-filters bank-statement-filters no-print" onSubmit={(event) => {
              event.preventDefault();
              loadData(filters);
            }}>
              <label><span>তারিখ থেকে</span><input className="product-field-control" name="date_from" onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
              <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" name="date_to" onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
              <label>
                <span>ব্যাংক হিসাব</span>
                <select className="product-field-control" disabled={accounts.length === 0} onChange={(event) => setFilters((current) => ({ ...current, bank_account_id: event.target.value }))} required value={filters.bank_account_id}>
                  <option value="">ব্যাংক হিসাব বাছুন</option>
                  {accounts.map((account) => <option key={account.id} value={account.id}>{account.bank_name} · {account.account_name}</option>)}
                </select>
              </label>
              <button className="product-save-button search-action-button" disabled={loading || accounts.length === 0} type="submit">{loading ? <span className="button-spinner" /> : <Search size={16} />} বিবরণী দেখুন</button>
              <button className="product-save-button" disabled={accounts.length === 0} onClick={startCreate} type="button"><Plus size={17} /> নতুন জমা / উত্তোলন</button>
            </form>
            {statementSummary && !loading ? (
              <div className="sales-report-summary bank-statement-summary">
                <div><span>প্রারম্ভিক ব্যালেন্স</span><strong>৳ {formatBengaliDigits(formatMoney(statementSummary.opening_balance))}</strong></div>
                <div><span>মোট জমা</span><strong>৳ {formatBengaliDigits(formatMoney(statementSummary.total_deposits))}</strong></div>
                <div><span>মোট উত্তোলন</span><strong>৳ {formatBengaliDigits(formatMoney(statementSummary.total_withdrawals))}</strong></div>
                <div><span>শেষ ব্যালেন্স</span><strong>৳ {formatBengaliDigits(formatMoney(statementSummary.closing_balance))}</strong></div>
              </div>
            ) : null}
            {accounts.length === 0 && !loading ? null : loading ? (
              <div className="user-list-empty"><span className="button-spinner" /> ব্যাংক লেনদেন লোড হচ্ছে...</div>
            ) : transactions.length === 0 ? (
              <div className="user-list-empty">নির্বাচিত সময়ে এই হিসাবে কোনো ব্যাংক-সম্পর্কিত লেনদেন নেই।</div>
            ) : (
              <div className="user-table-wrap bank-transactions-table-wrap">
                <table className="user-management-table">
                  <thead><tr><th>তারিখ</th><th>লেনদেনের খাত</th><th>বিবরণ</th><th>জমা (৳)</th><th>উত্তোলন (৳)</th><th>চলতি ব্যালেন্স (৳)</th><th>এন্ট্রি করেছেন</th><th className="no-print">অ্যাকশন</th></tr></thead>
                  <tbody>
                    {transactions.map((transaction) => (
                      <tr key={transaction.key}>
                        <td>{formatBengaliReportDate(transaction.transaction_date)}</td>
                        <td><strong>{transaction.head}</strong></td>
                        <td>{transaction.note || "—"}</td>
                        <td>{transaction.transaction_type === "deposit" ? `৳ ${formatBengaliDigits(formatMoney(transaction.amount))}` : "—"}</td>
                        <td>{transaction.transaction_type === "withdrawal" ? `৳ ${formatBengaliDigits(formatMoney(transaction.amount))}` : "—"}</td>
                        <td><strong>৳ {formatBengaliDigits(formatMoney(transaction.balance_after))}</strong></td>
                        <td>{transaction.created_by_name || "—"}</td>
                        <td className="no-print"><div className="user-list-actions">
                          {transaction.source_type === "bank_transaction" && canEdit ? <button aria-label="ব্যাংক লেনদেন সম্পাদনা করুন" className="user-action-button product-action-edit" onClick={() => startEdit(transaction)} title="এডিট" type="button"><Pencil size={16} /></button> : null}
                          {transaction.source_type === "bank_transaction" && canDelete ? <button aria-label="ব্যাংক লেনদেন মুছুন" className="user-action-button user-action-delete product-action-trash" onClick={() => deleteTransaction(transaction)} title="মুছুন" type="button"><Trash2 size={16} /></button> : null}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function OtherAccountsPanel({ token, shopId, onClose, showToast }) {
  const [heads, setHeads] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("entries");
  const [headForm, setHeadForm] = useState({ direction: "expense", head_name: "", referencesText: "" });
  const [editingHeadId, setEditingHeadId] = useState(null);
  const [headSearch, setHeadSearch] = useState("");
  const [headPage, setHeadPage] = useState(1);
  const [headPageSize, setHeadPageSize] = useState(10);
  const [showQuickHeadForm, setShowQuickHeadForm] = useState(false);
  const [quickHeadForm, setQuickHeadForm] = useState({ head_name: "", referencesText: "" });
  const [entryForm, setEntryForm] = useState({
    direction: "expense",
    head_id: "",
    entry_date: localDateInputValue(),
    amount: "",
    reference: "",
    note: "",
  });

  async function load(selectedHeadId = null) {
    setLoading(true);
    try {
      const response = await apiRequest("/other-accounts/list.php", { token, shopId });
      const nextHeads = Array.isArray(response.data?.heads) ? response.data.heads : [];
      setHeads(nextHeads);
      setTransactions(Array.isArray(response.data?.transactions) ? response.data.transactions : []);
      if (selectedHeadId) {
        setEntryForm((current) => ({ ...current, head_id: String(selectedHeadId), reference: "" }));
      }
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token, shopId]);

  async function createHead(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest(editingHeadId ? "/other-accounts/head-update.php" : "/other-accounts/head-create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          id: editingHeadId || undefined,
          direction: headForm.direction,
          head_name: headForm.head_name,
          references: headForm.referencesText.split(/[\r\n,]+/).map((reference) => reference.trim()).filter(Boolean),
        }),
      });
      showToast("success", editingHeadId ? "হেড হালনাগাদ হয়েছে।" : "হেড সংরক্ষণ হয়েছে।");
      setEditingHeadId(null);
      setHeadForm((current) => ({ ...current, head_name: "", referencesText: "" }));
      await load();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  function editHead(head) {
    setEditingHeadId(head.id);
    setHeadForm({
      direction: head.direction,
      head_name: head.head_name,
      referencesText: (head.references || []).join("\n"),
    });
    window.requestAnimationFrame(() => {
      document.getElementById("other-accounts-head-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function selectHeadForSetup(headId) {
    const head = heads.find((item) => String(item.id) === String(headId));
    setEditingHeadId(head ? head.id : null);
    setHeadForm(head
      ? {
        direction: head.direction,
        head_name: head.head_name,
        referencesText: (head.references || []).join("\n"),
      }
      : { direction: headForm.direction, head_name: "", referencesText: "" });
  }

  async function deleteHead(head) {
    if (!window.confirm(`"${head.head_name}" হেডটি মুছে ফেলবেন?`)) return;
    setSaving(true);
    try {
      await apiRequest("/other-accounts/head-delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ id: head.id }),
      });
      showToast("success", "হেড মুছে ফেলা হয়েছে।");
      if (Number(editingHeadId) === Number(head.id)) {
        setEditingHeadId(null);
        setHeadForm({ direction: "expense", head_name: "", referencesText: "" });
      }
      await load();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function createQuickHead(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await apiRequest("/other-accounts/head-create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          direction: entryForm.direction,
          head_name: quickHeadForm.head_name,
          references: quickHeadForm.referencesText.split(/[\r\n,]+/).map((reference) => reference.trim()).filter(Boolean),
        }),
      });
      const createdId = response.data?.id;
      showToast("success", "হেড সংরক্ষণ হয়েছে।");
      setQuickHeadForm({ head_name: "", referencesText: "" });
      setShowQuickHeadForm(false);
      await load(createdId ? String(createdId) : null);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function createEntry(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/other-accounts/transaction-create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify(entryForm),
      });
      showToast("success", "লেনদেন সংরক্ষণ হয়েছে।");
      setEntryForm((current) => ({ ...current, amount: "", reference: "", note: "" }));
      await load();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const filteredHeads = heads.filter((head) => head.direction === entryForm.direction);
  const normalizedHeadSearch = headSearch.trim().toLocaleLowerCase();
  const filteredHeadTable = heads.filter((head) => (
    [head.head_name, head.direction === "income" ? "জমা" : "খরচ", ...(head.references || [])]
      .filter(Boolean)
      .some((value) => String(value).toLocaleLowerCase().includes(normalizedHeadSearch))
  ));
  const headPageCount = Math.max(1, Math.ceil(filteredHeadTable.length / headPageSize));
  const currentHeadPage = Math.min(headPage, headPageCount);
  const visibleHeads = filteredHeadTable.slice(
    (currentHeadPage - 1) * headPageSize,
    currentHeadPage * headPageSize,
  );

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="other-accounts-title" aria-modal="true" className="product-modal stock-report-modal other-accounts-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Activity size={22} /></span>
          <div><h2 id="other-accounts-title">অন্যান্য জমা খরচ</h2><p>হেড সেটআপ ও দৈনিক জমা-খরচ এন্ট্রি করুন।</p></div>
          <button aria-label="অন্যান্য হিসাব বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="other-accounts-tabs no-print">
          <button className={activeTab === "entries" ? "active" : ""} onClick={() => setActiveTab("entries")} type="button">জমা খরচ এন্ট্রি</button>
          <button className={activeTab === "heads" ? "active" : ""} onClick={() => setActiveTab("heads")} type="button">হেড সেটআপ</button>
        </div>
        {loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> তথ্য লোড হচ্ছে...</div>
        ) : activeTab === "heads" ? (
          <div className="other-accounts-content">
            <form className="other-accounts-head-form" id="other-accounts-head-form" onSubmit={createHead}>
              <label className="product-form-field">
                <span className="product-field-label">হেডের দিক</span>
                <select className="product-field-control" onChange={(event) => {
                  setEditingHeadId(null);
                  setHeadForm({ direction: event.target.value, head_name: "", referencesText: "" });
                }} value={headForm.direction}>
                  <option value="expense">খরচ</option>
                  <option value="income">জমা</option>
                </select>
              </label>
              <div className="product-form-field">
                <div className="other-accounts-head-field-heading">
                  <span className="product-field-label">আগের হেড নির্বাচন</span>
                  <button className="user-action-button other-accounts-head-add" onClick={() => selectHeadForSetup("")} type="button">নতুন হেড</button>
                </div>
                <SearchableSelect
                  ariaLabel="আগের হেড নির্বাচন"
                  highlightMatch
                  onChange={(event) => selectHeadForSetup(event.target.value)}
                  options={[
                    { value: "", label: "নতুন হেড / আগের হেড খুঁজুন" },
                    ...heads.filter((head) => head.direction === headForm.direction)
                      .map((head) => ({ value: head.id, label: head.head_name })),
                  ]}
                  placeholder="হেডের নাম লিখে খুঁজুন"
                  portalOptions
                  value={editingHeadId || ""}
                />
              </div>
              <label className="product-form-field">
                <span className="product-field-label">{editingHeadId ? "নির্বাচিত হেডের নাম" : "নতুন হেডের নাম"}</span>
                <input className="product-field-control" maxLength={120} onChange={(event) => setHeadForm((current) => ({ ...current, head_name: event.target.value }))} placeholder="যেমন: বেতন" required value={headForm.head_name} />
              </label>
              <label className="product-form-field other-accounts-references-field">
                <span className="product-field-label">এই হেডের রেফারেন্স <span className="optional-label">প্রতি লাইনে একটি</span></span>
                <textarea className="product-field-control" maxLength={2000} onChange={(event) => setHeadForm((current) => ({ ...current, referencesText: event.target.value }))} placeholder={"ইমাম হোসেন\nমিটার ১"} rows={4} value={headForm.referencesText} />
              </label>
              <button className="product-save-button" disabled={saving} type="submit">{saving ? "সংরক্ষণ হচ্ছে..." : editingHeadId ? "হেড হালনাগাদ করুন" : "হেড সংরক্ষণ করুন"}</button>
            </form>
            <div className="other-accounts-head-toolbar">
              <label>
                <span>হেড/রেফারেন্স খুঁজুন</span>
                <input
                  className="product-field-control"
                  onChange={(event) => {
                    setHeadSearch(event.target.value);
                    setHeadPage(1);
                  }}
                  placeholder="হেড বা রেফারেন্স..."
                  value={headSearch}
                />
              </label>
              <span>{numberFormatter.format(filteredHeadTable.length)}টি হেড</span>
            </div>
            <div className="other-accounts-head-table-wrap">
              <table className="other-accounts-head-table">
                <thead>
                  <tr><th>দিক</th><th>হেডের নাম</th><th>রেফারেন্স</th><th>অ্যাকশন</th></tr>
                </thead>
                <tbody>
                  {visibleHeads.map((head) => (
                    <tr key={head.id}>
                      <td><span className={`other-account-direction ${head.direction}`}>{head.direction === "income" ? "জমা" : "খরচ"}</span></td>
                      <td><strong>{head.head_name}</strong></td>
                      <td>{head.references?.length ? head.references.join(" · ") : "—"}</td>
                      <td>
                        <div className="other-accounts-head-actions">
                          <button className="user-action-button" onClick={() => editHead(head)} type="button"><Pencil size={14} /> সম্পাদনা</button>
                          <button className="user-action-button user-action-delete" disabled={saving} onClick={() => deleteHead(head)} type="button"><Trash2 size={14} /> মুছুন</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!heads.length ? <tr><td className="other-accounts-empty" colSpan="4">এখনো কোনো হেড সেটআপ করা হয়নি।</td></tr> : null}
                </tbody>
              </table>
            </div>
            {filteredHeadTable.length ? (
              <div className="product-list-pagination other-accounts-pagination">
                <span>
                  {numberFormatter.format((currentHeadPage - 1) * headPageSize + 1)}
                  {"–"}
                  {numberFormatter.format(Math.min(currentHeadPage * headPageSize, filteredHeadTable.length))}
                  {" / "}
                  {numberFormatter.format(filteredHeadTable.length)}টি
                </span>
                <div>
                  <span className="product-list-page-size">
                    প্রতি পাতায়
                    {[10, 25, 50].map((size) => (
                      <button
                        aria-pressed={headPageSize === size}
                        className={headPageSize === size ? "product-list-page-size-active" : ""}
                        key={size}
                        onClick={() => {
                          setHeadPageSize(size);
                          setHeadPage(1);
                        }}
                        type="button"
                      >
                        {numberFormatter.format(size)}
                      </button>
                    ))}
                  </span>
                  <button disabled={currentHeadPage <= 1} onClick={() => setHeadPage(currentHeadPage - 1)} type="button">আগের</button>
                  <strong>{numberFormatter.format(currentHeadPage)} / {numberFormatter.format(headPageCount)}</strong>
                  <button disabled={currentHeadPage >= headPageCount} onClick={() => setHeadPage(currentHeadPage + 1)} type="button">পরের</button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="other-accounts-content">
            <form className="other-accounts-entry-form" onSubmit={createEntry}>
              <label className="product-form-field">
                <span className="product-field-label">দিক</span>
                <select className="product-field-control" onChange={(event) => setEntryForm((current) => ({ ...current, direction: event.target.value, head_id: "" }))} value={entryForm.direction}>
                  <option value="expense">খরচ</option>
                  <option value="income">জমা</option>
                </select>
              </label>
              <div className="product-form-field other-accounts-head-field">
                <div className="other-accounts-head-field-heading">
                  <span className="product-field-label">হেড</span>
                  <button
                    aria-label="নতুন হেড যোগ করুন"
                    className="user-action-button other-accounts-head-add"
                    onClick={() => setShowQuickHeadForm(true)}
                    title="নতুন হেড যোগ করুন"
                    type="button"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                <SearchableSelect
                  ariaLabel="হেড নির্বাচন করুন"
                  highlightMatch
                  onChange={(event) => setEntryForm((current) => ({ ...current, head_id: event.target.value, reference: "" }))}
                  options={[
                    { value: "", label: "হেড নির্বাচন করুন" },
                    ...filteredHeads.map((head) => ({ value: head.id, label: head.head_name })),
                  ]}
                  placeholder="হেড খুঁজুন"
                  portalOptions
                  required
                  value={entryForm.head_id}
                />
              </div>
              <label className="product-form-field">
                <span className="product-field-label">তারিখ</span>
                <input className="product-field-control" max={localDateInputValue()} onChange={(event) => setEntryForm((current) => ({ ...current, entry_date: event.target.value }))} required type="date" value={entryForm.entry_date} />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">পরিমাণ (৳)</span>
                <input className="product-field-control" inputMode="decimal" onChange={(event) => setEntryForm((current) => ({ ...current, amount: normalizeBengaliDigits(event.target.value) }))} required value={formatBengaliDigits(entryForm.amount)} />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">রেফারেন্স</span>
                <SearchableSelect
                  ariaLabel="রেফারেন্স নির্বাচন করুন"
                  disabled={!entryForm.head_id}
                  highlightMatch
                  onChange={(event) => setEntryForm((current) => ({ ...current, reference: event.target.value }))}
                  options={[
                    { value: "", label: entryForm.head_id ? "রেফারেন্স নির্বাচন করুন" : "আগে হেড নির্বাচন করুন" },
                    ...(heads.find((head) => String(head.id) === String(entryForm.head_id))?.references || []).map((reference) => ({ value: reference, label: reference })),
                  ]}
                  placeholder="রেফারেন্স খুঁজুন"
                  portalOptions
                  value={entryForm.reference}
                />
              </label>
              <label className="product-form-field other-accounts-note-field">
                <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
                <input className="product-field-control" maxLength={500} onChange={(event) => setEntryForm((current) => ({ ...current, note: event.target.value }))} value={entryForm.note} />
              </label>
              <button className="product-save-button other-accounts-save" disabled={saving || !filteredHeads.length} type="submit">{saving ? "সংরক্ষণ হচ্ছে..." : "লেনদেন সংরক্ষণ করুন"}</button>
            </form>
            <div className="other-accounts-transaction-list">
              {transactions.map((transaction) => (
                <div key={transaction.id}>
                  <strong>{transaction.head_name}</strong>
                  <span>{transaction.reference || "—"} · {formatBengaliReportDate(transaction.entry_date)}</span>
                  <b className={transaction.direction}>{transaction.direction === "income" ? "+" : "−"} ৳ {formatReportMoney(transaction.amount)}</b>
                </div>
              ))}
              {!transactions.length ? <p>এখনো কোনো লেনদেন সংরক্ষণ করা হয়নি।</p> : null}
            </div>
          </div>
        )}
        {showQuickHeadForm ? (
          <div className="product-modal-backdrop other-accounts-quick-backdrop">
            <section aria-labelledby="quick-other-head-title" aria-modal="true" className="product-modal other-accounts-quick-modal" role="dialog">
              <header className="product-modal-header">
                <span className="product-modal-icon"><Plus size={22} /></span>
                <div><h2 id="quick-other-head-title">নতুন হেড যোগ করুন</h2><p>{entryForm.direction === "income" ? "জমা" : "খরচ"} হেড ও রেফারেন্স সেটআপ করুন।</p></div>
                <button aria-label="নতুন হেড বন্ধ করুন" className="product-modal-close" onClick={() => setShowQuickHeadForm(false)} type="button"><X size={20} /></button>
              </header>
              <form className="other-accounts-quick-form" onSubmit={createQuickHead}>
                <label className="product-form-field">
                  <span className="product-field-label">হেডের নাম</span>
                  <input className="product-field-control" maxLength={120} onChange={(event) => setQuickHeadForm((current) => ({ ...current, head_name: event.target.value }))} placeholder="যেমন: বেতন" required value={quickHeadForm.head_name} />
                </label>
                <label className="product-form-field">
                  <span className="product-field-label">রেফারেন্স <span className="optional-label">প্রতি লাইনে একটি</span></span>
                  <textarea className="product-field-control" maxLength={2000} onChange={(event) => setQuickHeadForm((current) => ({ ...current, referencesText: event.target.value }))} placeholder={"ইমাম হোসেন\nমিটার ১"} required={false} rows={5} value={quickHeadForm.referencesText} />
                </label>
                <footer className="product-form-actions">
                  <button className="product-cancel-button" onClick={() => setShowQuickHeadForm(false)} type="button">বাতিল</button>
                  <button className="product-save-button" disabled={saving} type="submit">{saving ? "সংরক্ষণ হচ্ছে..." : "হেড সংরক্ষণ করুন"}</button>
                </footer>
              </form>
            </section>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function normalizeCashbookReport(data) {
  if (
    typeof data?.opening_cash_balance === "number"
    && Number.isFinite(data.opening_cash_balance)
    && Array.isArray(data?.income_heads)
    && Array.isArray(data?.expense_heads)
    && data.summary
    && typeof data.summary.income === "number"
    && Number.isFinite(data.summary.income)
    && typeof data.summary.expense === "number"
    && Number.isFinite(data.summary.expense)
    && typeof data.summary.closing_cash === "number"
    && Number.isFinite(data.summary.closing_cash)
    && [...data.income_heads, ...data.expense_heads].every((head) => (
      typeof head?.head === "string"
      && typeof head.amount === "number"
      && Number.isFinite(head.amount)
    ))
  ) {
    return data;
  }

  throw new Error("ক্যাশবুক রিপোর্টের তথ্যের ফরম্যাট সঠিক নয়। সার্ভারের cashbook.php আপডেট করে আবার চেষ্টা করুন।");
}

function CashbookClosingBalanceModal({ token, shopId, initialDate, initialAmount, onClose, onSaved, showToast }) {
  const [balanceDate, setBalanceDate] = useState(initialDate);
  const [closingCash, setClosingCash] = useState(initialAmount === null ? "" : String(initialAmount));
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/reports/cashbook-closing-balance.php", { token, shopId })
      .then((response) => {
        if (!Array.isArray(response.data?.balances)) {
          throw new Error("সংরক্ষিত নগদের ইতিহাস সঠিকভাবে পাওয়া যায়নি।");
        }
        if (active) setHistory(response.data.balances);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [token, shopId]);

  async function saveClosingCash(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await apiRequest("/reports/cashbook-closing-balance.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          balance_date: balanceDate,
          closing_cash: closingCash,
        }),
      });
      const savedBalance = response.data?.balance;
      if (!savedBalance || typeof savedBalance.balance_date !== "string" || typeof savedBalance.closing_cash !== "number") {
        throw new Error("সংরক্ষিত নগদের তথ্য সঠিকভাবে পাওয়া যায়নি।");
      }
      setHistory((current) => [
        savedBalance,
        ...current.filter((balance) => balance.balance_date !== savedBalance.balance_date),
      ].sort((left, right) => right.balance_date.localeCompare(left.balance_date)).slice(0, 10));
      showToast("success", "দিনশেষের নগদ সংরক্ষণ হয়েছে।");
      onSaved();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="cashbook-closing-modal-title" aria-modal="true" className="product-modal cashbook-closing-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="cashbook-closing-modal-title">দিনশেষের নগদ নির্ধারণ</h2><p>এই দিনের সমাপনী নগদ পরের দিনের প্রারম্ভিক নগদ হবে।</p></div>
          <button aria-label="বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="cashbook-closing-form" onSubmit={saveClosingCash}>
          <label>
            <span>তারিখ</span>
            <input
              autoComplete="off"
              className="product-field-control"
              max={localDateInputValue()}
              onChange={(event) => {
                setBalanceDate(event.target.value);
                if (event.target.value !== initialDate) setClosingCash("");
              }}
              required
              type="date"
              value={balanceDate}
            />
          </label>
          <label>
            <span>সেই দিনের সমাপনী নগদ (৳)</span>
            <input
              autoComplete="off"
              className="product-field-control"
              inputMode="decimal"
              maxLength={13}
              onChange={(event) => setClosingCash(normalizeBengaliDigits(event.target.value))}
              pattern={BENGALI_AMOUNT_PATTERN}
              placeholder="যেমন: ১৫০০০"
              required
              type="text"
              value={formatBengaliDigits(closingCash)}
            />
          </label>
          <p className="cashbook-closing-form-note">একই তারিখে আবার সংরক্ষণ করলে আগের সমাপনী নগদ হালনাগাদ হবে।</p>
          <footer className="cashbook-closing-form-actions">
            <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
            <button className="product-save-button" disabled={saving || loadingHistory || !balanceDate || closingCash.trim() === ""} type="submit">
              {saving ? <span className="button-spinner" /> : <Save size={17} />}
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
            </button>
          </footer>
        </form>
        <section aria-label="সাম্প্রতিক সংরক্ষিত দিনশেষের নগদ" className="cashbook-closing-history">
          <h3>সাম্প্রতিক সংরক্ষিত নগদ</h3>
          {loadingHistory ? (
            <p className="cashbook-closing-history-empty">ইতিহাস লোড হচ্ছে...</p>
          ) : history.length ? (
            <ul>
              {history.map((balance) => (
                <li key={balance.balance_date}>
                  <span>{formatBengaliReportDate(balance.balance_date)}</span>
                  <strong>৳ {reportMoneyFormatter.format(balance.closing_cash)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cashbook-closing-history-empty">এখনো কোনো দিনের নগদ সংরক্ষণ করা হয়নি।</p>
          )}
        </section>
      </section>
    </div>
  );
}

function CashbookReportPanel({ token, shopId, shop, printedBy, onClose, onOpenSupplierPayment, showToast, canSetClosingBalance }) {
  const [filters, setFilters] = useState(() => ({ date: localDateInputValue() }));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showClosingBalanceModal, setShowClosingBalanceModal] = useState(false);

  async function loadReport(nextFilters = filters) {
    setLoading(true);
    setReport(null);
    try {
      const query = new URLSearchParams(nextFilters);
      const response = await apiRequest(`/reports/cashbook.php?${query.toString()}`, { token, shopId });
      setReport(normalizeCashbookReport(response.data));
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const hasReportData = Boolean(report);

  return (
    <>
    <div className="product-modal-backdrop">
      <section aria-labelledby="cashbook-report-title" aria-modal="true" className="product-modal stock-report-modal cashbook-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="cashbook-report-title">ক্যাশবুক রিপোর্ট</h2><p>নগদ জমা ও খরচ এবং ব্যাংকে জমা/উত্তোলনের ক্যাশ-পক্ষের হিসাব দেখুন।</p></div>
          <button aria-label="ক্যাশবুক রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className={`sales-report-filters cashbook-report-filters${canSetClosingBalance ? " cashbook-report-filters-owner" : ""} no-print`} onSubmit={(event) => {
          event.preventDefault();
          loadReport(filters);
        }}>
          <label><span>তারিখ</span><input className="product-field-control" max={localDateInputValue()} onChange={(event) => setFilters({ date: event.target.value })} required type="date" value={filters.date} /></label>
          <button className="product-save-button search-action-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <Search size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!hasReportData} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
          {canSetClosingBalance ? <button className="user-action-button cashbook-add-closing-button" onClick={() => setShowClosingBalanceModal(true)} type="button"><Plus size={16} /> দিনশেষের নগদ যোগ করুন</button> : null}
        </form>
        <div className="stock-report-print-heading cashbook-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>ক্যাশবুক রিপোর্ট · {formatBengaliReportDate(report?.date || filters.date)}</span>
        </div>
        <p className="user-management-note cashbook-note">নগদ লেনদেন খাত অনুযায়ী একত্র করা হয়েছে। প্রারম্ভিক নগদ ব্যালেন্স আগের তারিখ পর্যন্ত নগদ জমা-খরচের হিসাব থেকে এসেছে।</p>
        {report ? (
          <div className="cashbook-two-column">
            <section aria-labelledby="cashbook-income-title" className="cashbook-side cashbook-income-side">
              <h3 id="cashbook-income-title">জমা</h3>
              <table className="cashbook-head-table">
                <thead><tr><th className="cashbook-sl-column">ক্রমিক</th><th>খাতের নাম</th><th>মোট টাকা (৳)</th></tr></thead>
                <tbody>
                  <tr className="cashbook-opening-row"><td className="cashbook-sl-column">{formatBengaliDigits(1)}</td><td>প্রারম্ভিক নগদ ব্যালেন্স</td><td>{reportMoneyFormatter.format(report.opening_cash_balance)}</td></tr>
                  {report.income_heads.length ? report.income_heads.map((head, index) => (
                    <tr key={head.head}>
                      <td className="cashbook-sl-column">{formatBengaliDigits(index + 2)}</td>
                      <td>
                        <strong>{head.head}</strong>
                        {head.references?.length ? <small className="cashbook-head-references">{head.references.join(" · ")}</small> : null}
                      </td>
                      <td>{reportMoneyFormatter.format(head.amount)}</td>
                    </tr>
                  )) : <tr><td className="cashbook-empty-head" colSpan="3">এই সময়ে কোনো জমা নেই</td></tr>}
                  <tr className="cashbook-total-row"><td className="cashbook-sl-column" /><th>মোট জমা</th><td>{reportMoneyFormatter.format(report.summary.income)}</td></tr>
                </tbody>
              </table>
            </section>
            <section aria-labelledby="cashbook-expense-title" className="cashbook-side cashbook-expense-side">
              <h3 id="cashbook-expense-title">খরচ</h3>
              <table className="cashbook-head-table">
                <thead><tr><th className="cashbook-sl-column">ক্রমিক</th><th>খাতের নাম</th><th>মোট টাকা (৳)</th></tr></thead>
                <tbody>
                  {report.expense_heads.length ? report.expense_heads.map((head, index) => (
                    <tr key={head.head}>
                      <td className="cashbook-sl-column">{formatBengaliDigits(index + 1)}</td>
                      <td>
                        {head.head === "সাপ্লায়ার পেমেন্ট" ? (
                          <button className="cashbook-head-link" onClick={onOpenSupplierPayment} type="button">{head.head}</button>
                        ) : <strong>{head.head}</strong>}
                        {head.references?.length ? <small className="cashbook-head-references">{head.references.join(" · ")}</small> : null}
                      </td>
                      <td>{reportMoneyFormatter.format(head.amount)}</td>
                    </tr>
                  )) : <tr><td className="cashbook-empty-head" colSpan="3">এই সময়ে কোনো খরচ নেই</td></tr>}
                </tbody>
              </table>
            </section>
            <div className="cashbook-closing-cash"><span>আজকের নগদ</span><strong>{reportMoneyFormatter.format(report.summary.closing_cash)}</strong></div>
          </div>
        ) : loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> ক্যাশবুক রিপোর্ট তৈরি হচ্ছে...</div>
        ) : null}
        <ReportPrintFooter printedBy={printedBy} show={hasReportData} />
      </section>
    </div>
    {showClosingBalanceModal ? (
      <CashbookClosingBalanceModal
        initialAmount={report?.manual_closing_cash ?? null}
        initialDate={report?.date || filters.date}
        onClose={() => setShowClosingBalanceModal(false)}
        onSaved={() => {
          loadReport(filters);
        }}
        showToast={showToast}
        shopId={shopId}
        token={token}
      />
    ) : null}
    </>
  );
}

function PurchaseForm({
  token,
  shopId,
  onClose,
  onSaved,
  onDataChanged = () => {},
  showToast,
  canCreateSupplier = false,
  initialPurchase = null,
}) {
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showQuickSupplierForm, setShowQuickSupplierForm] = useState(false);
  const [values, setValues] = useState(() => ({
    supplier_id: initialPurchase ? String(initialPurchase.supplier_id) : "",
    bill_number: initialPurchase?.bill_number || "",
    purchase_date: initialPurchase?.purchase_date || new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10),
    destination_type: initialPurchase?.destination_type || "shop",
    warehouse_id: initialPurchase?.warehouse_id ? String(initialPurchase.warehouse_id) : "",
    notes: initialPurchase?.notes || "",
  }));
  const [items, setItems] = useState(() => initialPurchase?.items?.length
    ? initialPurchase.items.map((item, index) => ({
      rowId: index + 1,
      product_id: String(item.product_id),
      product_search: "",
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
    }))
    : [{ rowId: 1, product_id: "", product_search: "", quantity: "1", unit_price: "" }]);
  const [nextRowId, setNextRowId] = useState((initialPurchase?.items?.length || 1) + 1);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/suppliers/list.php", { token, shopId }),
      apiRequest("/products/list.php", { token, shopId }),
      apiRequest("/warehouses/list.php", { token }),
    ])
      .then(([supplierResponse, productResponse, warehouseResponse]) => {
        if (!active) return;
        setSuppliers(supplierResponse.data.suppliers);
        setProducts(productResponse.data.products);
        setWarehouses(warehouseResponse.data.warehouses);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  function handleQuickSupplierCreated(supplier) {
    setSuppliers((current) => [...current.filter((entry) => entry.id !== supplier.id), supplier]);
    updateField({ target: { name: "supplier_id", value: String(supplier.id) } });
    setShowQuickSupplierForm(false);
  }

  function updateItem(rowId, fieldName, value) {
    setItems((current) => current.map((item) => {
      if (item.rowId !== rowId) return item;
      if (fieldName === "product_id") {
        const product = products.find((entry) => String(entry.id) === String(value));
        return {
          ...item,
          product_id: product ? String(product.id) : "",
          product_search: product
            ? `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ` · #${product.id}`}`
            : "",
          unit_price: product?.purchase_price || "",
        };
      }
      return {
        ...item,
        [fieldName]: ["quantity", "unit_price"].includes(fieldName)
          ? normalizeBengaliDigits(value)
          : value,
      };
    }));
  }

  function addItem() {
    if (items.length >= 100) {
      showToast("error", "একটি চালানে সর্বোচ্চ ১০০টি পণ্য যোগ করা যাবে।");
      return;
    }
    setItems((current) => [
      ...current,
      { rowId: nextRowId, product_id: "", product_search: "", quantity: "1", unit_price: "" },
    ]);
    setNextRowId((current) => current + 1);
  }

  function removeItem(rowId) {
    setItems((current) => current.length > 1
      ? current.filter((item) => item.rowId !== rowId)
      : current.map((item) => (
        item.rowId === rowId
          ? { ...item, product_id: "", product_search: "", quantity: "1", unit_price: "" }
          : item
      )));
  }

  const totalAmount = items.reduce((sum, item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);
    return sum + (Number.isFinite(quantity) && Number.isFinite(unitPrice)
      ? roundLineTotal(quantity, unitPrice)
      : 0);
  }, 0);
  const formattedTotal = formatReportMoney(totalAmount);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.supplier_id) {
      showToast("error", "সাপ্লায়ার নির্বাচন করুন।");
      return;
    }
    if (values.destination_type === "warehouse" && !values.warehouse_id) {
      showToast("error", "গুদাম নির্বাচন করুন।");
      return;
    }
    if (items.some((item) => !item.product_id || !item.quantity || item.unit_price === "")) {
      showToast("error", "প্রতিটি পণ্যের সারিতে পণ্য, পরিমাণ ও ক্রয়মূল্য পূরণ করুন।");
      return;
    }
    if (items.some((item) => Number(item.quantity) <= 0 || Number(item.unit_price) < 0)) {
      showToast("error", "পণ্যের পরিমাণ শূন্যের বেশি এবং ক্রয়মূল্য শূন্য বা তার বেশি লিখুন।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest(initialPurchase ? "/purchases/update.php" : "/purchases/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...(initialPurchase ? { purchase_id: initialPurchase.id } : {}),
          ...values,
          items: items.map(({ product_id, quantity, unit_price }) => ({
            product_id,
            quantity,
            unit_price,
          })),
        }),
      });
      showToast("success", response.message);
      onSaved();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <div className="product-modal-backdrop purchase-form-backdrop">
      <section
        aria-labelledby="purchase-form-title"
        aria-modal="true"
        className="product-modal purchase-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><Receipt size={22} /></span>
          <div>
            <h2 id="purchase-form-title">{initialPurchase ? "ক্রয় / চালান সম্পাদনা" : "নতুন ক্রয় / চালান"}</h2>
            <p>সাপ্লায়ার ও পণ্যের গন্তব্য বেছে চালানের পণ্য কার্টে যোগ করুন।</p>
          </div>
          <button
            aria-label="ক্রয় ফর্ম বন্ধ করুন"
            className="product-modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> ক্রয়ের তথ্য লোড হচ্ছে...</div>
        ) : products.length === 0 ? (
          <div className="user-list-empty purchase-empty-state">
            এই দোকানে পণ্য নেই। আগে পণ্য সেটআপ থেকে পণ্য যোগ করুন।
          </div>
        ) : (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="product-form-grid">
              <div className="product-form-field">
                <div className="sales-customer-field-heading">
                  <label className="product-field-label" htmlFor="purchase-supplier">সাপ্লায়ার</label>
                  {canCreateSupplier ? (
                    <button
                      aria-label="নতুন সাপ্লায়ার যোগ করুন"
                      className="user-action-button customer-quick-add"
                      onClick={() => setShowQuickSupplierForm(true)}
                      title="নতুন সাপ্লায়ার যোগ করুন"
                      type="button"
                    >
                      <Plus size={16} />
                    </button>
                  ) : null}
                </div>
                <SearchableSelect
                  className="product-field-control product-select-control"
                  id="purchase-supplier"
                  name="supplier_id"
                  onChange={updateField}
                  options={[
                    { value: "", label: "সাপ্লায়ার নির্বাচন করুন" },
                    ...suppliers.map((supplier) => ({
                      value: supplier.id,
                      label: `${supplier.supplier_name}${supplier.mobile_number ? ` · ${supplier.mobile_number}` : ""}`,
                    })),
                  ]}
                  placeholder="নাম বা মোবাইল দিয়ে খুঁজুন"
                  required
                  value={values.supplier_id}
                />
                {suppliers.length === 0 ? <small>চালান চালিয়ে যেতে নতুন সাপ্লায়ার যোগ করুন।</small> : null}
              </div>
              <label className="product-form-field" htmlFor="purchase-bill-number">
                <span className="product-field-label">সাপ্লায়ারের চালান নম্বর <span className="optional-label">ঐচ্ছিক</span></span>
                <input
                  className="product-field-control"
                  id="purchase-bill-number"
                  maxLength={80}
                  name="bill_number"
                  onChange={updateField}
                  value={values.bill_number}
                />
              </label>
              <label className="product-form-field" htmlFor="purchase-date">
                <span className="product-field-label">ক্রয়ের তারিখ</span>
                <input
                  className="product-field-control"
                  id="purchase-date"
                  name="purchase_date"
                  onChange={updateField}
                  required
                  type="date"
                  value={values.purchase_date}
                />
              </label>
              <label className="product-form-field" htmlFor="purchase-destination">
                <span className="product-field-label">পণ্য কোথায় জমা হবে?</span>
                <SearchableSelect
                  className="product-field-control product-select-control"
                  id="purchase-destination"
                  name="destination_type"
                  onChange={(event) => {
                    updateField(event);
                    if (event.target.value === "shop") {
                      setValues((current) => ({ ...current, warehouse_id: "" }));
                    }
                  }}
                  options={[
                    { value: "shop", label: "নির্বাচিত দোকানের স্টক" },
                    { value: "warehouse", label: "গুদামের স্টক" },
                  ]}
                  placeholder="গন্তব্য লিখে খুঁজুন"
                  value={values.destination_type}
                />
              </label>
              {values.destination_type === "warehouse" ? (
                <label className="product-form-field" htmlFor="purchase-warehouse">
                  <span className="product-field-label">গুদাম নির্বাচন করুন</span>
                  <SearchableSelect
                    className="product-field-control product-select-control"
                    id="purchase-warehouse"
                    name="warehouse_id"
                    onChange={updateField}
                    options={[
                      { value: "", label: "গুদাম নির্বাচন করুন" },
                      ...warehouses.map((warehouse) => ({
                        value: warehouse.id,
                        label: warehouse.warehouse_name,
                      })),
                    ]}
                    placeholder="গুদামের নাম লিখে খুঁজুন"
                    required
                    value={values.warehouse_id}
                  />
                </label>
              ) : null}
            </div>
            {values.destination_type === "warehouse" && warehouses.length === 0 ? (
              <p className="user-management-note">
                এখনো কোনো গুদাম নেই। আগে সেটআপ → গুদাম সেটআপ থেকে গুদাম যোগ করুন।
              </p>
            ) : null}

            <div className="purchase-cart-heading">
              <div>
                <h3>চালানের পণ্য</h3>
                <span>পণ্য নির্বাচন করুন, পরিমাণ ও ক্রয়মূল্য লিখুন</span>
              </div>
              <button className="purchase-add-row" onClick={addItem} type="button">
                <Plus size={17} /> পণ্য যোগ করুন
              </button>
            </div>
            <div className="purchase-cart">
              <table className="purchase-cart-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">পণ্য</th>
                    <th scope="col">পরিমাণ</th>
                    <th scope="col">একক ক্রয়মূল্য (৳)</th>
                    <th scope="col">মোট (৳)</th>
                    <th scope="col"><span className="sr-only">অ্যাকশন</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const lineTotal = roundLineTotal(item.quantity || 0, item.unit_price || 0);
                    const selectedProduct = products.find((entry) => entry.id === Number(item.product_id));
                    const selectedUnit = ELECTRICAL_UNITS.find((unit) => unit.value === selectedProduct?.unit);
                    return (
                      <tr key={item.rowId}>
                        <td className="purchase-cart-index">{index + 1}</td>
                        <td>
                          <div className="purchase-cart-product">
                            <SearchableSelect
                              className="product-field-control product-select-control"
                              id={`purchase-product-${item.rowId}`}
                              name={`purchase_product_${item.rowId}`}
                              highlightMatch
                              onChange={(event) => updateItem(item.rowId, "product_id", event.target.value)}
                              portalOptions
                              placeholder="নাম বা কোড লিখে খুঁজুন"
                              ariaLabel={`${index + 1} নম্বর সারির পণ্য নির্বাচন`}
                              options={products.map((entry) => ({
                                value: entry.id,
                                label: `${entry.product_name}${entry.product_code ? ` · ${entry.product_code}` : ` · #${entry.id}`}`,
                              }))}
                              required
                              value={item.product_id}
                            />
                          </div>
                        </td>
                        <td>
                          <label className="purchase-cart-number" htmlFor={`purchase-qty-${item.rowId}`}>
                            <span className="purchase-input-group">
                              <input
                                autoComplete="off"
                                className="product-field-control"
                                id={`purchase-qty-${item.rowId}`}
                                inputMode="decimal"
                                maxLength={13}
                                onChange={(event) => updateItem(item.rowId, "quantity", event.target.value)}
                                pattern={BENGALI_QUANTITY_PATTERN}
                                required
                                type="text"
                                value={formatBengaliDigits(item.quantity)}
                              />
                              <span className="purchase-input-group-text">
                                {selectedUnit?.label || selectedProduct?.unit || "ইউনিট"}
                              </span>
                            </span>
                          </label>
                        </td>
                        <td>
                          <label className="purchase-cart-number" htmlFor={`purchase-price-${item.rowId}`}>
                            <input
                              autoComplete="off"
                              className="product-field-control"
                              id={`purchase-price-${item.rowId}`}
                              inputMode="decimal"
                              maxLength={13}
                              onChange={(event) => updateItem(item.rowId, "unit_price", event.target.value)}
                              pattern={BENGALI_AMOUNT_PATTERN}
                              required
                              type="text"
                              value={formatBengaliDigits(item.unit_price)}
                            />
                          </label>
                        </td>
                        <td>
                          <input
                            aria-label={`${index + 1} নম্বর সারির মোট মূল্য`}
                            className="product-field-control purchase-line-total-input"
                            readOnly
                            type="text"
                            value={formatBengaliDigits(formatReportMoney(lineTotal))}
                          />
                        </td>
                        <td>
                          <button
                            aria-label={`${index + 1} নম্বর পণ্য সারি সরান`}
                            className="purchase-remove-row"
                            onClick={() => removeItem(item.rowId)}
                            type="button"
                          >
                            <Trash2 size={17} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <label className="product-form-field purchase-notes-field" htmlFor="purchase-notes">
              <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
              <textarea
                className="product-field-control customer-address-control"
                id="purchase-notes"
                maxLength={500}
                name="notes"
                onChange={updateField}
                rows={2}
                value={values.notes}
              />
            </label>
            <footer className="product-form-actions purchase-form-actions">
              <strong>চালানের মোট: ৳ {formatBengaliDigits(formattedTotal)}</strong>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">
                  বাতিল
                </button>
                <button className="product-save-button" disabled={saving} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : initialPurchase ? "পরিবর্তন সংরক্ষণ" : "ক্রয় বিল সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        )}
      </section>
    </div>
    {showQuickSupplierForm && typeof document !== "undefined" ? createPortal(
      <SupplierSetupForm
        canDelete={false}
        canEdit={false}
        initialShowEditor
        onClose={() => setShowQuickSupplierForm(false)}
        onDataChanged={onDataChanged}
        onSupplierCreated={handleQuickSupplierCreated}
        showToast={showToast}
        shopId={shopId}
        token={token}
      />,
      document.body,
    ) : null}
    </>
  );
}

function SalesReceiptHeader({ receipt, shop }) {
  const isCustomerReturn = receipt.document_type === "customer_return";
  const [year, month, day] = String(receipt.sale_date || "").split("-");
  const formattedDate = year && month && day ? `${day}-${month}-${year}` : receipt.sale_date;
  const [hours, minutes] = String(receipt.sale_time || "").split(":").map(Number);
  const formattedTime = Number.isInteger(hours) && Number.isInteger(minutes)
    ? `${String(hours % 12 || 12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`
    : receipt.sale_time;
  return (
    <div className="sales-receipt-heading">
      {!isCustomerReturn ? (
        <div className="sales-receipt-bismillah">বিসমিল্লাহির রাহমানির রাহিম</div>
      ) : null}
      <ShopPrintHeader shop={shop} />
      <span className="sales-receipt-title">{isCustomerReturn ? "কাস্টমার রিটার্ন রসিদ" : "বিক্রয় রসিদ"}</span>
      <div className="sales-receipt-meta">
        <span className="sales-receipt-customer-info">
          <strong>কাস্টমার:</strong>
          <b>
            <span className="sales-receipt-customer-name">{receipt.customer_name || "—"}</span>
            {[
              receipt.customer_id ? receipt.customer_mobile_number : "",
              receipt.customer_id ? receipt.customer_address : "",
            ].filter(Boolean).length ? `, ${[
              receipt.customer_id ? receipt.customer_mobile_number : "",
              receipt.customer_id ? receipt.customer_address : "",
            ].filter(Boolean).join(", ")}` : ""}
          </b>
        </span>
        <span><strong>বিল নম্বর</strong><b>{receipt.invoice_number}</b></span>
        <span><strong>তারিখ ও সময়</strong><b>{formattedDate}{formattedTime ? ` · ${formattedTime}` : ""}</b></span>
        {!isCustomerReturn && receipt.sale_source === "warehouse" ? <span><strong>বিক্রয়ের স্থান</strong><b>{receipt.warehouse_name}</b></span> : null}
        <span><strong>অপারেটর</strong><b>{receipt.operator_name || "—"}</b></span>
      </div>
    </div>
  );
}

function SalesReceiptFooter() {
  return (
    <footer className="sales-receipt-footer">
      <blockquote>“আপনার আস্থাই আমাদের এগিয়ে চলার প্রেরণা”</blockquote>
      <div className="sales-receipt-signatures">
        <div><span /><strong>কর্তৃপক্ষের স্বাক্ষর</strong></div>
        <div><span /><strong>ক্রেতার স্বাক্ষর</strong></div>
      </div>
      <div className="sales-receipt-thanks">
        <strong>ধন্যবাদ — আবার আসবেন</strong>
      </div>
    </footer>
  );
}

function QuotationMemo({ quotation, shop, onClose }) {
  const formatDate = (date) => {
    const [year, month, day] = String(date || "").split("-");
    return year && month && day ? `${day}-${month}-${year}` : date;
  };

  useEffect(() => {
    document.body.classList.add("printing-sales-memo");
    return () => document.body.classList.remove("printing-sales-memo");
  }, []);

  return createPortal((
    <div className="product-modal-backdrop sales-print-backdrop">
      <section aria-label={`কোটেশন ${quotation.quotation_number}`} aria-modal="true" className="product-modal sales-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><FileText size={22} /></span>
          <div><h2>কোটেশন</h2><p>{quotation.quotation_number}</p></div>
          <button aria-label="কোটেশন বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="sales-receipt quotation-print">
          <div className="sales-receipt-heading">
            <div className="sales-receipt-bismillah">বিসমিল্লাহির রাহমানির রাহিম</div>
            <ShopPrintHeader shop={shop} />
            <span className="sales-receipt-title">মূল্য প্রস্তাব / কোটেশন</span>
            <div className="sales-receipt-meta">
              <span><strong>কোটেশন নম্বর</strong><b>{quotation.quotation_number}</b></span>
              <span><strong>ইস্যুর তারিখ</strong><b>{formatDate(quotation.issue_date)}</b></span>
              <span><strong>মেয়াদ</strong><b>{formatDate(quotation.valid_until)}</b></span>
              <span className="sales-receipt-customer-info">
                <strong>প্রাপক:</strong>
                <b>{[quotation.customer_name, quotation.mobile_number, quotation.address].filter(Boolean).join(", ")}</b>
              </span>
            </div>
          </div>
          <p className="quotation-greeting">
            <strong>সম্মানিত মহোদয়/মহোদয়া,</strong>
            আপনার প্রতিষ্ঠানের চাহিদা অনুযায়ী নিম্নোক্ত পণ্যসমূহের মূল্য প্রস্তাব সদয় বিবেচনার জন্য পেশ করা হলো।
          </p>
          <div className="sales-receipt-lines">
            <table className="sales-receipt-table sales-receipt-purchase-table">
              <thead><tr><th>পণ্যের নাম</th><th>পরিমাণ</th><th>একক</th><th>দর</th><th>মোট মূল্য</th></tr></thead>
              <tbody>{quotation.items.map((item, index) => (
                <tr key={`quotation-${item.id || index}`}>
                  <td>{item.product_name}{item.product_code ? <small>{item.product_code}</small> : null}</td>
                  <td>{formatBengaliDigits(numberFormatter.format(item.quantity))}</td>
                  <td>{item.unit || "—"}</td>
                  <td>৳ {formatBengaliDigits(formatUnitPriceMoney(item.unit_price))}</td>
                  <td>৳ {formatBengaliDigits(formatMoney(item.line_total))}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <dl className="sales-receipt-summary">
            <div><dt>পণ্যের মূল্য</dt><dd>৳ {formatBengaliDigits(formatMoney(quotation.subtotal))}</dd></div>
            <div><dt>ভ্যাট (+)</dt><dd>৳ {formatBengaliDigits(formatMoney(quotation.vat_amount))}</dd></div>
            <div><dt>ছাড় (−)</dt><dd>৳ {formatBengaliDigits(formatMoney(quotation.discount_amount))}</dd></div>
            <div className="sales-receipt-net"><dt>সর্বমোট প্রস্তাবিত মূল্য</dt><dd>৳ {formatBengaliDigits(formatMoney(quotation.total_amount))}</dd></div>
          </dl>
          {quotation.terms ? <div className="quotation-terms"><strong>শর্তাবলি</strong><p>{quotation.terms}</p></div> : null}
          <div className="sales-receipt-footer">
            <blockquote>আমাদের প্রস্তাবটি বিবেচনা করার জন্য ধন্যবাদ।</blockquote>
            <div className="sales-receipt-signatures">
              <div><span /><strong>কর্তৃপক্ষের স্বাক্ষর</strong></div>
              <div><span /><strong>ক্রেতার স্বাক্ষর / সিল</strong></div>
            </div>
            <div className="sales-receipt-thanks">
              <strong>কোটেশনের মেয়াদ</strong>
              <span>{formatDate(quotation.valid_until)} পর্যন্ত প্রযোজ্য।</span>
            </div>
          </div>
          <div className="sales-receipt-actions no-print">
            <button className="user-action-button sales-receipt-print-button" onClick={() => window.print()} type="button"><Printer size={17} /> প্রিন্ট কোটেশন</button>
            <button className="product-save-button" onClick={onClose} type="button"><X size={16} /> বন্ধ</button>
          </div>
        </div>
      </section>
    </div>
  ), document.body);
}

function QuotationPanel({
  token,
  shopId,
  shop,
  onClose,
  onChanged,
  showToast,
  isAdmin = false,
  canCreateCustomer = false,
}) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const defaultValidity = new Date(`${today}T00:00:00`);
  defaultValidity.setDate(defaultValidity.getDate() + 30);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [quotationPage, setQuotationPage] = useState(1);
  const [quotationPageSize, setQuotationPageSize] = useState(10);
  const [view, setView] = useState("create");
  const [preview, setPreview] = useState(null);
  const [conversionQuote, setConversionQuote] = useState(null);
  const [showQuickCustomerForm, setShowQuickCustomerForm] = useState(false);
  const [editingQuotationId, setEditingQuotationId] = useState(null);
  const [loadingQuoteId, setLoadingQuoteId] = useState(null);
  const [values, setValues] = useState({
    customer_id: "",
    customer_name: "",
    mobile_number: "",
    address: "",
    issue_date: today,
    valid_until: defaultValidity.toISOString().slice(0, 10),
    vat_amount: "0",
    discount_amount: "0",
    terms: "",
  });
  const [items, setItems] = useState([
    { rowId: 1, product_id: "", quantity: "1", unit_price: "", line_total_input: null },
  ]);
  const [nextRowId, setNextRowId] = useState(2);

  async function loadQuotations(searchText = search) {
    const query = new URLSearchParams();
    if (searchText.trim()) query.set("search", searchText.trim());
    try {
      const response = await apiRequest(`/quotations/list.php?${query.toString()}`, { token, shopId });
      setQuotations(response.data.quotations);
      setQuotationPage(1);
    } catch (error) {
      showToast("error", error.message);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/customers/list.php", { token, shopId }),
      apiRequest("/products/list.php", { token, shopId }),
      apiRequest("/quotations/list.php", { token, shopId }),
    ])
      .then(([customerResponse, productResponse, quotationResponse]) => {
        if (!active) return;
        setCustomers(customerResponse.data.customers);
        setProducts(productResponse.data.products);
        setQuotations(quotationResponse.data.quotations);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  const quotationPageCount = Math.max(1, Math.ceil(quotations.length / quotationPageSize));
  const currentQuotationPage = Math.min(quotationPage, quotationPageCount);
  const visibleQuotations = quotations.slice(
    (currentQuotationPage - 1) * quotationPageSize,
    currentQuotationPage * quotationPageSize,
  );

  function updateField(event) {
    const { name, value } = event.target;
    if (name === "customer_id") {
      const customer = customers.find((entry) => String(entry.id) === value);
      setValues((current) => ({
        ...current,
        customer_id: value,
        customer_name: customer?.customer_name || (value ? current.customer_name : ""),
        mobile_number: customer?.mobile_number || (value ? current.mobile_number : ""),
        address: customer?.address || (value ? current.address : ""),
      }));
      return;
    }
    if (name === "customer_name" && values.customer_id) {
      setValues((current) => ({ ...current, customer_id: "", customer_name: value }));
      return;
    }
    const fieldValue = ["vat_amount", "discount_amount"].includes(name)
      ? normalizeBengaliDigits(value)
      : value;
    setValues((current) => ({ ...current, [name]: fieldValue }));
  }

  function handleQuickCustomerCreated(customer) {
    setCustomers((current) => [...current.filter((entry) => entry.id !== customer.id), customer]);
    setValues((current) => ({
      ...current,
      customer_id: String(customer.id),
      customer_name: customer.customer_name,
      mobile_number: customer.mobile_number || "",
      address: customer.address || "",
    }));
    setShowQuickCustomerForm(false);
  }

  function updateQuotationItem(rowId, field, value) {
    setItems((current) => current.map((item) => {
      if (item.rowId !== rowId) return item;
      if (field === "product_id") {
        const product = products.find((entry) => String(entry.id) === String(value));
        return {
          ...item,
          product_id: product ? String(product.id) : "",
          unit_price: product?.sale_price || "",
          line_total_input: null,
        };
      }
      if (field === "line_total") {
        const total = normalizeBengaliDigits(value);
        const quantity = Number(item.quantity);
        const amount = Number(total);
        const unitPrice = total === ""
          ? ""
          : Number.isFinite(quantity) && quantity > 0 && Number.isFinite(amount)
            ? (Math.round((amount / quantity) * 100) / 100).toFixed(2)
            : "";
        return { ...item, line_total_input: total, unit_price: unitPrice };
      }
      const fieldValue = ["quantity", "unit_price"].includes(field)
        ? normalizeBengaliDigits(value)
        : value;
      return { ...item, [field]: fieldValue, line_total_input: null };
    }));
  }

  function finishQuotationLineTotalEdit(rowId) {
    setItems((current) => current.map((item) => (
      item.rowId === rowId ? { ...item, line_total_input: null } : item
    )));
  }

  function addQuotationItem() {
    if (items.length >= 100) {
      showToast("error", "একটি কোটেশনে সর্বোচ্চ ১০০টি পণ্য যোগ করা যাবে।");
      return;
    }
    setItems((current) => [...current, {
      rowId: nextRowId,
      product_id: "",
      quantity: "1",
      unit_price: "",
      line_total_input: null,
    }]);
    setNextRowId((current) => current + 1);
  }

  function resetForm() {
    setValues({
      customer_id: "",
      customer_name: "",
      mobile_number: "",
      address: "",
      issue_date: today,
      valid_until: defaultValidity.toISOString().slice(0, 10),
      vat_amount: "0",
      discount_amount: "0",
      terms: "",
    });
    setItems([{ rowId: nextRowId, product_id: "", quantity: "1", unit_price: "", line_total_input: null }]);
    setNextRowId((current) => current + 1);
    setEditingQuotationId(null);
  }

  const subtotal = items.reduce((total, item) => (
    total + roundLineTotal(Number(item.quantity) || 0, Number(item.unit_price) || 0)
  ), 0);
  const totalAmount = subtotal + (Number(values.vat_amount) || 0) - (Number(values.discount_amount) || 0);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.customer_name.trim()) {
      showToast("error", "কাস্টমার বা কোম্পানির নাম লিখুন।");
      return;
    }
    if (!items.length || items.some((item) => !item.product_id || !item.quantity || item.unit_price === "")) {
      showToast("error", "প্রতিটি পণ্যের সারিতে পণ্য, পরিমাণ ও দর পূরণ করুন।");
      return;
    }
    if (values.valid_until < values.issue_date) {
      showToast("error", "কোটেশনের মেয়াদ ইস্যুর তারিখের আগে হতে পারবে না।");
      return;
    }
    if (Number(values.discount_amount) > subtotal + Number(values.vat_amount)) {
      showToast("error", "ছাড় পণ্যমূল্য ও ভ্যাটের যোগফলের চেয়ে বেশি হতে পারবে না।");
      return;
    }
    setSaving(true);
    try {
      const response = await apiRequest(
        editingQuotationId === null ? "/quotations/create.php" : "/quotations/update.php",
        {
          method: "POST",
          token,
          shopId,
          body: JSON.stringify({
            ...(editingQuotationId === null ? {} : { quotation_id: editingQuotationId }),
            ...values,
            customer_name: values.customer_name.trim(),
            mobile_number: values.mobile_number.trim(),
            address: values.address.trim(),
            items: items.map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price })),
          }),
        },
      );
      showToast("success", response.message);
      await loadQuotations("");
      setSearch("");
      setView("list");
      resetForm();
      onChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function editQuotation(quotation) {
    setLoadingQuoteId(quotation.id);
    try {
      const response = await apiRequest(`/quotations/receipt.php?id=${encodeURIComponent(quotation.id)}`, { token, shopId });
      const fullQuotation = response.data.quotation;
      if (!["open", "expired"].includes(fullQuotation.status) || fullQuotation.converted_sale_id !== null) {
        showToast("error", "শুধু বিক্রয়ে রূপান্তরিত না হওয়া কোটেশন সম্পাদনা করা যাবে।");
        return;
      }

      setEditingQuotationId(fullQuotation.id);
      setValues({
        customer_id: fullQuotation.customer_id ? String(fullQuotation.customer_id) : "",
        customer_name: fullQuotation.customer_name,
        mobile_number: fullQuotation.mobile_number || "",
        address: fullQuotation.address || "",
        issue_date: fullQuotation.issue_date,
        valid_until: fullQuotation.valid_until,
        vat_amount: String(fullQuotation.vat_amount),
        discount_amount: String(fullQuotation.discount_amount),
        terms: fullQuotation.terms || "",
      });
      const quotationItems = fullQuotation.items.map((item, index) => ({
        rowId: index + 1,
        product_id: item.product_id ? String(item.product_id) : "",
        quantity: String(item.quantity),
        unit_price: String(item.unit_price),
        line_total_input: null,
      }));
      setItems(quotationItems);
      setNextRowId(quotationItems.length + 1);
      setView("create");
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingQuoteId(null);
    }
  }

  async function openQuotation(quotation, purpose) {
    setLoadingQuoteId(quotation.id);
    try {
      const response = await apiRequest(`/quotations/receipt.php?id=${encodeURIComponent(quotation.id)}`, { token, shopId });
      const fullQuotation = response.data.quotation;
      if (purpose === "convert") {
        if (fullQuotation.status !== "open") {
          showToast("error", "শুধু মেয়াদ থাকা খোলা কোটেশন বিক্রয়ে রূপান্তর করা যাবে।");
          return;
        }
        if (fullQuotation.items.some((item) => !item.product_id)) {
          showToast("error", "কোটেশনের কোনো পণ্য আর সক্রিয় নেই; বিক্রয়ে রূপান্তর করা যাবে না।");
          return;
        }
        setConversionQuote(fullQuotation);
      } else {
        setPreview({ quotation: fullQuotation, shop: response.data.shop });
      }
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingQuoteId(null);
    }
  }

  const statusLabels = {
    open: "খোলা",
    expired: "মেয়াদ শেষ",
    converted: "বিক্রয়ে রূপান্তরিত",
    cancelled: "বাতিল",
  };

  return (
    <>
      <div className="product-modal-backdrop stock-report-backdrop">
        <section aria-labelledby="quotation-panel-title" aria-modal="true" className="product-modal stock-report-modal quotation-panel sales-entry-modal" role="dialog">
          <header className="product-modal-header no-print">
            <span className="product-modal-icon"><FileText size={22} /></span>
            <div><h2 id="quotation-panel-title">কোটেশন</h2><p>কাস্টমার বা কোম্পানিকে মূল্য প্রস্তাব তৈরি, প্রিন্ট ও বিক্রয়ে রূপান্তর করুন।</p></div>
            <button aria-label="কোটেশন বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
          </header>
          <div className="quotation-tabs no-print">
            <button className={view === "create" ? "active" : ""} onClick={() => { if (editingQuotationId !== null) resetForm(); setView("create"); }} type="button"><Plus size={16} /> নতুন কোটেশন</button>
            <button className={view === "list" ? "active" : ""} onClick={() => setView("list")} type="button"><FileText size={16} /> কোটেশনের তালিকা</button>
          </div>
          {view === "create" ? (
            <form className="product-form quotation-form" onSubmit={handleSubmit}>
              <div className="product-form-grid quotation-client-grid">
                <div className="product-form-field">
                  <div className="sales-customer-field-heading">
                    <span className="product-field-label">সেটআপ কাস্টমার <span className="optional-label">ঐচ্ছিক</span></span>
                    {canCreateCustomer ? (
                      <button
                        aria-label="নতুন কাস্টমার যোগ করুন"
                        className="user-action-button customer-quick-add"
                        onClick={() => setShowQuickCustomerForm(true)}
                        title="নতুন কাস্টমার যোগ করুন"
                        type="button"
                      >
                        <Plus size={16} />
                      </button>
                    ) : null}
                  </div>
                  <SearchableSelect
                    id="quotation-customer"
                    name="customer_id"
                    onChange={updateField}
                    options={[
                      { value: "", label: "ওয়াক-ইন / নতুন কোম্পানি" },
                      ...customers.map((customer) => ({
                        value: customer.id,
                        label: `${customer.customer_name}${customer.mobile_number ? ` · ${customer.mobile_number}` : ""}`,
                      })),
                    ]}
                    placeholder="কাস্টমার খুঁজে নির্বাচন করুন"
                    value={values.customer_id}
                  />
                </div>
                <label className="product-form-field" htmlFor="quotation-customer-name">
                  <span className="product-field-label">কাস্টমার / কোম্পানির নাম</span>
                  <input className="product-field-control" id="quotation-customer-name" maxLength={180} name="customer_name" onChange={updateField} required value={values.customer_name} />
                </label>
                <label className="product-form-field" htmlFor="quotation-mobile">
                  <span className="product-field-label">মোবাইল নম্বর <span className="optional-label">ঐচ্ছিক</span></span>
                  <input className="product-field-control" id="quotation-mobile" maxLength={20} name="mobile_number" onChange={updateField} value={values.mobile_number} />
                </label>
                <label className="product-form-field" htmlFor="quotation-address">
                  <span className="product-field-label">ঠিকানা <span className="optional-label">ঐচ্ছিক</span></span>
                  <input className="product-field-control" id="quotation-address" maxLength={255} name="address" onChange={updateField} value={values.address} />
                </label>
                <label className="product-form-field" htmlFor="quotation-issue-date">
                  <span className="product-field-label">ইস্যুর তারিখ</span>
                  <input className="product-field-control" id="quotation-issue-date" name="issue_date" onChange={updateField} required type="date" value={values.issue_date} />
                </label>
                <label className="product-form-field" htmlFor="quotation-valid-until">
                  <span className="product-field-label">মেয়াদ শেষ</span>
                  <input className="product-field-control" id="quotation-valid-until" min={values.issue_date} name="valid_until" onChange={updateField} required type="date" value={values.valid_until} />
                </label>
              </div>
              <div className="purchase-cart-heading">
                <div><h3>প্রস্তাবিত পণ্য</h3><span>কোটেশন তৈরি করলে স্টক পরিবর্তন হবে না</span></div>
                <button className="purchase-add-row" onClick={addQuotationItem} type="button"><Plus size={17} /> পণ্য যোগ করুন</button>
              </div>
              <div className="sales-cart-table-wrap">
                <table className="sales-cart-table quotation-cart-table">
                  <thead><tr><th scope="col">ক্রম</th><th scope="col">পণ্য</th><th scope="col">পরিমাণ</th><th scope="col">একক দর (৳)</th><th scope="col">মোট (৳)</th><th scope="col"><span className="sr-only">অ্যাকশন</span></th></tr></thead>
                  <tbody>{items.map((item, index) => {
                    const lineTotal = roundLineTotal(item.quantity || 0, item.unit_price || 0);
                    const product = products.find((entry) => entry.id === Number(item.product_id));
                    const selectedUnit = ELECTRICAL_UNITS.find((unit) => unit.value === product?.unit);
                    return (
                      <tr key={item.rowId}>
                        <td className="sales-cart-index">{index + 1}</td>
                        <td><div className="sales-cart-cell-control"><SearchableSelect
                          ariaLabel={`${index + 1} নম্বর সারির পণ্য নির্বাচন`}
                          className="product-field-control product-select-control"
                          id={`quotation-product-${item.rowId}`}
                          name={`quotation-product-${item.rowId}`}
                          highlightMatch
                          onChange={(event) => updateQuotationItem(item.rowId, "product_id", event.target.value)}
                          options={products.map((entry) => ({
                            value: entry.id,
                            label: `${entry.product_name}${entry.product_code ? ` · ${entry.product_code}` : ""}`,
                          }))}
                          portalOptions
                          placeholder="নাম/বারকোড"
                          required
                          value={item.product_id}
                        /></div></td>
                        <td><label className="sales-cart-cell-control" htmlFor={`quotation-qty-${item.rowId}`}><span className="purchase-input-group">
                          <input aria-label={`${index + 1} নম্বর সারির পরিমাণ`} autoComplete="off" className="product-field-control" id={`quotation-qty-${item.rowId}`} inputMode="decimal" maxLength={13} onChange={(event) => updateQuotationItem(item.rowId, "quantity", event.target.value)} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(item.quantity)} />
                          <span className="purchase-input-group-text">{selectedUnit?.label || product?.unit || "ইউনিট"}</span>
                        </span></label></td>
                        <td><label className="sales-cart-cell-control" htmlFor={`quotation-price-${item.rowId}`}><input aria-label={`${index + 1} নম্বর সারির দর`} autoComplete="off" className="product-field-control" id={`quotation-price-${item.rowId}`} inputMode="decimal" maxLength={13} onChange={(event) => updateQuotationItem(item.rowId, "unit_price", event.target.value)} pattern={BENGALI_AMOUNT_PATTERN} required type="text" value={formatBengaliDigits(item.unit_price)} /></label></td>
                        <td><input
                          aria-label={`${index + 1} নম্বর সারির মোট মূল্য`}
                          autoComplete="off"
                          className="product-field-control sales-line-total-input"
                          inputMode="decimal"
                          maxLength={13}
                          onBlur={() => finishQuotationLineTotalEdit(item.rowId)}
                          onChange={(event) => updateQuotationItem(item.rowId, "line_total", event.target.value)}
                          pattern={BENGALI_FORMATTED_AMOUNT_PATTERN}
                          type="text"
                          value={item.line_total_input === null || item.line_total_input === undefined
                            ? formatBengaliDigits(formatMoney(lineTotal))
                            : formatBengaliDigits(item.line_total_input)}
                        /></td>
                        <td><button aria-label={`${index + 1} নম্বর পণ্য সরান`} className="purchase-remove-row" disabled={items.length <= 1} onClick={() => setItems((current) => current.filter((entry) => entry.rowId !== item.rowId))} type="button"><Trash2 size={16} /></button></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              <div className="quotation-bottom-grid">
                <label className="product-form-field" htmlFor="quotation-terms">
                  <span className="product-field-label">শর্তাবলি / নোট <span className="optional-label">ঐচ্ছিক</span></span>
                  <textarea className="product-field-control customer-address-control" id="quotation-terms" maxLength={2000} name="terms" onChange={updateField} rows={3} value={values.terms} />
                </label>
                <div className="quotation-calculation">
                  <label><span>পণ্যের মূল্য</span><strong>৳ {formatBengaliDigits(formatMoney(subtotal))}</strong></label>
                  <label><span>ভ্যাট</span><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} name="vat_amount" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(values.vat_amount)} /></label>
                  <label><span>ছাড়</span><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} name="discount_amount" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(values.discount_amount)} /></label>
                  <label className="quotation-total"><span>মোট</span><strong>৳ {formatBengaliDigits(formatMoney(Math.max(0, totalAmount)))}</strong></label>
                </div>
              </div>
              <footer className="product-form-actions">
                <span>কোটেশন স্টক বা বকেয়া পরিবর্তন করে না।</span>
                <div><button className="product-cancel-button" disabled={saving} onClick={() => { if (editingQuotationId !== null) setView("list"); resetForm(); }} type="button">{editingQuotationId === null ? "ফর্ম পরিষ্কার" : "সম্পাদনা বাতিল"}</button>
                  <button className="product-save-button" disabled={saving || products.length === 0} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />}{saving ? "সংরক্ষণ হচ্ছে..." : editingQuotationId === null ? "কোটেশন সংরক্ষণ" : "কোটেশন আপডেট"}</button></div>
              </footer>
            </form>
          ) : (
            <div className="quotation-list-content">
              <form className="quotation-search no-print" onSubmit={(event) => { event.preventDefault(); loadQuotations(); }}>
                <input className="product-field-control" maxLength={120} onChange={(event) => setSearch(event.target.value)} placeholder="কোটেশন নম্বর, কাস্টমার বা মোবাইল খুঁজুন" value={search} />
                <button className="user-action-button search-action-button" type="submit"><Search size={16} /> খুঁজুন</button>
              </form>
              {loading ? <div className="user-list-empty"><span className="button-spinner" /> কোটেশন লোড হচ্ছে...</div> : quotations.length ? (
                <>
                  <div className="stock-report-table-wrap quotation-list-table-wrap">
                    <table className="stock-report-table quotation-list-table">
                      <thead><tr><th>কোটেশন</th><th>কাস্টমার / কোম্পানি</th><th>তারিখ</th><th>মেয়াদ</th><th>মোট</th><th>অবস্থা</th><th className="no-print">কাজ</th></tr></thead>
                      <tbody>{visibleQuotations.map((quotation) => (
                        <tr key={quotation.id}>
                          <td><strong>{quotation.quotation_number}</strong></td>
                          <td>{quotation.customer_name}<small>{quotation.mobile_number || ""}</small></td>
                          <td>{quotation.issue_date}</td>
                          <td>{quotation.valid_until}</td>
                          <td>৳ {formatBengaliDigits(formatMoney(quotation.total_amount))}</td>
                          <td><span className={`quotation-status quotation-status-${quotation.status}`}>{statusLabels[quotation.status] || quotation.status}</span>
                            {quotation.invoice_number ? <small>{quotation.invoice_number}</small> : null}</td>
                          <td className="no-print">
                            <div className="quotation-row-actions">
                              {["open", "expired"].includes(quotation.status) ? <button className="user-action-button quotation-edit-button" disabled={loadingQuoteId !== null} onClick={() => editQuotation(quotation)} type="button"><Pencil size={14} /> এডিট</button> : null}
                              <button className="user-action-button quotation-memo-button" disabled={loadingQuoteId !== null} onClick={() => openQuotation(quotation, "print")} type="button"><Printer size={14} /> মেমো</button>
                              {quotation.status === "open" ? <button className="product-save-button quotation-convert-button" disabled={loadingQuoteId !== null} onClick={() => openQuotation(quotation, "convert")} type="button"><ShoppingCart size={14} /> বিক্রয়</button> : null}
                            </div>
                          </td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <div className="product-list-pagination no-print">
                    <span>
                      {numberFormatter.format((currentQuotationPage - 1) * quotationPageSize + 1)}
                      {"–"}
                      {numberFormatter.format(Math.min(currentQuotationPage * quotationPageSize, quotations.length))}
                      {" / "}
                      {numberFormatter.format(quotations.length)}টি
                    </span>
                    <div>
                      <span className="product-list-page-size">
                        প্রতি পাতায়
                        {[10, 25, 50].map((size) => (
                          <button
                            aria-pressed={quotationPageSize === size}
                            className={quotationPageSize === size ? "product-list-page-size-active" : ""}
                            key={size}
                            onClick={() => {
                              setQuotationPageSize(size);
                              setQuotationPage(1);
                            }}
                            type="button"
                          >
                            {numberFormatter.format(size)}
                          </button>
                        ))}
                      </span>
                      <button disabled={currentQuotationPage <= 1} onClick={() => setQuotationPage(currentQuotationPage - 1)} type="button">আগের</button>
                      <strong>{numberFormatter.format(currentQuotationPage)} / {numberFormatter.format(quotationPageCount)}</strong>
                      <button disabled={currentQuotationPage >= quotationPageCount} onClick={() => setQuotationPage(currentQuotationPage + 1)} type="button">পরের</button>
                    </div>
                  </div>
                </>
              ) : <div className="user-list-empty">কোনো কোটেশন পাওয়া যায়নি।</div>}
            </div>
          )}
        </section>
      </div>
      {showQuickCustomerForm && typeof document !== "undefined" ? createPortal(
        <CustomerSetupForm
          canDelete={false}
          canEdit={false}
          initialShowEditor
          onClose={() => setShowQuickCustomerForm(false)}
          onCustomerCreated={handleQuickCustomerCreated}
          onDataChanged={onChanged}
          showToast={showToast}
          shopId={shopId}
          token={token}
        />,
        document.body,
      ) : null}
      {preview ? <QuotationMemo quotation={preview.quotation} shop={preview.shop || shop} onClose={() => setPreview(null)} /> : null}
      {conversionQuote ? (
        <SalesForm
          initialQuote={conversionQuote}
          isAdmin={isAdmin}
          onClose={() => setConversionQuote(null)}
          onQuoteConverted={() => {
            loadQuotations();
            onChanged();
          }}
          showToast={showToast}
          shop={shop}
          shopId={shopId}
          token={token}
        />
      ) : null}
    </>
  );
}

function SalesForm({
  token,
  shopId,
  shop,
  isAdmin = false,
  onClose,
  onSaved = () => {},
  onQuoteConverted = () => {},
  showToast,
  canCreateCustomer = false,
  initialSale = null,
  initialQuote = null,
}) {
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [saleSource, setSaleSource] = useState("shop");
  const [warehouseId, setWarehouseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const receiptProfitLoss = receipt
    ? Number(receipt.profit_loss_total ?? receipt.items.reduce(
      (total, item) => total + (item.cost_allocations || []).reduce(
        (itemTotal, allocation) => itemTotal + Number(allocation.gross_profit || 0),
        0,
      ),
      0,
    ))
    : 0;
  const [showQuickCustomerForm, setShowQuickCustomerForm] = useState(false);
  const [values, setValues] = useState({
    customer_id: "",
    customer_search: "",
    customer_name: "",
    sale_date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10),
    labor_cost: "0",
    delivery_cost: "0",
    vat_amount: "0",
    discount_amount: "0",
    special_discount_amount: "0",
    payment_method: "cash",
    payment_received: "",
    notes: "",
  });
  const [items, setItems] = useState([
    { rowId: 1, product_id: "", product_search: "", quantity: "1", unit_price: "" },
  ]);
  const [nextRowId, setNextRowId] = useState(2);
  const [showReturns, setShowReturns] = useState(false);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const [returnableItems, setReturnableItems] = useState([]);
  const [walkInSuggestions, setWalkInSuggestions] = useState([]);
  const [selectedReturnInvoice, setSelectedReturnInvoice] = useState("");
  const [returnQuantities, setReturnQuantities] = useState({});
  const [showPreview, setShowPreview] = useState(false);
  const [saleDrafts, setSaleDrafts] = useState([]);
  const [selectedDraftId, setSelectedDraftId] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/sales/drafts/list.php", { token, shopId })
      .then((response) => {
        if (active) setSaleDrafts(response.data.drafts || []);
      })
      .catch(() => {
        // Draft support can be unavailable until the database migration is applied.
      });
    return () => {
      active = false;
    };
  }, [token, shopId]);

  useEffect(() => {
    if (!initialSale && !initialQuote) return;
    if (initialSale) {
      setSaleSource(initialSale.sale_source);
      setWarehouseId(initialSale.warehouse_id ? String(initialSale.warehouse_id) : "");
    } else {
      setSaleSource("shop");
      setWarehouseId("");
    }
    const source = initialSale || initialQuote;
    const customerId = source.customer_id ? Number(source.customer_id) : null;
    setValues({
      customer_id: customerId ? String(customerId) : "",
      customer_search: customerId
        ? customerOptionLabel(customers.find((customer) => customer.id === customerId) || {
          customer_name: source.customer_name,
          id: customerId,
          mobile_number: source.mobile_number,
        })
        : "",
      customer_name: customerId ? "" : source.customer_name,
      sale_date: initialSale?.sale_date || new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10),
      labor_cost: String(initialSale?.labor_cost || 0),
      delivery_cost: String(initialSale?.delivery_cost || 0),
      vat_amount: String(source.vat_amount || 0),
      discount_amount: String(source.discount_amount || 0),
      special_discount_amount: String(initialSale?.special_discount_amount || 0),
      payment_method: initialSale?.payment_method || (customerId ? "credit" : "cash"),
      payment_received: initialSale ? String(initialSale.payment_received) : "",
      notes: initialSale?.notes || (initialQuote ? `কোটেশন ${initialQuote.quotation_number} থেকে` : ""),
    });
    const saleItems = source.items.map((item, index) => ({
      rowId: index + 1,
      product_id: String(item.product_id),
      product_search: `${item.product_name}${item.product_code ? ` · ${item.product_code}` : ""}`,
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
    }));
    setItems(saleItems);
    setNextRowId(saleItems.length + 1);
  }, [initialSale, initialQuote, customers]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/customers/list.php", { token, shopId }),
      apiRequest("/warehouses/list.php", { token, shopId }),
    ])
      .then(([customerResponse, warehouseResponse]) => {
        if (!active) return;
        setCustomers(customerResponse.data.customers);
        setWarehouses(warehouseResponse.data.warehouses);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (saleSource === "warehouse" && !warehouseId) {
      const sourceItems = initialSale?.items || initialQuote?.items || [];
      setProducts(sourceItems.map((item) => ({
        id: Number(item.product_id),
        product_name: item.product_name,
        product_code: item.product_code,
        unit: item.unit,
        available_stock: initialSale ? Number(item.quantity) : 0,
      })));
      setLoadingProducts(false);
      return undefined;
    }
    let active = true;
    const query = new URLSearchParams({ stock_source: saleSource });
    if (saleSource === "warehouse") query.set("warehouse_id", warehouseId);
    setLoadingProducts(true);
    apiRequest(`/products/list.php?${query.toString()}`, { token, shopId })
      .then((response) => {
        if (!active) return;
        const byId = new Map(response.data.products.map((product) => [product.id, product]));
        const sourceItems = initialSale?.items || initialQuote?.items || [];
        sourceItems.forEach((item) => {
          const productId = Number(item.product_id);
          if (productId && !byId.has(productId)) {
            byId.set(productId, {
              id: productId,
              product_name: item.product_name,
              product_code: item.product_code,
              unit: item.unit,
              available_stock: initialSale ? Number(item.quantity) : 0,
            });
          }
        });
        setProducts([...byId.values()]);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast, saleSource, warehouseId, initialSale, initialQuote]);

  useEffect(() => {
    const search = values.customer_name.trim();
    if (values.customer_id || search.length < 1) {
      setWalkInSuggestions([]);
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await apiRequest(
          `/sales/walkin-customers.php?search=${encodeURIComponent(search)}`,
          { token, shopId },
        );
        if (active) setWalkInSuggestions(response.data.names);
      } catch (error) {
        if (active) showToast("error", error.message);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token, shopId, showToast, values.customer_id, values.customer_name]);

  const selectedCustomer = customers.find(
    (customer) => customer.id === Number(values.customer_id),
  );
  const previousDue = Number(selectedCustomer?.current_balance || 0)
    - (initialSale ? Number(initialSale.net_amount) - Number(initialSale.previous_due_amount) : 0);

  function customerOptionLabel(customer) {
    return `${customer.customer_name}${customer.mobile_number
      ? ` · ${customer.mobile_number}`
      : ` · #${customer.id}`}`;
  }

  function handleQuickCustomerCreated(customer) {
    setCustomers((current) => [...current.filter((entry) => entry.id !== customer.id), customer]);
    updateField({ target: { name: "customer_id", value: String(customer.id) } });
    setShowQuickCustomerForm(false);
  }

  function updateField(event) {
    const { name, value } = event.target;
    if (name === "customer_search") {
      const normalizedValue = value.trim().toLocaleLowerCase();
      const customer = customers.find((entry) => (
        customerOptionLabel(entry).toLocaleLowerCase() === normalizedValue
        || entry.customer_name.trim().toLocaleLowerCase() === normalizedValue
        || (entry.mobile_number && entry.mobile_number.trim().toLocaleLowerCase() === normalizedValue)
      ));
      setValues((current) => ({
        ...current,
        customer_search: customer ? customerOptionLabel(customer) : value,
        customer_id: customer ? String(customer.id) : "",
        payment_method: customer ? "credit" : "cash",
        payment_received: "",
      }));
      setReturnableItems([]);
      setSelectedReturnInvoice("");
      setReturnQuantities({});
      setShowReturns(false);
      return;
    }
    if (name === "customer_id") {
      setValues((current) => ({
        ...current,
        customer_id: value,
        customer_search: "",
        customer_name: value ? "" : current.customer_name,
        payment_method: value ? "credit" : "cash",
        payment_received: "",
      }));
      setReturnableItems([]);
      setSelectedReturnInvoice("");
      setReturnQuantities({});
      setShowReturns(false);
      return;
    }
    const fieldValue = SALES_AMOUNT_FIELDS.has(name) ? normalizeBengaliDigits(value) : value;
    setValues((current) => ({ ...current, [name]: fieldValue }));
  }

  function updateItem(rowId, fieldName, value) {
    setItems((current) => current.map((item) => {
      if (item.rowId !== rowId) return item;
      if (fieldName === "product_id" || fieldName === "product_search") {
        const product = products.find((entry) => {
          if (fieldName === "product_id") return String(entry.id) === String(value);
          const label = `${entry.product_name}${entry.product_code ? ` · ${entry.product_code}` : ` · #${entry.id}`}`;
          return label === value
            || (entry.product_code && entry.product_code.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
        });
        return {
          ...item,
          product_id: product ? String(product.id) : "",
          product_search: product
            ? `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ` · #${product.id}`}`
            : "",
          unit_price: product?.sale_price || "",
          line_total_input: null,
        };
      }
      if (fieldName === "line_total") {
        const total = normalizeBengaliDigits(value);
        const quantity = Number(item.quantity);
        const amount = Number(total);
        const unitPrice = total === ""
          ? ""
          : Number.isFinite(quantity) && quantity > 0 && Number.isFinite(amount)
            ? (Math.round((amount / quantity) * 100) / 100).toFixed(2)
            : "";
        return { ...item, line_total_input: total, unit_price: unitPrice };
      }
      const fieldValue = SALES_ITEM_NUMBER_FIELDS.has(fieldName)
        ? normalizeBengaliDigits(value)
        : value;
      return { ...item, [fieldName]: fieldValue, line_total_input: null };
    }));
  }

  function finishLineTotalEdit(rowId) {
    setItems((current) => current.map((item) => (
      item.rowId === rowId ? { ...item, line_total_input: null } : item
    )));
  }

  function addItem() {
    if (items.length >= 100) {
      showToast("error", "একটি বিলে সর্বোচ্চ ১০০টি পণ্য যোগ করা যাবে।");
      return;
    }
    setItems((current) => [
      ...current,
      { rowId: nextRowId, product_id: "", product_search: "", quantity: "1", unit_price: "" },
    ]);
    setNextRowId((current) => current + 1);
  }

  function removeItem(rowId) {
    setItems((current) => {
      if (current.length > 1) {
        return current.filter((item) => item.rowId !== rowId);
      }
      return current.map((item) => (
        item.rowId === rowId
          ? {
            ...item,
            product_id: "",
            product_search: "",
            quantity: "1",
            unit_price: "",
            line_total_input: null,
          }
          : item
      ));
    });
  }

  function changeSaleSource(event) {
    const source = event.target.value;
    setSaleSource(source);
    setWarehouseId("");
    setProducts([]);
    if (!initialQuote) {
      setItems((current) => current.map((item) => ({
        ...item,
        product_id: "",
        product_search: "",
        unit_price: "",
        line_total_input: null,
      })));
    }
  }

  async function loadReturnableItems() {
    if (showReturns) {
      setShowReturns(false);
      setReturnQuantities({});
      return;
    }
    if (!values.customer_id && !values.customer_name.trim()) {
      showToast("info", "ওয়াক-ইন কাস্টমারের আগের বিল খুঁজতে আগে তার নাম লিখুন।");
      return;
    }
    setLoadingReturns(true);
    try {
      const query = new URLSearchParams();
      if (values.customer_id) query.set("customer_id", values.customer_id);
      else if (values.customer_name.trim()) query.set("customer_name", values.customer_name.trim());
      if (initialSale) query.set("exclude_sale_id", String(initialSale.id));
      const queryString = query.toString();
      const suffix = queryString ? `?${queryString}` : "";
      const response = await apiRequest(`/sales/returnable.php${suffix}`, {
        token,
        shopId,
      });
      setReturnableItems(response.data.items);
      setSelectedReturnInvoice("");
      setReturnQuantities({});
      setShowReturns(true);
      if (response.data.items.length === 0) {
        showToast("info", "এই কাস্টমারের ফেরতযোগ্য আগের বিক্রয় পণ্য পাওয়া যায়নি।");
      }
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingReturns(false);
    }
  }

  function openSaleDraft(draftId) {
    setShowPreview(false);
    setSelectedDraftId(draftId);
    if (!draftId) {
      resetSaleDraftForm();
      return;
    }
    const draft = saleDrafts.find((entry) => String(entry.id) === String(draftId));
    if (!draft?.payload) return;
    const payload = draft.payload;
    setValues(payload.values || values);
    setItems(payload.items || items);
    setNextRowId((payload.items || items).length + 1);
    setSaleSource(payload.saleSource || "shop");
    setWarehouseId(payload.warehouseId ? String(payload.warehouseId) : "");
  }

  function resetSaleDraftForm() {
    setSelectedDraftId("");
    setShowPreview(false);
    setSaleSource("shop");
    setWarehouseId("");
    setValues({
      customer_id: "",
      customer_search: "",
      customer_name: "",
      sale_date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      labor_cost: "0",
      delivery_cost: "0",
      vat_amount: "0",
      discount_amount: "0",
      special_discount_amount: "0",
      payment_method: "cash",
      payment_received: "",
      notes: "",
    });
    setItems([{ rowId: 1, product_id: "", product_search: "", quantity: "1", unit_price: "" }]);
    setNextRowId(2);
  }

  async function refreshSaleDrafts() {
    try {
      const response = await apiRequest("/sales/drafts/list.php", { token, shopId });
      setSaleDrafts(response.data.drafts || []);
    } catch (error) {
      showToast("error", error.message);
    }
  }

  async function deleteSaleDraft(cleanAll = false) {
    if (!cleanAll && !selectedDraftId) return;
    const label = cleanAll ? "সব পেন্ডিং মেমো" : "নির্বাচিত পেন্ডিং মেমো";
    if (!window.confirm(`${label} মুছে ফেলবেন?`)) return;
    try {
      await apiRequest("/sales/drafts/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify(cleanAll ? { clean_all: true } : { id: selectedDraftId }),
      });
      await refreshSaleDrafts();
      resetSaleDraftForm();
      showToast("success", cleanAll ? "সব পেন্ডিং মেমো পরিষ্কার করা হয়েছে।" : "পেন্ডিং মেমো মুছে ফেলা হয়েছে।");
    } catch (error) {
      showToast("error", error.message);
    }
  }

  async function savePendingSale() {
    if (items.some((item) => !item.product_id || !item.quantity || item.unit_price === "")) {
      showToast("error", "পেন্ডিং মেমো সংরক্ষণ করতে প্রতিটি পণ্যের নাম, পরিমাণ ও মূল্য দিন।");
      return;
    }
    const payload = { values, items, saleSource, warehouseId };
    const title = values.customer_name?.trim()
      || values.customer_search?.trim()
      || "ওয়াক-ইন কাস্টমার";
    try {
      const response = await apiRequest("/sales/drafts/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          id: selectedDraftId || undefined,
          title,
          payload,
        }),
      });
      setSelectedDraftId(String(response.data.draft_id));
      showToast("success", "মেমো পেন্ডিং হিসেবে সংরক্ষণ করা হয়েছে।");
      onClose();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  const saleLines = items
    .map((item) => {
      const product = products.find((entry) => entry.id === Number(item.product_id));
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unit_price);
      return {
        ...item,
        product,
        lineTotal: roundLineTotal(quantity, unitPrice),
      };
    });
  const selectedReturns = returnableItems
    .filter((item) => Number(returnQuantities[item.sale_item_id]) > 0)
    .map((item) => ({
      ...item,
      return_quantity: Number(returnQuantities[item.sale_item_id]),
    }));
  const subtotal = saleLines.reduce((sum, item) => sum + item.lineTotal, 0);
  const returnTotal = selectedReturns.reduce(
    (sum, item) => sum + Math.round(item.return_quantity * Number(item.unit_price) * 100) / 100,
    0,
  );
  const grossAmount = subtotal
    + Number(values.labor_cost || 0)
    + Number(values.delivery_cost || 0)
    + Number(values.vat_amount || 0)
    - Number(values.discount_amount || 0);
  const newDue = previousDue + subtotal
    + Number(values.labor_cost || 0)
    + Number(values.delivery_cost || 0)
    + Number(values.vat_amount || 0);
  const invoiceAmount = grossAmount - returnTotal - Number(values.special_discount_amount || 0);
  const cashRefund = !selectedCustomer ? Math.max(0, -invoiceAmount) : 0;
  const enteredPayment = values.payment_received === ""
    ? (!selectedCustomer && invoiceAmount > 0 ? invoiceAmount : 0)
    : Number(values.payment_received);
  const presentDue = !selectedCustomer && invoiceAmount < 0
    ? 0
    : (selectedCustomer ? previousDue : 0) + grossAmount - returnTotal - enteredPayment;
  const netAmount = selectedCustomer
    ? presentDue - Number(values.special_discount_amount || 0)
    : 0;
  const selectedInvoiceItems = returnableItems.filter(
    (item) => String(item.sale_id) === selectedReturnInvoice,
  );
  const availableInvoices = Array.from(
    new Map(returnableItems.map((item) => [item.sale_id, item])).values(),
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (items.some((item) => !item.product_id || !item.quantity || item.unit_price === "")) {
      showToast("error", "বিক্রয়ের প্রতিটি সারিতে পণ্য, পরিমাণ ও বিক্রয়মূল্য পূরণ করুন।");
      return;
    }
    if (saleLines.some((item) => (
      !Number.isFinite(Number(item.quantity))
      || Number(item.quantity) <= 0
      || !Number.isFinite(Number(item.unit_price))
      || Number(item.unit_price) < 0
    ))) {
      showToast("error", "পরিমাণ শূন্যের বেশি এবং বিক্রয়মূল্য শূন্য বা তার বেশি লিখুন।");
      return;
    }
    if (saleSource === "warehouse" && !warehouseId) {
      showToast("error", "বিক্রয়ের জন্য একটি গুদাম নির্বাচন করুন।");
      return;
    }
    const quantityByProduct = saleLines.reduce((totals, item) => {
      totals[item.product_id] = (totals[item.product_id] || 0) + Number(item.quantity);
      return totals;
    }, {});
    const unavailableProduct = saleLines.find((item) => (
      quantityByProduct[item.product_id] > Number(item.product?.available_stock || 0) + 0.000001
    ));
    if (unavailableProduct && !initialSale) {
      showToast("error", `${unavailableProduct.product?.product_name || "পণ্য"}-এর নির্বাচিত স্থানে পর্যাপ্ত স্টক নেই।`);
      return;
    }
    if (grossAmount < 0) {
      showToast("error", "ছাড় ও ডিসকাউন্ট বিক্রয়মূল্য, লেবার, ডেলিভারি ও ভ্যাটের মোটের চেয়ে বেশি হতে পারবে না।");
      return;
    }
    if (selectedReturns.some((item) => item.return_quantity > Number(item.remaining_quantity))) {
      showToast("error", "ফেরতের পরিমাণ আগের বিলে অবশিষ্ট পণ্যের চেয়ে বেশি।");
      return;
    }
    if (!showPreview && !event?.directSubmit) {
      setShowPreview(true);
      window.requestAnimationFrame(() => {
        document.getElementById("sales-final-preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/sales/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          ...values,
          payment_method: selectedCustomer ? values.payment_method : "cash",
          special_discount_amount: selectedCustomer ? values.special_discount_amount : "0",
          sale_source: saleSource,
          warehouse_id: saleSource === "warehouse" ? warehouseId : "",
          payment_received: values.payment_received === "" && !selectedCustomer
            ? Math.max(0, invoiceAmount).toFixed(2)
            : values.payment_received,
          sale_id: initialSale?.id,
          quotation_id: initialQuote?.id,
          items: saleLines.map(({ product_id, quantity, unit_price }) => ({
            product_id,
            quantity,
            unit_price,
          })),
          returns: selectedReturns.map(({ sale_item_id, return_quantity }) => ({
            sale_item_id,
            quantity: String(return_quantity),
          })),
        }),
      });
      setReceipt(response.data.sale);
      if (selectedDraftId) {
        apiRequest("/sales/drafts/delete.php", {
          method: "POST",
          token,
          shopId,
          body: JSON.stringify({ id: selectedDraftId }),
        }).catch(() => {});
      }
      onSaved();
      if (initialQuote) onQuoteConverted();
      showToast("success", response.message);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function shareReceipt() {
    const shareText = [
      "মিতালী রেডিও ইলেকট্রিক",
      `বিল: ${receipt.invoice_number}`,
      `কাস্টমার: ${receipt.customer_name}`,
      `নিট পরিমাণ: ৳${formatMoney(receipt.net_amount)}`,
      `লেবার খরচ: ৳${formatMoney(receipt.labor_cost)}`,
      `ডেলিভারি খরচ: ৳${formatMoney(receipt.delivery_cost)}`,
      `বিক্রয় ফেরত: ৳${formatMoney(receipt.sales_return_amount)}`,
      `বর্তমান বকেয়া: ৳${formatMoney(receipt.net_amount)}`,
    ].join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: "বিক্রয় রসিদ", text: shareText });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast("success", "রসিদের সারাংশ কপি হয়েছে।");
      } else {
        showToast("error", "এই ব্রাউজারে রসিদ শেয়ার বা কপি করা যায়নি।");
      }
    } catch (error) {
      if (error.name !== "AbortError") showToast("error", "রসিদ শেয়ার করা যায়নি।");
    }
  }

  return (
    <>
    <div className={`product-modal-backdrop${receipt ? " sales-print-backdrop" : ""}`}>
      <section
        aria-labelledby="sales-form-title"
        aria-modal="true"
        className="product-modal sales-modal sales-entry-modal"
        role="dialog"
      >
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><ShoppingCart size={22} /></span>
          <div>
            <h2 id="sales-form-title">{receipt ? "বিক্রয় রসিদ" : initialSale ? "বিক্রয় মেমো সম্পাদনা" : initialQuote ? "কোটেশন থেকে বিক্রয়" : "নতুন বিক্রয় / মেমো"}</h2>
            <p>{receipt ? receipt.invoice_number : "পণ্য বিক্রি, পুরোনো পণ্য ফেরত ও বিল সমন্বয় করুন।"}</p>
          </div>
          <button
            aria-label="বিক্রয় ফর্ম বন্ধ করুন"
            className="product-modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> বিক্রয়ের তথ্য লোড হচ্ছে...</div>
        ) : receipt ? (
          <div className="sales-receipt">
            <SalesReceiptHeader receipt={receipt} shop={shop} />
            <div className="sales-receipt-lines">
              <table className="sales-receipt-table">
                <thead>
                  <tr><th>ক্রমিক নং</th><th>পণ্যের নাম</th><th>পরিমাণ</th><th>ইউনিট</th><th>দর</th><th>মোট মূল্য</th></tr>
                </thead>
                <tbody>
                  {receipt.items.map((item, index) => (
                    <tr key={`sale-${index}`}>
                      <td>{formatReceiptQuantity(index + 1)}</td>
                      <td>{item.product_name}</td>
                      <td>{formatReceiptQuantity(item.quantity)}</td>
                      <td>{item.unit || "—"}</td>
                      <td>৳ {formatReportUnitPriceMoney(item.unit_price)}</td>
                      <td>৳ {formatReportMoney(item.line_total)}</td>
                    </tr>
                  ))}
                  {receipt.returns.map((item, index) => (
                    <tr className="sales-receipt-return" key={`return-${index}`}>
                      <td>{formatReceiptQuantity(receipt.items.length + index + 1)}</td>
                      <td>ফেরত: {item.product_name}<small>{item.original_invoice_number}</small></td>
                      <td>{formatReceiptQuantity(item.quantity)}</td>
                      <td>{item.unit || "—"}</td>
                      <td>৳ {formatReportUnitPriceMoney(item.unit_price)}</td>
                      <td>− ৳ {formatReportMoney(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="sales-receipt-summary">
              <div><dt>বিক্রয় মূল্য</dt><dd>৳ {formatReportMoney(receipt.subtotal)}</dd></div>
              <div><dt>লেবার খরচ (+)</dt><dd>৳ {formatReportMoney(receipt.labor_cost)}</dd></div>
              <div><dt>ডেলিভারি খরচ (+)</dt><dd>৳ {formatReportMoney(receipt.delivery_cost)}</dd></div>
              <div><dt>ভ্যাট (+)</dt><dd>৳ {formatReportMoney(receipt.vat_amount)}</dd></div>
              {receipt.customer_id ? <div><dt>পূর্ববর্তী বকেয়া (+)</dt><dd>৳ {formatReportMoney(receipt.previous_due_amount)}</dd></div> : null}
              {receipt.customer_id ? <div className="sales-receipt-new-due"><dt>নতুন বকেয়া</dt><dd>৳ {formatReportMoney(
                Number(receipt.subtotal)
                + Number(receipt.labor_cost)
                + Number(receipt.delivery_cost)
                + Number(receipt.vat_amount)
                + Number(receipt.previous_due_amount),
              )}</dd></div> : null}
              <div><dt>বিক্রয় ফেরত (−)</dt><dd>৳ {formatReportMoney(receipt.sales_return_amount)}</dd></div>
              <div><dt>ছাড় (−)</dt><dd>৳ {formatReportMoney(receipt.discount_amount)}</dd></div>
              <div><dt>জমা/পরিশোধ (−)</dt><dd>৳ {formatReportMoney(receipt.payment_received)}</dd></div>
              {receipt.cash_refund_amount > 0 ? <div><dt>কাস্টমারকে ফেরত</dt><dd>৳ {formatReportMoney(receipt.cash_refund_amount)}</dd></div> : null}
              {receipt.customer_id ? (
                <>
                  <div><dt>মোট বকেয়া</dt><dd>৳ {formatReportMoney(receipt.present_due)}</dd></div>
                  <div><dt>বিশেষ ছাড় (−)</dt><dd>৳ {formatReportMoney(receipt.special_discount_amount)}</dd></div>
                  <div className="sales-receipt-net"><dt>{receipt.net_amount < 0 ? "কাস্টমারের জমা" : "বর্তমান বকেয়া"}</dt><dd>৳ {formatReportMoney(Math.abs(receipt.net_amount))}</dd></div>
                </>
              ) : null}
            </dl>
            {isAdmin && receipt.items.some((item) => item.cost_allocations?.length) ? (
              <section className="sales-cost-analysis no-print">
                <h3>অভ্যন্তরীণ ব্যাচভিত্তিক লাভ/ক্ষতি <small>(ভ্যাট ও বিল-ছাড়ের আগে)</small></h3>
                {receipt.items.flatMap((item, itemIndex) => item.cost_allocations.map((allocation, allocationIndex) => (
                  <div className="sales-cost-row" key={`cost-${itemIndex}-${allocationIndex}`}>
                    <span>{item.product_name} · {allocation.quantity} × ক্রয়দর ৳{formatReportUnitPriceMoney(allocation.unit_cost)}</span>
                    <span>বিক্রয়দর ৳{formatReportUnitPriceMoney(allocation.sale_unit_price)}</span>
                    <strong className={allocation.gross_profit < 0 ? "sales-cost-loss" : ""}>
                      {allocation.gross_profit < 0 ? "ক্ষতি" : "লাভ"} ৳{formatReportMoney(Math.abs(allocation.gross_profit))}
                    </strong>
                  </div>
                )))}
                <div className="sales-cost-total">
                  <span>মোট পণ্যের লাভ/ক্ষতি</span>
                  <strong className={receiptProfitLoss < 0 ? "sales-cost-loss" : ""}>
                    {receiptProfitLoss < 0 ? "ক্ষতি" : "লাভ"} ৳{formatReportMoney(Math.abs(receiptProfitLoss))}
                  </strong>
                </div>
              </section>
            ) : null}
            <SalesReceiptFooter />
            <div className="sales-receipt-actions no-print">
              <button className="user-action-button sales-receipt-print-button" onClick={() => window.print()} type="button">
                <Printer size={16} /> প্রিন্ট
              </button>
              <button className="user-action-button sales-receipt-share-button" onClick={shareReceipt} type="button">
                <Share2 size={16} /> শেয়ার
              </button>
              <button className="product-save-button" onClick={onClose} type="button"><X size={16} /> সম্পন্ন</button>
            </div>
          </div>
        ) : (
          <form className="product-form sales-form" onSubmit={handleSubmit}>
            {saleDrafts.length ? (
              <label className="product-form-field sales-draft-picker">
                <span className="product-field-label">পেন্ডিং মেমো</span>
                <div className="sales-draft-picker-row">
                  <select
                    className="product-field-control"
                    onChange={(event) => openSaleDraft(event.target.value)}
                    value={selectedDraftId}
                  >
                    <option value="">নতুন মেমো</option>
                    {saleDrafts.map((draft) => (
                      <option key={draft.id} value={draft.id}>{draft.title} · {draft.updated_at}</option>
                    ))}
                  </select>
                  <button
                    aria-label="নির্বাচিত পেন্ডিং মেমো মুছুন"
                    className="sales-draft-delete-button"
                    disabled={!selectedDraftId}
                    onClick={() => deleteSaleDraft(false)}
                    title="নির্বাচিত পেন্ডিং মেমো মুছুন"
                    type="button"
                  >
                    <Trash2 size={17} />
                  </button>
                  <button className="sales-draft-clean-button" onClick={() => deleteSaleDraft(true)} type="button">
                    <Trash2 size={17} /> সব পরিষ্কার
                  </button>
                </div>
              </label>
            ) : null}
            {initialSale ? (
              <p className="sales-fifo-note">
                <strong>নিরাপদ সম্পাদনা</strong>
                <span>কাস্টমার, তারিখ ও বিক্রয়ের স্থান অপরিবর্তিত থাকবে। Return বা পরবর্তী স্টক-লেনদেন থাকলে সার্ভার সম্পাদনা বন্ধ করবে।</span>
              </p>
            ) : null}
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="sale-stock-source">
                <span className="product-field-label">পণ্য বিক্রির স্থান</span>
                <SearchableSelect
                  disabled={Boolean(initialSale)}
                  id="sale-stock-source"
                  onChange={changeSaleSource}
                  options={[
                    { value: "shop", label: shop?.sale_location_name?.trim() || "দোকান" },
                    { value: "warehouse", label: "গুদাম" },
                  ]}
                  placeholder="দোকান বা গুদাম খুঁজুন"
                  value={saleSource}
                />
              </label>
              {saleSource === "warehouse" ? (
                <label className="product-form-field" htmlFor="sale-warehouse">
                  <span className="product-field-label">গুদাম নির্বাচন করুন</span>
                  <SearchableSelect
                    disabled={Boolean(initialSale)}
                    id="sale-warehouse"
                    onChange={(event) => {
                      setWarehouseId(event.target.value);
                      setProducts([]);
                        if (!initialQuote) {
                          setItems((current) => current.map((item) => ({
                            ...item,
                            product_id: "",
                            product_search: "",
                            unit_price: "",
                          })));
                        }
                    }}
                    options={[
                      { value: "", label: "গুদাম নির্বাচন করুন" },
                      ...warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.warehouse_name })),
                    ]}
                    placeholder="গুদামের নাম লিখে খুঁজুন"
                    required
                    value={warehouseId}
                  />
                  {warehouses.length === 0 ? <small>বিক্রির আগে গুদাম সেটআপ করুন।</small> : null}
                </label>
              ) : null}
              <div className="product-form-field">
                <div className="sales-customer-field-heading">
                  <span className="product-field-label">কাস্টমার খুঁজুন (নাম/মোবাইল)</span>
                  {canCreateCustomer && !initialSale && !initialQuote ? (
                    <button
                      aria-label="নতুন কাস্টমার যোগ করুন"
                      className="user-action-button customer-quick-add"
                      onClick={() => setShowQuickCustomerForm(true)}
                      title="নতুন কাস্টমার যোগ করুন"
                      type="button"
                    >
                      <Plus size={16} />
                    </button>
                  ) : null}
                </div>
                <SearchableSelect
                  ariaLabel="কাস্টমার খুঁজুন (নাম/মোবাইল)"
                  disabled={Boolean(initialSale || initialQuote)}
                  id="sale-customer"
                  name="customer_id"
                  onChange={updateField}
                  options={[
                    { value: "", label: "কোনো কাস্টমার নয় (ওয়াক-ইন)" },
                    ...customers.map((customer) => ({
                      value: customer.id,
                      label: customerOptionLabel(customer),
                    })),
                  ]}
                  placeholder="নাম বা মোবাইল নম্বর লিখে খুঁজুন"
                  value={values.customer_id}
                />
                {selectedCustomer ? <small>পূর্ববর্তী বকেয়া: ৳ {formatReportMoney(previousDue)}</small> : null}
              </div>
              {!selectedCustomer ? (
                <label className="product-form-field" htmlFor="sale-customer-name">
                  <span className="product-field-label">ওয়াক-ইন নাম <span className="optional-label">ঐচ্ছিক</span></span>
                  <input
                    autoComplete="off"
                    className="product-field-control"
                    id="sale-customer-name"
                    list="sale-walkin-name-options"
                    maxLength={180}
                    name="customer_name"
                    onChange={updateField}
                    placeholder="আগের নাম লিখে নির্বাচন করুন, অথবা নতুন নাম দিন"
                    readOnly={Boolean(initialSale || initialQuote)}
                    value={values.customer_name}
                  />
                  <datalist id="sale-walkin-name-options">
                    {walkInSuggestions.map((name) => <option key={name} value={name} />)}
                  </datalist>
                </label>
              ) : null}
              <label className="product-form-field" htmlFor="sale-date">
                <span className="product-field-label">বিক্রয়ের তারিখ</span>
                <input className="product-field-control" disabled={Boolean(initialSale)} id="sale-date" name="sale_date" onChange={updateField} required type="date" value={values.sale_date} />
              </label>
            </div>

            <div className="purchase-cart-heading sales-cart-heading">
              <div><h3>বিক্রয়ের পণ্য</h3><span>{initialQuote ? "কোটেশনের পণ্য ও দর অপরিবর্তিত থাকবে" : "পণ্যের নাম বা বারকোড লিখে খুঁজুন"}</span></div>
              {!initialQuote ? <button className="purchase-add-row" onClick={addItem} type="button"><Plus size={17} /> পণ্য যোগ করুন</button> : null}
            </div>
            <p className="sales-fifo-note">
              <strong>FIFO স্টক হিসাব (আগে কেনা, আগে বিক্রি)</strong>
              <span>একই পণ্যের একাধিক ক্রয়দর থাকলে, নির্বাচিত দোকান/গুদামে আগে কেনা ব্যাচের স্টক আগে কমবে। লাভ/ক্ষতির হিসাব হবে বিক্রি হওয়া ব্যাচের ক্রয়দর অনুযায়ী।</span>
            </p>
            <div className="sales-cart-table-wrap">
              <table className="sales-cart-table">
                <thead>
                  <tr>
                    <th scope="col">ক্রম</th>
                    <th scope="col">পণ্য</th>
                    <th scope="col">পরিমাণ</th>
                    <th scope="col">একক বিক্রয়মূল্য (৳)</th>
                    <th scope="col">মোট (৳)</th>
                    <th scope="col"><span className="sr-only">অ্যাকশন</span></th>
                  </tr>
                </thead>
                <tbody>
                  {saleLines.map((item, index) => {
                    const selectedUnit = ELECTRICAL_UNITS.find((unit) => unit.value === item.product?.unit);
                    return (
                    <tr key={item.rowId}>
                      <td className="sales-cart-index">{index + 1}</td>
                      <td>
                        <div className="sales-cart-cell-control">
                          <SearchableSelect
                            ariaLabel={`${index + 1} নম্বর সারির পণ্য নির্বাচন`}
                            className="product-field-control product-select-control"
                            id={`sale-product-${item.rowId}`}
                            name={`sale_product_${item.rowId}`}
                            disabled={Boolean(initialQuote)}
                            highlightMatch
                            onChange={(event) => updateItem(item.rowId, "product_id", event.target.value)}
                            options={products.map((product) => ({
                              value: product.id,
                              label: `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ` · #${product.id}`} · স্টক ${formatReceiptQuantity(Number(product.available_stock) || 0)} ${product.unit || ""}`.trim(),
                            }))}
                            placeholder="নাম/বারকোড"
                            portalOptions
                            required
                            value={item.product_id}
                          />
                        </div>
                      </td>
                      <td>
                        <label className="sales-cart-cell-control" htmlFor={`sale-qty-${item.rowId}`}>
                          <span className="purchase-input-group">
                            <input aria-label="পরিমাণ" autoComplete="off" className="product-field-control" id={`sale-qty-${item.rowId}`} inputMode="decimal" maxLength={13} onChange={(event) => updateItem(item.rowId, "quantity", event.target.value)} pattern={BENGALI_QUANTITY_PATTERN} readOnly={Boolean(initialQuote)} type="text" value={formatBengaliDigits(item.quantity)} />
                            <span className="purchase-input-group-text">{selectedUnit?.label || item.product?.unit || "ইউনিট"}</span>
                          </span>
                        </label>
                      </td>
                      <td>
                        <label className="sales-cart-cell-control" htmlFor={`sale-price-${item.rowId}`}>
                          <input aria-label="একক বিক্রয়মূল্য" autoComplete="off" className="product-field-control" id={`sale-price-${item.rowId}`} inputMode="decimal" maxLength={13} onChange={(event) => updateItem(item.rowId, "unit_price", event.target.value)} pattern={BENGALI_AMOUNT_PATTERN} readOnly={Boolean(initialQuote)} type="text" value={formatBengaliDigits(item.unit_price)} />
                        </label>
                      </td>
                      <td>
                        <input
                          aria-label={`${index + 1} নম্বর বিক্রয় সারির মোট মূল্য`}
                          autoComplete="off"
                          className="product-field-control sales-line-total-input"
                          inputMode="decimal"
                          maxLength={13}
                          onBlur={() => finishLineTotalEdit(item.rowId)}
                          onChange={(event) => updateItem(item.rowId, "line_total", event.target.value)}
                          pattern={BENGALI_FORMATTED_AMOUNT_PATTERN}
                          readOnly={Boolean(initialQuote)}
                          type="text"
                          value={item.line_total_input === null || item.line_total_input === undefined
                            ? formatReportMoney(item.lineTotal)
                            : formatBengaliDigits(item.line_total_input)}
                        />
                      </td>
                      <td>
                        <button aria-label={`${index + 1} নম্বর বিক্রয় সারি সরান`} className="purchase-remove-row" disabled={Boolean(initialQuote)} onClick={() => removeItem(item.rowId)} type="button"><Trash2 size={17} /></button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {!initialQuote ? <div className="sales-return-toolbar">
              <div><strong>বিক্রয় ফেরত (−)</strong><small>কাস্টমার নির্বাচন করুন, অথবা ওয়াক-ইন নাম লিখে সেই নামের আগের বিল থেকে পণ্য ফেরত দিন।</small></div>
              <button className="purchase-add-row" disabled={loadingReturns} onClick={loadReturnableItems} type="button">
                {loadingReturns ? <span className="button-spinner" /> : <RotateCcw size={16} />}
                {showReturns ? "ফেরত বন্ধ" : "পণ্য ফেরত যোগ করুন"}
              </button>
            </div> : null}
            {!initialQuote && showReturns ? (
              <div className="sales-return-panel">
                {availableInvoices.length > 0 ? (
                  <>
                    <label className="sales-invoice-picker" htmlFor="sale-return-invoice">
                      <span>পুরোনো বিল নম্বর</span>
                      <SearchableSelect
                        id="sale-return-invoice"
                        onChange={(event) => setSelectedReturnInvoice(event.target.value)}
                        options={[
                          { value: "", label: "বিল নির্বাচন করুন" },
                          ...availableInvoices.map((invoice) => ({
                            value: invoice.sale_id,
                            label: `${invoice.invoice_number} · ${invoice.sale_date}`,
                          })),
                        ]}
                        placeholder="পুরোনো বিল নম্বর লিখে নির্বাচন করুন"
                        value={selectedReturnInvoice}
                      />
                    </label>
                    {selectedInvoiceItems.map((item) => (
                      <label className="sales-return-item" key={item.sale_item_id}>
                        <span><strong>{item.product_name}</strong><small>{item.invoice_number} · বিক্রি {formatReceiptQuantity(item.original_quantity)} · ফেরতযোগ্য {formatReceiptQuantity(item.remaining_quantity)} · ৳{formatReportUnitPriceMoney(item.unit_price)}/টি</small></span>
                        <span className="sales-return-quantity"><small>ফেরত পরিমাণ</small><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setReturnQuantities((current) => ({ ...current, [item.sale_item_id]: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_QUANTITY_PATTERN} type="text" value={formatBengaliDigits(returnQuantities[item.sale_item_id] || "")} /></span>
                      </label>
                    ))}
                  </>
                ) : <p className="user-list-empty">এই কাস্টমারের ফেরতযোগ্য আগের বিক্রয় বিল নেই।</p>}
              </div>
            ) : null}

            <div className="sales-summary-grid">
              <div className="product-form-field sales-summary-field">
                <span className="product-field-label">বিক্রয় মূল্য</span>
                <div aria-label={`বিক্রয় মূল্য ৳ ${formatReportMoney(subtotal)}`} aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">৳ {formatReportMoney(subtotal)}</div>
              </div>
              <label className="product-form-field" htmlFor="sale-labor-cost"><span className="product-field-label">লেবার খরচ (+)</span><input autoComplete="off" className="product-field-control" id="sale-labor-cost" inputMode="decimal" maxLength={13} name="labor_cost" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(values.labor_cost)} /></label>
              <label className="product-form-field" htmlFor="sale-delivery-cost"><span className="product-field-label">ডেলিভারি খরচ (+)</span><input autoComplete="off" className="product-field-control" id="sale-delivery-cost" inputMode="decimal" maxLength={13} name="delivery_cost" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(values.delivery_cost)} /></label>
              <label className="product-form-field" htmlFor="sale-vat"><span className="product-field-label">ভ্যাট (+)</span><input autoComplete="off" className="product-field-control" id="sale-vat" inputMode="decimal" maxLength={13} name="vat_amount" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} readOnly={Boolean(initialQuote)} type="text" value={formatBengaliDigits(values.vat_amount)} /></label>
              {selectedCustomer ? (
                <div className="product-form-field sales-summary-field">
                  <span className="product-field-label">পূর্ববর্তী বকেয়া (+)</span>
                  <div aria-label={`পূর্ববর্তী বকেয়া ৳ ${formatReportMoney(previousDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">৳ {formatReportMoney(previousDue)}</div>
                </div>
              ) : null}
              {selectedCustomer ? (
                <div className="product-form-field sales-summary-field">
                  <span className="product-field-label">নতুন বকেয়া</span>
                  <div aria-label={`নতুন বকেয়া ৳ ${formatReportMoney(newDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">৳ {formatReportMoney(newDue)}</div>
                </div>
              ) : null}
              <div className="product-form-field sales-summary-field">
                <span className="product-field-label">বিক্রয় ফেরত (−)</span>
                <div aria-label={`বিক্রয় ফেরত ৳ ${formatReportMoney(returnTotal)}`} aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">৳ {formatReportMoney(returnTotal)}</div>
              </div>
              <label className="product-form-field" htmlFor="sale-discount"><span className="product-field-label">ছাড় (−)</span><input autoComplete="off" className="product-field-control" id="sale-discount" inputMode="decimal" maxLength={13} name="discount_amount" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} readOnly={Boolean(initialQuote)} type="text" value={formatBengaliDigits(values.discount_amount)} /></label>
              <label className="product-form-field" htmlFor="sale-payment"><span className="product-field-label">জমা/পরিশোধ (−)</span><input autoComplete="off" className="product-field-control" id="sale-payment" inputMode="decimal" maxLength={13} name="payment_received" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(values.payment_received === "" && !selectedCustomer && invoiceAmount > 0 ? invoiceAmount.toFixed(2) : values.payment_received)} /></label>
              {selectedCustomer ? (
                <>
                  <div className="product-form-field sales-summary-field">
                    <span className="product-field-label">মোট বকেয়া</span>
                    <div aria-label={`মোট বকেয়া ৳ ${formatReportMoney(presentDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">৳ {formatReportMoney(presentDue)}</div>
                  </div>
                  <label className="product-form-field" htmlFor="sale-special-discount"><span className="product-field-label">বিশেষ ছাড় (−)</span><input autoComplete="off" className="product-field-control" id="sale-special-discount" inputMode="decimal" maxLength={13} name="special_discount_amount" onChange={updateField} pattern={BENGALI_AMOUNT_PATTERN} readOnly={Boolean(initialQuote)} type="text" value={formatBengaliDigits(values.special_discount_amount)} /></label>
                  <div className="product-form-field sales-summary-field">
                    <span className="product-field-label">{netAmount < 0 ? "কাস্টমারের জমা" : "বর্তমান বকেয়া"}</span>
                    <div aria-label={`${netAmount < 0 ? "কাস্টমারের জমা" : "বর্তমান বকেয়া"} ৳ ${formatReportMoney(Math.abs(netAmount))}`} aria-readonly="true" className="product-field-control sales-summary-readonly sales-summary-net">৳ {formatReportMoney(Math.abs(netAmount))}</div>
                  </div>
                  <label className="product-form-field" htmlFor="sale-payment-method"><span className="product-field-label">পেমেন্ট পদ্ধতি</span><SearchableSelect id="sale-payment-method" name="payment_method" onChange={updateField} options={[{ value: "cash", label: "নগদ" }, { value: "mobile_banking", label: "মোবাইল ব্যাংকিং" }, { value: "credit", label: "বাকিতে" }]} placeholder="পেমেন্ট পদ্ধতি খুঁজুন" value={values.payment_method} /></label>
                </>
              ) : (
                <div className="product-form-field sales-summary-field">
                  <span className="product-field-label">পেমেন্ট পদ্ধতি</span>
                  <div aria-readonly="true" className="product-field-control sales-summary-readonly" role="textbox">নগদ</div>
                </div>
              )}
              <label className="product-form-field" htmlFor="sale-notes"><span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span><input className="product-field-control" id="sale-notes" maxLength={500} name="notes" onChange={updateField} value={values.notes} /></label>
            </div>
            {!selectedCustomer && cashRefund > 0 ? <p className="sales-cash-refund">কাস্টমারকে নগদ ফেরত: ৳ {formatReportMoney(cashRefund)}</p> : null}
            {showPreview ? (
              <section className="sales-final-preview" id="sales-final-preview">
                <h3>ফাইনাল করার আগে প্রিভিউ</h3>
                <p>পণ্য তালিকা ও মোট টাকা আবার দেখুন। প্রয়োজন হলে সম্পাদনা করে আবার প্রিভিউ করুন।</p>
                <div className="sales-preview-items">
                  {saleLines.map((item, index) => (
                    <div className="sales-preview-item" key={item.rowId}>
                      <span className="sales-preview-item-name">
                        <b className="sales-preview-number" aria-label={`ক্রমিক নম্বর ${formatBengaliDigits(index + 1)}`}>{formatBengaliDigits(index + 1)}</b>
                        <span>{item.product?.product_name || "পণ্য"} ({formatReceiptQuantity(item.unit_price)} × {formatReceiptQuantity(item.quantity)} {item.product?.unit || ""})</span>
                      </span>
                      <strong className="sales-preview-amount">৳ {formatReportMoney(item.lineTotal)}</strong>
                    </div>
                  ))}
                </div>
                <div className="sales-preview-total">
                  <span>চূড়ান্ত বিল/মোট পরিশোধযোগ্য</span>
                  <strong>৳ {formatReportMoney(Math.max(0, invoiceAmount))}</strong>
                </div>
              </section>
            ) : null}
            <footer className="product-form-actions purchase-form-actions no-print">
              <button className="product-cancel-button sales-cancel-button" disabled={saving} onClick={onClose} type="button"><X size={17} /> বাতিল</button>
              {!initialSale && !initialQuote ? (
                <button className="sales-pending-button" disabled={saving} onClick={savePendingSale} type="button"><Clock3 size={17} /> পেন্ডিং মেমো</button>
              ) : null}
              {showPreview ? (
                <button className="product-cancel-button sales-cancel-button sales-edit-button" disabled={saving} onClick={() => setShowPreview(false)} type="button"><X size={17} /> প্রিভিউ বন্ধ / সম্পাদনা</button>
              ) : (
                <button className="sales-preview-button" disabled={saving || loadingReturns || loadingProducts} type="submit">{saving ? <span className="button-spinner" /> : <Eye size={17} />}{saving ? "প্রস্তুত হচ্ছে..." : "প্রিভিউ দেখুন"}</button>
              )}
              <button
                className="sales-finalize-button"
                disabled={saving || loadingReturns || loadingProducts}
                onClick={() => handleSubmit({ preventDefault() {}, directSubmit: true })}
                type="button"
              >
                {saving ? <span className="button-spinner" /> : <Save size={17} />}
                {saving ? "সংরক্ষণ হচ্ছে..." : "চূড়ান্ত করুন"}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
    {showQuickCustomerForm && typeof document !== "undefined" ? createPortal(
      <CustomerSetupForm
        canDelete={false}
        canEdit={false}
        initialShowEditor
        onClose={() => setShowQuickCustomerForm(false)}
        onCustomerCreated={handleQuickCustomerCreated}
        onDataChanged={onSaved}
        showToast={showToast}
        shopId={shopId}
        token={token}
      />,
      document.body,
    ) : null}
    </>
  );
}

function CustomerReturnForm({ token, shopId, shop, onClose, onSaved, showToast }) {
  const [customers, setCustomers] = useState([]);
  const [walkInNames, setWalkInNames] = useState([]);
  const [loadingWalkInNames, setLoadingWalkInNames] = useState(true);
  const [customerId, setCustomerId] = useState("");
  const [walkInName, setWalkInName] = useState("");
  const [returnDate, setReturnDate] = useState(new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10));
  const [items, setItems] = useState([]);
  const [returnItemsLoaded, setReturnItemsLoaded] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState("");
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const selectedCustomer = customers.find((customer) => customer.id === Number(customerId));
  const availableInvoices = Array.from(new Map(items.map((item) => [item.sale_id, item])).values());
  const invoiceItems = items.filter((item) => String(item.sale_id) === selectedInvoice);
  const selectedReturns = items
    .filter((item) => String(item.sale_id) === selectedInvoice)
    .filter((item) => Number(quantities[item.sale_item_id]) > 0)
    .map((item) => ({
      ...item,
      return_quantity: Number(quantities[item.sale_item_id]),
    }));
  const returnTotal = selectedReturns.reduce(
    (total, item) => total + Math.round(item.return_quantity * Number(item.unit_price) * 100) / 100,
    0,
  );
  const balanceAfterReturn = Number(selectedCustomer?.current_balance || 0) - returnTotal;

  useEffect(() => {
    let active = true;
    apiRequest("/customers/list.php", { token, shopId })
      .then((response) => {
        if (active) setCustomers(response.data.customers);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    let active = true;
    apiRequest("/sales/walkin-customers.php?list=1", { token, shopId })
      .then((response) => {
        if (active) setWalkInNames(response.data.names);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingWalkInNames(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  function resetReturnItems() {
    setItems([]);
    setReturnItemsLoaded(false);
    setSelectedInvoice("");
    setQuantities({});
    setInvoiceSearch("");
  }

  function openReturnableSearch() {
    if (!customerId && !walkInName.trim()) {
      showToast("info", "আগের বিল খুঁজতে কাস্টমার নির্বাচন করুন অথবা ওয়াক-ইন কাস্টমারের নাম লিখুন।");
      return;
    }
    setReturnItemsLoaded(true);
    setInvoiceSearch("");
    setItems([]);
    setSelectedInvoice("");
    setQuantities({});
  }

  useEffect(() => {
    const search = invoiceSearch.trim();
    const showRecentCustomerInvoices = customerId && search.length === 0;
    if (!returnItemsLoaded || (search.length < 2 && !showRecentCustomerInvoices)) {
      setItems([]);
      setSelectedInvoice("");
      setQuantities({});
      setLoadingItems(false);
      return undefined;
    }
    if (selectedInvoice) {
      setLoadingItems(false);
      return undefined;
    }

    let active = true;
    setLoadingItems(true);
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams();
        if (search.length >= 2) query.set("invoice_search", search);
        if (customerId) query.set("customer_id", customerId);
        else query.set("customer_name", walkInName.trim());
        const response = await apiRequest(`/sales/returnable.php?${query.toString()}`, { token, shopId });
        if (active) {
          setItems(response.data.items);
          setSelectedInvoice("");
          setQuantities({});
        }
      } catch (error) {
        if (active) showToast("error", error.message);
      } finally {
        if (active) setLoadingItems(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customerId, invoiceSearch, returnItemsLoaded, selectedInvoice, shopId, showToast, token, walkInName]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (selectedReturns.length === 0) {
      showToast("error", "ফেরত দেওয়ার জন্য অন্তত একটি পণ্যের পরিমাণ লিখুন।");
      return;
    }
    if (selectedReturns.some((item) => (
      item.return_quantity > Number(item.remaining_quantity)
    ))) {
      showToast("error", "ফেরতের পরিমাণ আগের বিলে অবশিষ্ট পণ্যের চেয়ে বেশি।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/sales/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          customer_id: customerId,
          customer_name: selectedCustomer ? selectedCustomer.customer_name : walkInName.trim(),
          sale_date: returnDate,
          sale_source: "shop",
          warehouse_id: "",
          vat_amount: "0",
          discount_amount: "0",
          special_discount_amount: "0",
          payment_method: selectedCustomer ? "credit" : "cash",
          payment_received: "0",
          notes: "",
          items: [],
          returns: selectedReturns.map((item) => ({
            sale_item_id: item.sale_item_id,
            quantity: String(item.return_quantity),
          })),
        }),
      });
      setReceipt({ ...response.data.sale, document_type: "customer_return" });
      onSaved();
      showToast("success", "কাস্টমার রিটার্ন সংরক্ষণ হয়েছে।");
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  if (receipt) {
    return (
      <SalesReceiptMemo
        onClose={() => {
          setReceipt(null);
          onClose();
        }}
        receipt={receipt}
        shop={shop}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="customer-return-title" aria-modal="true" className="product-modal sales-modal customer-return-modal sales-entry-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><RotateCcw size={22} /></span>
          <div>
            <h2 id="customer-return-title">কাস্টমার রিটার্ন</h2>
            <p>বিল মিলিয়ে পণ্য বেছে ফেরতের পরিমাণ দিন।</p>
          </div>
          <button aria-label="কাস্টমার রিটার্ন ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button">
            <X size={20} />
          </button>
        </header>
        {loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> কাস্টমারের তথ্য লোড হচ্ছে...</div>
        ) : (
          <form className="product-form sales-form customer-return-form" onSubmit={handleSubmit}>
            <div aria-label="কাস্টমার রিটার্নের ধাপ" className="customer-return-guide">
              <div><span>১</span><strong>কাস্টমার ও তারিখ দিন</strong></div>
              <div><span>২</span><strong>ফেরতযোগ্য পণ্য খুঁজুন</strong></div>
              <div><span>৩</span><strong>বিল ও পরিমাণ বেছে সংরক্ষণ করুন</strong></div>
            </div>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="customer-return-customer">
                <span className="product-field-label">কাস্টমার খুঁজুন</span>
                <SearchableSelect
                  id="customer-return-customer"
                  onChange={(event) => {
                    setCustomerId(event.target.value);
                    setWalkInName("");
                    resetReturnItems();
                  }}
                  options={[
                    { value: "", label: "ওয়াক-ইন কাস্টমার" },
                    ...customers.map((customer) => ({
                      value: customer.id,
                      label: `${customer.customer_name}${customer.mobile_number ? ` · ${customer.mobile_number}` : ` · #${customer.id}`}`,
                    })),
                  ]}
                  placeholder="নাম বা মোবাইল নম্বর লিখে খুঁজুন"
                  value={customerId}
                />
                {selectedCustomer ? (
                  <small>বর্তমান লেজার ব্যালেন্স: ৳ {formatMoney(selectedCustomer.current_balance)}</small>
                ) : null}
              </label>
              {!selectedCustomer ? (
                <label className="product-form-field" htmlFor="customer-return-walkin-name">
                  <span className="product-field-label">ওয়াক-ইন কাস্টমারের নাম</span>
                  <SearchableSelect
                    id="customer-return-walkin-name"
                    onChange={(event) => {
                      setWalkInName(event.target.value);
                      resetReturnItems();
                    }}
                    disabled={loadingWalkInNames}
                    options={walkInNames.map((name) => ({ value: name, label: name }))}
                    placeholder={loadingWalkInNames ? "নাম লোড হচ্ছে..." : "ওয়াক-ইন কাস্টমার বাছুন"}
                    required={!customerId}
                    value={walkInName}
                  />
                </label>
              ) : null}
              <label className="product-form-field" htmlFor="customer-return-date">
                <span className="product-field-label">রিটার্নের তারিখ</span>
                <input className="product-field-control" id="customer-return-date" onChange={(event) => setReturnDate(event.target.value)} required type="date" value={returnDate} />
              </label>
            </div>

            <div className="sales-return-toolbar">
              <div>
                <strong>আগের বিলের পণ্য</strong>
                <small>ফেরতযোগ্য পরিমাণ বেছে রিটার্ন যোগ করুন।</small>
              </div>
              <button className="purchase-add-row" disabled={loadingItems} onClick={openReturnableSearch} type="button">
                <RotateCcw size={16} />
                ফেরতযোগ্য পণ্য খুঁজুন
              </button>
            </div>
            {returnItemsLoaded ? (
              <div className="sales-return-panel">
                <div className="sales-invoice-search customer-return-invoice-search">
                  <label className="product-form-field" htmlFor="customer-return-invoice-search">
                    <span className="product-field-label">বিল নম্বর দিয়ে খুঁজুন</span>
                    <input
                      className="product-field-control"
                      id="customer-return-invoice-search"
                      maxLength={50}
                      onChange={(event) => {
                        setInvoiceSearch(event.target.value);
                        setItems([]);
                        setSelectedInvoice("");
                        setQuantities({});
                        setLoadingItems(false);
                      }}
                      placeholder="বিল নম্বরের অংশ লিখে খুঁজুন"
                      value={invoiceSearch}
                    />
                  </label>
                  <span
                    aria-live="polite"
                    className={`customer-return-invoice-loading${loadingItems ? "" : " idle"}`}
                  >
                    {loadingItems ? <><span className="button-spinner" /> খুঁজছে...</> : "খুঁজছে..."}
                  </span>
                </div>
                {!selectedInvoice ? (
                  <div aria-label="মিল পাওয়া পুরোনো বিল" className="customer-return-invoice-results">
                    {invoiceSearch.trim().length < 2 ? (
                      selectedCustomer ? availableInvoices.length ? availableInvoices.map((invoice) => (
                        <button
                          className="customer-return-invoice-option"
                          key={invoice.sale_id}
                          onClick={() => {
                            setSelectedInvoice(String(invoice.sale_id));
                            setInvoiceSearch(invoice.invoice_number);
                            setQuantities({});
                          }}
                          type="button"
                        >
                          <strong>{invoice.invoice_number}</strong>
                          <span>{formatBengaliReportDate(invoice.sale_date)}</span>
                        </button>
                      )) : !loadingItems ? (
                        <p className="user-list-empty">এই কাস্টমারের কোনো ফেরতযোগ্য বিল পাওয়া যায়নি।</p>
                      ) : null
                        : <p className="user-list-empty">বিল নম্বরের অন্তত ২টি অক্ষর লিখে খুঁজুন।</p>
                    ) : availableInvoices.length ? availableInvoices.map((invoice) => (
                      <button
                        className="customer-return-invoice-option"
                        key={invoice.sale_id}
                        onClick={() => {
                          setSelectedInvoice(String(invoice.sale_id));
                          setInvoiceSearch(invoice.invoice_number);
                          setQuantities({});
                        }}
                        type="button"
                      >
                        <strong>{invoice.invoice_number}</strong>
                        <span>{formatBengaliReportDate(invoice.sale_date)}</span>
                      </button>
                    )) : !loadingItems ? (
                      <p className="user-list-empty">এই কাস্টমারের জন্য কোনো মিলে যাওয়া ফেরতযোগ্য বিল পাওয়া যায়নি।</p>
                    ) : null}
                  </div>
                ) : null}
                {invoiceItems.map((item) => (
                  <label className="sales-return-item customer-return-item" key={item.sale_item_id}>
                    <span>
                      <strong>{item.product_name}</strong>
                      <small>{item.invoice_number} · বিক্রি {item.original_quantity} · ফেরতযোগ্য {item.remaining_quantity} · ৳{formatUnitPriceMoney(item.unit_price)}/{item.unit || "টি"}</small>
                    </span>
                    <span className="sales-return-quantity customer-return-quantity">
                      <small>ফেরত পরিমাণ</small>
                      <input
                        autoComplete="off"
                        className="product-field-control customer-return-quantity-input"
                        inputMode="decimal"
                        maxLength={13}
                        onChange={(event) => setQuantities((current) => ({
                          ...current,
                          [item.sale_item_id]: normalizeBengaliDigits(event.target.value),
                        }))}
                        pattern={BENGALI_QUANTITY_PATTERN}
                        type="text"
                        value={formatBengaliDigits(quantities[item.sale_item_id] || "")}
                      />
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
            {selectedReturns.length > 0 ? (
              <div className="sales-return-total customer-return-total">
                <div className="customer-return-total-copy">
                  <strong>{selectedCustomer ? "কাস্টমার লেজার সমন্বয়" : "কাস্টমারকে নগদ ফেরত"}</strong>
                  <small>{selectedCustomer
                    ? `রিটার্নের পর ${balanceAfterReturn < 0 ? "কাস্টমারের ক্রেডিট" : balanceAfterReturn > 0 ? "কাস্টমারের বকেয়া" : "ব্যালেন্স"}: ৳ ${formatMoney(Math.abs(balanceAfterReturn))}`
                    : "নির্বাচিত পণ্যের মোট ফেরতযোগ্য মূল্য"}</small>
                </div>
                <strong>৳ {formatBengaliDigits(formatMoney(returnTotal))}</strong>
              </div>
            ) : null}
            <footer className="product-form-actions purchase-form-actions">
              <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
              <button className="product-save-button customer-return-save-button" disabled={saving || loadingItems || selectedReturns.length === 0} type="submit">
                {saving ? <span className="button-spinner" /> : <Save size={17} />}
                {saving ? "সংরক্ষণ হচ্ছে..." : "কাস্টমার রিটার্ন সংরক্ষণ"}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function SalesReceiptMemo({ receipt, shop, onClose, showToast, isAdmin = false }) {
  const isCustomerReturn = receipt.document_type === "customer_return";
  const hasProfitLoss = isAdmin
    && !isCustomerReturn
    && Number.isFinite(Number(receipt.profit_loss_total))
    && receipt.items.length > 0;
  useEffect(() => {
    document.body.classList.add("printing-sales-memo");
    return () => document.body.classList.remove("printing-sales-memo");
  }, []);

  async function shareReceipt() {
    const shareText = [
      shop?.shop_name || "মিতালী রেডিও ইলেকট্রিক",
      `বিল: ${receipt.invoice_number}`,
      `কাস্টমার: ${receipt.customer_name}`,
      `নিট পরিমাণ: ৳${formatMoney(receipt.net_amount)}`,
      `লেবার খরচ: ৳${formatMoney(receipt.labor_cost)}`,
      `ডেলিভারি খরচ: ৳${formatMoney(receipt.delivery_cost)}`,
      `বিক্রয় ফেরত: ৳${formatMoney(receipt.sales_return_amount)}`,
      `বর্তমান বকেয়া: ৳${formatMoney(receipt.net_amount)}`,
    ].join("\n");
    try {
      if (navigator.share) {
        await navigator.share({ title: isCustomerReturn ? "কাস্টমার রিটার্ন রসিদ" : "বিক্রয় রসিদ", text: shareText });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast("success", "রসিদের সারাংশ কপি হয়েছে।");
      } else {
        showToast("error", "এই ব্রাউজারে রসিদ শেয়ার বা কপি করা যায়নি।");
      }
    } catch (error) {
      if (error.name !== "AbortError") showToast("error", "রসিদ শেয়ার করা যায়নি।");
    }
  }

  return createPortal((
    <div className="product-modal-backdrop sales-print-backdrop">
      <section aria-label={`${isCustomerReturn ? "কাস্টমার রিটার্ন" : "বিক্রয় মেমো"} ${receipt.invoice_number}`} aria-modal="true" className="product-modal sales-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon">{isCustomerReturn ? <RotateCcw size={22} /> : <Receipt size={22} />}</span>
          <div><h2>{isCustomerReturn ? "কাস্টমার রিটার্ন রসিদ" : "বিক্রয় মেমো"}</h2><p>{receipt.invoice_number}</p></div>
          <button aria-label="মেমো বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="sales-receipt">
          <SalesReceiptHeader receipt={receipt} shop={shop} />
          <div className="sales-receipt-lines">
            <table className="sales-receipt-table">
              <thead><tr><th>ক্রমিক নং</th><th>পণ্যের নাম</th><th>পরিমাণ</th><th>ইউনিট</th><th>দর</th><th>মোট মূল্য</th></tr></thead>
              <tbody>
                {receipt.items.map((item, index) => (
                  <tr key={`sale-${index}`}>
                    <td>{formatReceiptQuantity(index + 1)}</td>
                    <td>{item.product_name}</td><td>{formatReceiptQuantity(item.quantity)}</td><td>{item.unit || "—"}</td>
                    <td>৳ {formatReportUnitPriceMoney(item.unit_price)}</td><td>৳ {formatReportMoney(item.line_total)}</td>
                  </tr>
                ))}
                {receipt.returns.map((item, index) => (
                  <tr className="sales-receipt-return" key={`return-${index}`}>
                    <td>{formatReceiptQuantity(receipt.items.length + index + 1)}</td>
                    <td>ফেরত: {item.product_name}<small>{item.original_invoice_number}</small></td>
                    <td>{formatReceiptQuantity(item.quantity)}</td><td>{item.unit || "—"}</td>
                    <td>৳ {formatReportUnitPriceMoney(item.unit_price)}</td><td>− ৳ {formatReportMoney(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="sales-receipt-summary">
            <div><dt>বিক্রয় মূল্য</dt><dd>৳ {formatReportMoney(receipt.subtotal)}</dd></div>
            <div><dt>লেবার খরচ (+)</dt><dd>৳ {formatReportMoney(receipt.labor_cost)}</dd></div>
            <div><dt>ডেলিভারি খরচ (+)</dt><dd>৳ {formatReportMoney(receipt.delivery_cost)}</dd></div>
            <div><dt>ভ্যাট (+)</dt><dd>৳ {formatReportMoney(receipt.vat_amount)}</dd></div>
            {receipt.customer_id ? <div><dt>পূর্ববর্তী বকেয়া (+)</dt><dd>৳ {formatReportMoney(receipt.previous_due_amount)}</dd></div> : null}
            {receipt.customer_id ? <div className="sales-receipt-new-due"><dt>নতুন বকেয়া</dt><dd>৳ {formatReportMoney(
              Number(receipt.subtotal)
              + Number(receipt.labor_cost)
              + Number(receipt.delivery_cost)
              + Number(receipt.vat_amount)
              + Number(receipt.previous_due_amount),
            )}</dd></div> : null}
            <div><dt>বিক্রয় ফেরত (−)</dt><dd>৳ {formatReportMoney(receipt.sales_return_amount)}</dd></div>
            <div><dt>ছাড় (−)</dt><dd>৳ {formatReportMoney(receipt.discount_amount)}</dd></div>
            <div><dt>জমা/পরিশোধ (−)</dt><dd>৳ {formatReportMoney(receipt.payment_received)}</dd></div>
            {receipt.cash_refund_amount > 0 ? <div><dt>কাস্টমারকে ফেরত</dt><dd>৳ {formatReportMoney(receipt.cash_refund_amount)}</dd></div> : null}
            {receipt.customer_id ? (
              <>
                <div><dt>মোট বকেয়া</dt><dd>৳ {formatReportMoney(receipt.present_due)}</dd></div>
                <div><dt>বিশেষ ছাড় (−)</dt><dd>৳ {formatReportMoney(receipt.special_discount_amount)}</dd></div>
                <div className="sales-receipt-net"><dt>{receipt.net_amount < 0 ? "কাস্টমারের জমা" : "বর্তমান বকেয়া"}</dt><dd>৳ {formatReportMoney(Math.abs(receipt.net_amount))}</dd></div>
              </>
            ) : null}
          </dl>
          <SalesReceiptFooter />
          {hasProfitLoss ? (
            <section className="sales-cost-analysis sales-receipt-profit-loss no-print">
              <h3>মেমোর পণ্যের লাভ/ক্ষতি <small>(ভ্যাট ও বিল-ছাড়ের আগে)</small></h3>
              <div className="sales-cost-total">
                <span>মোট লাভ/ক্ষতি</span>
                <strong className={receipt.profit_loss_total < 0 ? "sales-cost-loss" : ""}>
                  {receipt.profit_loss_total < 0 ? "ক্ষতি" : "লাভ"} ৳{formatReportMoney(Math.abs(receipt.profit_loss_total))}
                </strong>
              </div>
            </section>
          ) : null}
          <div className="sales-receipt-actions no-print">
            <button className="user-action-button sales-receipt-print-button" onClick={() => window.print()} type="button"><Printer size={17} /> প্রিন্ট মেমো</button>
            <button className="user-action-button sales-receipt-share-button" onClick={shareReceipt} type="button"><Share2 size={17} /> শেয়ার</button>
            <button className="product-save-button" onClick={onClose} type="button"><X size={16} /> বন্ধ</button>
          </div>
        </div>
      </section>
    </div>
  ), document.body);
}

function ActivityReceiptMemo({ receipt, type, shop, onClose }) {
  useEffect(() => {
    document.body.classList.add("printing-sales-memo");
    return () => document.body.classList.remove("printing-sales-memo");
  }, []);

  const isPurchase = type === "purchase";
  const isCustomerPayment = type === "customer_payment";
  const isCustomerRefund = type === "customer_refund";
  const title = isPurchase
    ? "ক্রয় চালান"
    : isCustomerPayment
      ? "কাস্টমার বাকি আদায় রসিদ"
      : isCustomerRefund ? "কাস্টমারকে টাকা ফেরত রসিদ" : "সাপ্লায়ার পেমেন্ট রসিদ";
  const reference = isPurchase
    ? (receipt.bill_number || `ক্রয় #${receipt.id}`)
    : isCustomerPayment
      ? `আদায় রসিদ #${receipt.id}`
      : isCustomerRefund ? `রিফান্ড রসিদ #${receipt.id}` : `সাপ্লায়ার পেমেন্ট #${receipt.id}`;
  const receiptDate = isPurchase ? receipt.purchase_date : isCustomerRefund ? receipt.refund_date : receipt.payment_date;
  const receiptTime = isPurchase ? receipt.purchase_time : isCustomerRefund ? receipt.refund_time : receipt.payment_time;
  const formattedDate = receiptDate ? new Intl.DateTimeFormat("bn-BD", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${receiptDate}T00:00:00Z`)) : "—";

  return createPortal((
    <div className="product-modal-backdrop sales-print-backdrop">
      <section aria-label={`${title} ${reference}`} aria-modal="true" className="product-modal sales-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Receipt size={22} /></span>
          <div><h2>{title}</h2><p>{reference}</p></div>
          <button aria-label="মেমো বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="sales-receipt">
          {isCustomerPayment || isCustomerRefund ? (
            <div className="sales-receipt-bismillah">বিসমিল্লাহির রাহমানির রাহিম</div>
          ) : null}
          <div className="sales-receipt-heading">
            <ShopPrintHeader shop={shop} />
            <span className="sales-receipt-title">{title}</span>
            <div className="sales-receipt-meta">
              <span><strong>{isPurchase ? "চালান নম্বর" : "রসিদ নম্বর"}</strong><b>{reference}</b></span>
              <span><strong>তারিখ ও সময়</strong><b>{formattedDate}{receiptTime ? ` · ${receiptTime}` : ""}</b></span>
              <span><strong>{isCustomerPayment || isCustomerRefund ? "কাস্টমার" : "সাপ্লায়ার"}</strong><b>{isCustomerPayment || isCustomerRefund ? receipt.customer_name : receipt.supplier_name}</b></span>
              {(receipt.customer_mobile_number || receipt.supplier_mobile_number) ? <span><strong>মোবাইল</strong><b>{receipt.customer_mobile_number || receipt.supplier_mobile_number}</b></span> : null}
              {(receipt.customer_address || receipt.supplier_address) ? <span><strong>ঠিকানা</strong><b>{receipt.customer_address || receipt.supplier_address}</b></span> : null}
              <span><strong>অপারেটর</strong><b>{receipt.operator_name || "—"}</b></span>
            </div>
          </div>
          {isPurchase ? (
            <>
              <div className="sales-receipt-lines">
                <table className="sales-receipt-table sales-receipt-purchase-table">
                  <thead><tr><th>পণ্যের নাম</th><th>পরিমাণ</th><th>ইউনিট</th><th>দর</th><th>মোট মূল্য</th></tr></thead>
                  <tbody>{receipt.items.map((item, index) => (
                    <tr key={`purchase-${index}`}>
                      <td>{item.product_name}{item.product_code ? <small>{item.product_code}</small> : null}</td>
                      <td>{numberFormatter.format(Number(item.quantity) || 0)}</td><td>{item.unit || "—"}</td>
                      <td>৳ {formatBengaliDigits(formatUnitPriceMoney(item.unit_price))}</td><td>৳ {formatBengaliDigits(formatMoney(item.line_total))}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <dl className="sales-receipt-summary sales-receipt-purchase-summary">
                <div><dt>পণ্যের গন্তব্য</dt><dd>{receipt.destination_type === "warehouse" ? `গুদাম${receipt.warehouse_name ? ` · ${receipt.warehouse_name}` : ""}` : "দোকান"}</dd></div>
                <div className="sales-receipt-net"><dt>মোট ক্রয়</dt><dd>৳ {formatBengaliDigits(formatMoney(receipt.total_amount))}</dd></div>
              </dl>
            </>
          ) : (
            <dl className={`sales-receipt-summary${isCustomerPayment || isCustomerRefund ? " sales-receipt-customer-payment-summary" : ""}`}>
              <div><dt>{isCustomerPayment ? "আদায়ের মাধ্যম" : isCustomerRefund ? "ফেরতের মাধ্যম" : "পেমেন্ট পদ্ধতি"}</dt><dd>{receipt.payment_method === "bank" ? "By Bank · ব্যাংক" : "By Cash · নগদ"}</dd></div>
              {receipt.payment_method === "bank" ? (
                <div><dt>ব্যাংক হিসাব</dt><dd>{[receipt.bank_name, receipt.account_name, receipt.account_number, receipt.branch_name].filter(Boolean).join(" · ") || "—"}</dd></div>
              ) : null}
              {isCustomerPayment ? (
                <>
                  <div><dt>পূর্বের বকেয়া</dt><dd>৳ {receipt.previous_due === null ? "—" : formatBengaliDigits(formatMoney(receipt.previous_due))}</dd></div>
                  <div><dt>আদায়কৃত অর্থ</dt><dd>৳ {formatBengaliDigits(formatMoney(receipt.payment_amount))}</dd></div>
                  {Number(receipt.discount_amount) > 0 ? <div><dt>বিশেষ ছাড়</dt><dd>৳ {formatBengaliDigits(formatMoney(receipt.discount_amount))}</dd></div> : null}
                  <div className="sales-receipt-net"><dt>বর্তমান বকেয়া</dt><dd>৳ {receipt.current_due === null ? "—" : formatBengaliDigits(formatMoney(receipt.current_due))}</dd></div>
                </>
              ) : isCustomerRefund ? (
                <>
                  <div><dt>ফেরতের আগে পাওনা</dt><dd>৳ {formatBengaliDigits(formatMoney(Math.abs(receipt.previous_balance)))}</dd></div>
                  <div><dt>ফেরত দেওয়া অর্থ</dt><dd>৳ {formatBengaliDigits(formatMoney(receipt.refund_amount))}</dd></div>
                  <div className="sales-receipt-net"><dt>ফেরতের পর অবশিষ্ট পাওনা</dt><dd>৳ {formatBengaliDigits(formatMoney(Math.abs(receipt.current_balance)))}</dd></div>
                </>
              ) : (
                <div className="sales-receipt-net"><dt>পরিশোধিত অর্থ</dt><dd>৳ {formatMoney(receipt.payment_amount)}</dd></div>
              )}
            </dl>
          )}
          {receipt.notes || receipt.note ? <p className="sales-receipt-note"><strong>নোট:</strong> {receipt.notes || receipt.note}</p> : null}
          <footer className="sales-receipt-footer">
            <div className="sales-receipt-signatures">
              <div><span /><strong>কর্তৃপক্ষের স্বাক্ষর</strong></div>
              <div><span /><strong>{isPurchase ? "সাপ্লায়ারের স্বাক্ষর" : isCustomerRefund ? "কাস্টমারের স্বাক্ষর" : "গ্রহণকারীর স্বাক্ষর"}</strong></div>
            </div>
            {!isCustomerPayment ? (
              <div className="sales-receipt-thanks"><span>এই মেমোটি কম্পিউটার দ্বারা তৈরি।</span></div>
            ) : null}
          </footer>
          <div className="sales-receipt-actions no-print">
            <button className="user-action-button sales-receipt-print-button" onClick={() => window.print()} type="button"><Printer size={17} /> প্রিন্ট মেমো</button>
            <button className="product-save-button" onClick={onClose} type="button"><X size={16} /> বন্ধ</button>
          </div>
        </div>
      </section>
    </div>
  ), document.body);
}

function SupplierReturnForm({ token, shopId, onClose, onDataChanged, showToast }) {
  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [purchaseBillId, setPurchaseBillId] = useState("");
  const [returnDate, setReturnDate] = useState(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/suppliers/list.php", { token, shopId })
      .then((response) => {
        if (active) setSuppliers(response.data.suppliers);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  async function selectSupplier(value) {
    setSupplierId(value);
    setItems([]);
    setPurchaseBillId("");
    setQuantities({});
    if (!value) return;
    setLoadingItems(true);
    try {
      const response = await apiRequest(
        `/purchases/returnable.php?supplier_id=${encodeURIComponent(value)}`,
        { token, shopId },
      );
      setItems(response.data.items);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingItems(false);
    }
  }

  const bills = Array.from(new Map(items.map((item) => [item.purchase_bill_id, item])).values());
  const selectedItems = items.filter((item) => String(item.purchase_bill_id) === purchaseBillId);
  const returnTotal = selectedItems.reduce(
    (total, item) => total + Number(quantities[item.purchase_item_id] || 0) * Number(item.unit_price),
    0,
  );
  async function handleSubmit(event) {
    event.preventDefault();
    const returnItems = selectedItems
      .filter((item) => Number(quantities[item.purchase_item_id]) > 0)
      .map((item) => ({
        purchase_item_id: item.purchase_item_id,
        quantity: quantities[item.purchase_item_id],
      }));
    if (!supplierId || !purchaseBillId || returnItems.length === 0) {
      showToast("error", "সাপ্লায়ার, মূল ক্রয় বিল ও ফেরত পণ্যের পরিমাণ দিন।");
      return;
    }
    if (returnItems.some((item) => {
      const source = selectedItems.find((row) => row.purchase_item_id === item.purchase_item_id);
      return Number(item.quantity) > Number(source.remaining_quantity);
    })) {
      showToast("error", "ফেরতের পরিমাণ মূল বিলে অবশিষ্ট পণ্যের চেয়ে বেশি।");
      return;
    }
    setSaving(true);
    try {
      const response = await apiRequest("/purchases/return.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          supplier_id: supplierId,
          purchase_bill_id: purchaseBillId,
          return_date: returnDate,
          notes,
          items: returnItems,
        }),
      });
      showToast("success", `${response.message} মোট রিটার্ন: ৳ ${formatMoney(response.data.total_amount)}।`);
      onDataChanged();
      onClose();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="supplier-return-title" aria-modal="true" className="product-modal stock-entry-modal supplier-return-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><RotateCcw size={22} /></span>
          <div><h2 id="supplier-return-title">সাপ্লায়ার রিটার্ন</h2><p>মূল ক্রয় বিল থেকে ফেরত দিয়ে দোকানের স্টক কমান।</p></div>
          <button aria-label="ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loading ? <div className="user-list-empty"><span className="button-spinner" /> সাপ্লায়ারের তালিকা লোড হচ্ছে...</div> : (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="supplier-return-supplier">
                <span className="product-field-label">সাপ্লায়ার</span>
                <SearchableSelect
                  id="supplier-return-supplier"
                  onChange={(event) => selectSupplier(event.target.value)}
                  options={[
                    { value: "", label: "সাপ্লায়ার নির্বাচন করুন" },
                    ...suppliers.map((supplier) => ({
                      value: supplier.id,
                      label: `${supplier.supplier_name}${supplier.address ? ` · ${supplier.address}` : ""}`,
                    })),
                  ]}
                  placeholder="সাপ্লায়ারের নাম লিখে খুঁজুন"
                  value={supplierId}
                />
              </label>
              <label className="product-form-field" htmlFor="supplier-return-date">
                <span className="product-field-label">রিটার্নের তারিখ</span>
                <input className="product-field-control" id="supplier-return-date" max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} onChange={(event) => setReturnDate(event.target.value)} required type="date" value={returnDate} />
              </label>
              <label className="product-form-field" htmlFor="supplier-return-bill">
                <span className="product-field-label">মূল ক্রয় বিল</span>
                <SearchableSelect
                  disabled={!supplierId || loadingItems}
                  id="supplier-return-bill"
                  onChange={(event) => { setPurchaseBillId(event.target.value); setQuantities({}); }}
                  options={[
                    { value: "", label: loadingItems ? "বিল লোড হচ্ছে..." : "বিল নির্বাচন করুন" },
                    ...bills.map((bill) => ({
                      value: bill.purchase_bill_id,
                      label: `${bill.bill_number || `ক্রয় #${bill.purchase_bill_id}`} · ${bill.purchase_date}`,
                    })),
                  ]}
                  placeholder="বিল নম্বর দিয়ে খুঁজুন"
                  value={purchaseBillId}
                />
              </label>
            </div>
            {supplierId && !loadingItems && bills.length === 0 ? <p className="user-list-empty">এই সাপ্লায়ারের ফেরতযোগ্য দোকান ক্রয় নেই।</p> : null}
            {selectedItems.map((item) => (
              <label className="sales-return-item stock-return-item" key={item.purchase_item_id}>
                <span><strong>{item.product_name}</strong><small>ক্রয় {item.purchased_quantity} · ফেরতযোগ্য {item.remaining_quantity} · ক্রয়মূল্য ৳{formatUnitPriceMoney(Number(item.unit_price))}</small></span>
                <span className="sales-return-quantity"><small>ফেরত পরিমাণ</small><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setQuantities((current) => ({ ...current, [item.purchase_item_id]: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_QUANTITY_PATTERN} type="text" value={formatBengaliDigits(quantities[item.purchase_item_id] || "")} /></span>
              </label>
            ))}
            <label className="product-form-field stock-entry-notes" htmlFor="supplier-return-notes"><span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span><textarea className="product-field-control customer-address-control" id="supplier-return-notes" maxLength={500} onChange={(event) => setNotes(event.target.value)} rows={2} value={notes} /></label>
            <footer className="product-form-actions purchase-form-actions">
              <strong>রিটার্ন মূল্য: ৳ {formatBengaliDigits(formatMoney(returnTotal))}</strong>
              <div><button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button><button className="product-save-button" disabled={saving || loadingItems || !selectedItems.length} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />}{saving ? "সংরক্ষণ হচ্ছে..." : "সাপ্লায়ার রিটার্ন সংরক্ষণ"}</button></div>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function SupplierPaymentForm({ token, shopId, shop, onClose, onDataChanged, showToast }) {
  const [suppliers, setSuppliers] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [note, setNote] = useState("");
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPaymentId, setSavedPaymentId] = useState(null);
  const [paymentReceipt, setPaymentReceipt] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest("/suppliers/payment-options.php", { token, shopId })
      .then((response) => {
        if (active) setSuppliers(response.data.suppliers);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingSuppliers(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (paymentMethod !== "bank") {
      setBankAccountId("");
      return undefined;
    }

    let active = true;
    setLoadingBanks(true);
    apiRequest("/banks/list.php", { token, shopId })
      .then((response) => {
        if (active) setBankAccounts(response.data.accounts);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });
    return () => {
      active = false;
    };
  }, [paymentMethod, token, shopId, showToast]);

  const selectedSupplier = suppliers.find((supplier) => String(supplier.id) === String(supplierId));
  const previousDue = Number(selectedSupplier?.current_due || 0);
  const numericPayment = Number(paymentAmount);
  const currentDue = previousDue - (Number.isFinite(numericPayment) ? numericPayment : 0);

  async function openSavedPaymentMemo(paymentId) {
    try {
      const response = await apiRequest(
        `/supplier-payments/receipt.php?id=${encodeURIComponent(paymentId)}`,
        { token, shopId },
      );
      setPaymentReceipt(response.data.payment);
    } catch (error) {
      showToast("error", `পেমেন্ট সংরক্ষিত হয়েছে, কিন্তু মেমো লোড করা যায়নি: ${error.message}`);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedSupplier) {
      showToast("error", "সাপ্লায়ার নির্বাচন করুন।");
      return;
    }
    if (!Number.isFinite(numericPayment) || numericPayment <= 0) {
      showToast("error", "পেমেন্টের সঠিক পরিমাণ লিখুন।");
      return;
    }
    if (previousDue <= 0 || numericPayment > previousDue) {
      showToast("error", "পেমেন্টের পরিমাণ বর্তমান বকেয়ার বেশি হতে পারবে না।");
      return;
    }
    if (paymentMethod === "bank" && !bankAccountId) {
      showToast("error", "ব্যাংক হিসাব নির্বাচন করুন।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/supplier-payments/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          supplier_id: supplierId,
          payment_amount: paymentAmount,
          payment_method: paymentMethod,
          bank_account_id: paymentMethod === "bank" ? bankAccountId : null,
          note,
        }),
      });
      setSavedPaymentId(response.data.payment.id);
      showToast(
        "success",
        `${response.message} বর্তমান বকেয়া: ৳ ${formatReportMoney(response.data.payment.current_due)}।`,
      );
      onDataChanged();
      await openSavedPaymentMemo(response.data.payment.id);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  if (paymentReceipt) {
    return (
      <ActivityReceiptMemo
        onClose={onClose}
        receipt={paymentReceipt}
        shop={shop}
        type="supplier_payment"
      />
    );
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="supplier-payment-title" aria-modal="true" className="product-modal stock-entry-modal readable-operation-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="supplier-payment-title">সাপ্লায়ার পেমেন্ট</h2><p>সাপ্লায়ারের বকেয়া থেকে নগদ বা ব্যাংক পেমেন্ট সংরক্ষণ করুন।</p></div>
          <button aria-label="সাপ্লায়ার পেমেন্ট ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loadingSuppliers ? (
          <div className="user-list-empty"><span className="button-spinner" /> সাপ্লায়ারের বকেয়া লোড হচ্ছে...</div>
        ) : suppliers.length === 0 ? (
          <div className="user-list-empty">এই দোকানে কোনো সাপ্লায়ার নেই। আগে সাপ্লায়ার সেটআপ থেকে সাপ্লায়ার যোগ করুন।</div>
        ) : (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="supplier-payment-supplier">
                <span className="product-field-label">সাপ্লায়ার</span>
                <SearchableSelect
                  id="supplier-payment-supplier"
                  name="supplier_id"
                  onChange={(event) => {
                    setSupplierId(event.target.value);
                    setPaymentAmount("");
                  }}
                  options={[
                    { value: "", label: "সাপ্লায়ার নির্বাচন করুন" },
                    ...suppliers.map((supplier) => ({
                      value: supplier.id,
                      label: `${supplier.supplier_name}${supplier.address ? ` · ${supplier.address}` : ""}`,
                    })),
                  ]}
                  placeholder="নাম বা ঠিকানা দিয়ে খুঁজুন"
                  required
                  value={supplierId}
                />
              </label>
              <div className="product-form-field">
                <span className="product-field-label">পূর্বের বকেয়া</span>
                <div aria-label={`পূর্বের বকেয়া ৳ ${formatReportMoney(previousDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly supplier-payment-previous-due" role="textbox">৳ {formatReportMoney(previousDue)}</div>
              </div>
              <label className="product-form-field" htmlFor="supplier-payment-amount">
                <span className="product-field-label">পেমেন্ট (৳)</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  id="supplier-payment-amount"
                  inputMode="decimal"
                  maxLength={13}
                  onChange={(event) => setPaymentAmount(normalizeBengaliDigits(event.target.value))}
                  pattern={BENGALI_AMOUNT_PATTERN}
                  required
                  type="text"
                  value={formatBengaliDigits(paymentAmount)}
                />
              </label>
              <div className="product-form-field">
                <span className="product-field-label">বর্তমান বকেয়া</span>
                <div aria-label={`বর্তমান বকেয়া ৳ ${formatReportMoney(currentDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly supplier-payment-current-due" role="textbox">৳ {formatReportMoney(currentDue)}</div>
              </div>
              <label className="product-form-field" htmlFor="supplier-payment-method">
                <span className="product-field-label">পেমেন্ট পদ্ধতি</span>
                <SearchableSelect
                  id="supplier-payment-method"
                  name="payment_method"
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  options={[
                    { value: "cash", label: "By Cash · নগদ" },
                    { value: "bank", label: "By Bank · ব্যাংক" },
                  ]}
                  placeholder="পেমেন্ট পদ্ধতি নির্বাচন করুন"
                  value={paymentMethod}
                />
              </label>
              {paymentMethod === "bank" ? (
                <label className="product-form-field" htmlFor="supplier-payment-bank">
                  <span className="product-field-label">ব্যাংক হিসাব</span>
                  {loadingBanks ? (
                    <span className="product-field-control">ব্যাংক হিসাব লোড হচ্ছে...</span>
                  ) : (
                    <SearchableSelect
                      id="supplier-payment-bank"
                      name="bank_account_id"
                      onChange={(event) => setBankAccountId(event.target.value)}
                      options={[
                        { value: "", label: "ব্যাংক হিসাব নির্বাচন করুন" },
                        ...bankAccounts.map((account) => ({
                          value: account.id,
                          label: `${account.bank_name} · ${account.account_name}${account.account_number ? ` · ${account.account_number}` : ""}`,
                        })),
                      ]}
                      placeholder={bankAccounts.length ? "ব্যাংক বা হিসাব দিয়ে খুঁজুন" : "আগে ব্যাংক সেটআপে হিসাব যোগ করুন"}
                      required
                      value={bankAccountId}
                    />
                  )}
                  {!loadingBanks && bankAccounts.length === 0 ? <small className="user-management-note">ব্যাংক পেমেন্টের আগে ব্যাংক সেটআপে হিসাব যোগ করুন।</small> : null}
                </label>
              ) : null}
              <label className="product-form-field" htmlFor="supplier-payment-note">
                <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
                <textarea className="product-field-control customer-address-control" id="supplier-payment-note" maxLength={500} onChange={(event) => setNote(event.target.value)} rows={2} value={note} />
              </label>
            </div>
            {selectedSupplier && previousDue <= 0 ? <p className="user-management-note">এই সাপ্লায়ারের বর্তমানে পরিশোধযোগ্য বকেয়া নেই।</p> : null}
            <footer className="product-form-actions purchase-form-actions">
              <strong>পরিশোধযোগ্য বকেয়া: ৳ {formatReportMoney(Math.max(previousDue, 0))}</strong>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || savedPaymentId !== null || !selectedSupplier || previousDue <= 0 || (paymentMethod === "bank" && (loadingBanks || bankAccounts.length === 0))} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : savedPaymentId !== null ? "পেমেন্ট সংরক্ষিত" : "পেমেন্ট সংরক্ষণ"}
                </button>
              </div>
            </footer>
            {savedPaymentId !== null ? (
              <p className="user-management-note">
                পেমেন্ট সংরক্ষিত হয়েছে। মেমো লোড না হলে{" "}
                <button className="user-action-button" onClick={() => openSavedPaymentMemo(savedPaymentId)} type="button">মেমো আবার খুলুন</button>।
              </p>
            ) : null}
          </form>
        )}
      </section>
    </div>
  );
}

function CustomerPaymentForm({ token, shopId, shop, onClose, onDataChanged, showToast }) {
  const [customers, setCustomers] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [specialDiscountAmount, setSpecialDiscountAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [note, setNote] = useState("");
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPaymentId, setSavedPaymentId] = useState(null);
  const [paymentReceipt, setPaymentReceipt] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest("/customers/payment-options.php", { token, shopId })
      .then((response) => {
        if (active) setCustomers(response.data.customers);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingCustomers(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (paymentMethod !== "bank") {
      setBankAccountId("");
      return undefined;
    }
    let active = true;
    setLoadingBanks(true);
    apiRequest("/banks/list.php", { token, shopId })
      .then((response) => {
        if (active) setBankAccounts(response.data.accounts);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });
    return () => {
      active = false;
    };
  }, [paymentMethod, token, shopId, showToast]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === String(customerId));
  const previousDue = Number(selectedCustomer?.current_due || 0);
  const numericPayment = Number(paymentAmount);
  const numericSpecialDiscount = Number(specialDiscountAmount);
  const currentDue = previousDue
    - (Number.isFinite(numericPayment) ? numericPayment : 0)
    - (Number.isFinite(numericSpecialDiscount) ? numericSpecialDiscount : 0);

  async function openPaymentMemo(paymentId) {
    try {
      const response = await apiRequest(
        `/customer-payments/receipt.php?id=${encodeURIComponent(paymentId)}`,
        { token, shopId },
      );
      setPaymentReceipt(response.data.payment);
    } catch (error) {
      showToast("error", `আদায় সংরক্ষিত হয়েছে, কিন্তু রসিদ লোড করা যায়নি: ${error.message}`);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedCustomer) {
      showToast("error", "বকেয়া থাকা কাস্টমার নির্বাচন করুন।");
      return;
    }
    if (!Number.isFinite(numericPayment) || numericPayment <= 0
      || !Number.isFinite(numericSpecialDiscount) || numericSpecialDiscount < 0
      || numericPayment + numericSpecialDiscount > previousDue) {
      showToast("error", "আদায় ও বিশেষ ছাড়ের মোট বর্তমান বকেয়ার বেশি হতে পারবে না, এবং আদায়ের পরিমাণ শূন্যের বেশি হতে হবে।");
      return;
    }
    if (paymentMethod === "bank" && !bankAccountId) {
      showToast("error", "ব্যাংক হিসাব নির্বাচন করুন।");
      return;
    }
    setSaving(true);
    try {
      const response = await apiRequest("/customer-payments/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          customer_id: customerId,
          payment_amount: paymentAmount,
          special_discount_amount: specialDiscountAmount || "০",
          payment_method: paymentMethod,
          bank_account_id: paymentMethod === "bank" ? bankAccountId : null,
          note,
        }),
      });
      setSavedPaymentId(response.data.payment.id);
      showToast("success", `${response.message} বর্তমান বকেয়া: ৳ ${formatReportMoney(response.data.payment.current_due)}।`);
      onDataChanged();
      await openPaymentMemo(response.data.payment.id);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  if (paymentReceipt) {
    return (
      <ActivityReceiptMemo
        onClose={onClose}
        receipt={paymentReceipt}
        shop={shop}
        type="customer_payment"
      />
    );
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="customer-payment-title" aria-modal="true" className="product-modal stock-entry-modal readable-operation-modal customer-payment-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="customer-payment-title">বাকি আদায়</h2><p>কাস্টমারের বকেয়া নগদ বা ব্যাংকে গ্রহণ করুন।</p></div>
          <button aria-label="বাকি আদায় ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loadingCustomers ? (
          <div className="user-list-empty"><span className="button-spinner" /> বকেয়াসহ কাস্টমারের তালিকা লোড হচ্ছে...</div>
        ) : customers.length === 0 ? (
          <div className="user-list-empty">কোনো কাস্টমারের বকেয়া নেই।</div>
        ) : (
          <form className="product-form customer-payment-form" onSubmit={handleSubmit}>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="customer-payment-customer">
                <span className="product-field-label">কাস্টমার</span>
                <SearchableSelect
                  id="customer-payment-customer"
                  onChange={(event) => {
                    setCustomerId(event.target.value);
                    setPaymentAmount("");
                    setSpecialDiscountAmount("");
                  }}
                  options={[
                    { value: "", label: "কাস্টমার নির্বাচন করুন" },
                    ...customers.map((customer) => ({
                      value: customer.id,
                      label: `${customer.customer_name}${customer.mobile_number ? ` · ${customer.mobile_number}` : ""}${customer.address ? ` · ${customer.address}` : ""}`,
                    })),
                  ]}
                  placeholder="নাম, মোবাইল বা ঠিকানা দিয়ে খুঁজুন"
                  required
                  value={customerId}
                />
              </label>
              <div className="product-form-field">
                <span className="product-field-label">পূর্বের বকেয়া</span>
                <div aria-label={`পূর্বের বকেয়া ৳ ${formatReportMoney(previousDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly customer-payment-balance" role="textbox">৳ {formatReportMoney(previousDue)}</div>
              </div>
              <label className="product-form-field" htmlFor="customer-payment-amount">
                <span className="product-field-label">আদায় (৳)</span>
                <input autoComplete="off" className="product-field-control customer-payment-amount" id="customer-payment-amount" inputMode="decimal" maxLength={13} onChange={(event) => setPaymentAmount(normalizeBengaliDigits(event.target.value))} pattern={BENGALI_AMOUNT_PATTERN} required type="text" value={formatBengaliDigits(paymentAmount)} />
              </label>
              <label className="product-form-field" htmlFor="customer-payment-special-discount">
                <span className="product-field-label">বিশেষ ছাড় (৳)</span>
                <input autoComplete="off" className="product-field-control" id="customer-payment-special-discount" inputMode="decimal" maxLength={13} onChange={(event) => setSpecialDiscountAmount(normalizeBengaliDigits(event.target.value))} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(specialDiscountAmount)} />
              </label>
              <div className="product-form-field">
                <span className="product-field-label">বর্তমান বকেয়া</span>
                <div aria-label={`বর্তমান বকেয়া ৳ ${formatReportMoney(currentDue)}`} aria-readonly="true" className="product-field-control sales-summary-readonly customer-payment-balance customer-payment-current-balance" role="textbox">৳ {formatReportMoney(currentDue)}</div>
              </div>
              <label className="product-form-field" htmlFor="customer-payment-method">
                <span className="product-field-label">আদায়ের মাধ্যম</span>
                <SearchableSelect
                  id="customer-payment-method"
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  options={[
                    { value: "cash", label: "By Cash · নগদ" },
                    { value: "bank", label: "By Bank · ব্যাংক" },
                  ]}
                  placeholder="আদায়ের মাধ্যম নির্বাচন করুন"
                  value={paymentMethod}
                />
              </label>
              {paymentMethod === "bank" ? (
                <label className="product-form-field" htmlFor="customer-payment-bank">
                  <span className="product-field-label">ব্যাংক হিসাব</span>
                  {loadingBanks ? (
                    <span className="product-field-control">ব্যাংক হিসাব লোড হচ্ছে...</span>
                  ) : (
                    <SearchableSelect
                      id="customer-payment-bank"
                      onChange={(event) => setBankAccountId(event.target.value)}
                      options={[
                        { value: "", label: "ব্যাংক হিসাব নির্বাচন করুন" },
                        ...bankAccounts.map((account) => ({
                          value: account.id,
                          label: `${account.bank_name} · ${account.account_name}${account.account_number ? ` · ${account.account_number}` : ""}`,
                        })),
                      ]}
                      placeholder="ব্যাংক বা হিসাবের নাম লিখে খুঁজুন"
                      required
                      value={bankAccountId}
                    />
                  )}
                  {!loadingBanks && bankAccounts.length === 0 ? <small>ব্যাংক পেমেন্টের আগে ব্যাংক সেটআপ করুন।</small> : null}
                </label>
              ) : null}
            </div>
            <label className="product-form-field stock-entry-notes" htmlFor="customer-payment-note">
              <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
              <textarea className="product-field-control customer-address-control" id="customer-payment-note" maxLength={500} onChange={(event) => setNote(event.target.value)} rows={2} value={note} />
            </label>
            <footer className="product-form-actions purchase-form-actions">
              <strong>আদায়: ৳ {formatReportMoney(numericPayment || 0)}</strong>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || savedPaymentId !== null || !selectedCustomer || previousDue <= 0 || (paymentMethod === "bank" && (loadingBanks || bankAccounts.length === 0))} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : savedPaymentId !== null ? "আদায় সংরক্ষিত" : "আদায় সংরক্ষণ"}
                </button>
              </div>
            </footer>
            {savedPaymentId !== null ? (
              <p className="user-management-note">
                আদায় সংরক্ষিত হয়েছে। রসিদ লোড না হলে{" "}
                <button className="user-action-button" onClick={() => openPaymentMemo(savedPaymentId)} type="button">রসিদ আবার খুলুন</button>।
              </p>
            ) : null}
          </form>
        )}
      </section>
    </div>
  );
}

function CustomerRefundForm({ token, shopId, shop, onClose, onDataChanged, showToast }) {
  const [customers, setCustomers] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [note, setNote] = useState("");
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedRefundId, setSavedRefundId] = useState(null);
  const [refundReceipt, setRefundReceipt] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest("/customer-refunds/options.php", { token, shopId })
      .then((response) => {
        if (active) setCustomers(response.data.customers);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingCustomers(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (paymentMethod !== "bank") {
      setBankAccountId("");
      return undefined;
    }
    let active = true;
    setLoadingBanks(true);
    apiRequest("/banks/list.php", { token, shopId })
      .then((response) => {
        if (active) setBankAccounts(response.data.accounts);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });
    return () => {
      active = false;
    };
  }, [paymentMethod, token, shopId, showToast]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === String(customerId));
  const availableCredit = Math.max(0, Math.abs(Number(selectedCustomer?.current_balance || 0)));
  const numericRefund = Number(refundAmount);
  const remainingCredit = Math.max(0, availableCredit - (Number.isFinite(numericRefund) ? numericRefund : 0));

  async function openRefundReceipt(refundId) {
    try {
      const response = await apiRequest(
        `/customer-refunds/receipt.php?id=${encodeURIComponent(refundId)}`,
        { token, shopId },
      );
      setRefundReceipt(response.data.refund);
    } catch (error) {
      showToast("error", `রিফান্ড সংরক্ষিত হয়েছে, কিন্তু রসিদ লোড করা যায়নি: ${error.message}`);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedCustomer) {
      showToast("error", "ফেরতযোগ্য ক্রেডিট থাকা কাস্টমার নির্বাচন করুন।");
      return;
    }
    if (!Number.isFinite(numericRefund) || numericRefund <= 0 || numericRefund > availableCredit) {
      showToast("error", "ফেরতের পরিমাণ শূন্যের বেশি এবং কাস্টমারের ফেরতযোগ্য ক্রেডিটের মধ্যে হতে হবে।");
      return;
    }
    if (paymentMethod === "bank" && !bankAccountId) {
      showToast("error", "ব্যাংক হিসাব নির্বাচন করুন।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/customer-refunds/create.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          customer_id: customerId,
          refund_amount: refundAmount,
          payment_method: paymentMethod,
          bank_account_id: paymentMethod === "bank" ? bankAccountId : null,
          note,
        }),
      });
      const refundId = response.data.refund.id;
      setSavedRefundId(refundId);
      showToast("success", `${response.message} বর্তমান ব্যালেন্স: ৳ ${formatReportMoney(response.data.refund.current_balance)}।`);
      onDataChanged();
      await openRefundReceipt(refundId);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  if (refundReceipt) {
    return <ActivityReceiptMemo onClose={onClose} receipt={refundReceipt} shop={shop} type="customer_refund" />;
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="customer-refund-title" aria-modal="true" className="product-modal stock-entry-modal readable-operation-modal customer-refund-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="customer-refund-title">কাস্টমারকে টাকা ফেরত</h2><p>কাস্টমারের জমা/ক্রেডিট থেকে নগদ বা ব্যাংকে টাকা ফেরত দিন।</p></div>
          <button aria-label="কাস্টমার রিফান্ড ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loadingCustomers ? (
          <div className="user-list-empty"><span className="button-spinner" /> ফেরতযোগ্য ক্রেডিট থাকা কাস্টমারের তালিকা লোড হচ্ছে...</div>
        ) : customers.length === 0 ? (
          <div className="user-list-empty">ফেরতযোগ্য ক্রেডিট থাকা কোনো কাস্টমার নেই।</div>
        ) : (
          <form className="product-form customer-refund-form" onSubmit={handleSubmit}>
            <div className="customer-refund-intro">
              <span className="customer-refund-intro-icon"><RotateCcw size={19} /></span>
              <div><strong>কাস্টমারের জমা/ক্রেডিট ফেরত দিন</strong><small>ফেরতের অঙ্ক কাস্টমারের ফেরতযোগ্য ক্রেডিটের বেশি হতে পারবে না।</small></div>
            </div>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="customer-refund-customer">
                <span className="product-field-label">কাস্টমার</span>
                <SearchableSelect
                  id="customer-refund-customer"
                  onChange={(event) => {
                    const nextCustomer = customers.find((customer) => String(customer.id) === event.target.value);
                    setCustomerId(event.target.value);
                    setRefundAmount(nextCustomer ? Math.abs(Number(nextCustomer.current_balance)).toFixed(2) : "");
                  }}
                  options={[
                    { value: "", label: "কাস্টমার নির্বাচন করুন" },
                    ...customers.map((customer) => ({
                      value: customer.id,
                      label: `${customer.customer_name}${customer.mobile_number ? ` · ${customer.mobile_number}` : ""}`,
                    })),
                  ]}
                  placeholder="নাম বা মোবাইল দিয়ে খুঁজুন"
                  required
                  value={customerId}
                />
              </label>
              <div className="product-form-field">
                <span className="product-field-label">ফেরতযোগ্য ক্রেডিট</span>
                <div className="product-field-control sales-summary-readonly customer-refund-balance">৳ {formatReportMoney(availableCredit)}</div>
              </div>
              <label className="product-form-field" htmlFor="customer-refund-amount">
                <span className="product-field-label">ফেরত দেওয়ার পরিমাণ (৳)</span>
                <input
                  autoComplete="off"
                  className="product-field-control customer-refund-amount"
                  id="customer-refund-amount"
                  inputMode="decimal"
                  maxLength={13}
                  onChange={(event) => setRefundAmount(normalizeBengaliDigits(event.target.value))}
                  pattern={BENGALI_AMOUNT_PATTERN}
                  required
                  type="text"
                  value={formatBengaliDigits(refundAmount)}
                />
                {numericRefund > availableCredit ? <small className="customer-refund-amount-warning">ফেরতের অঙ্ক ফেরতযোগ্য ক্রেডিটের চেয়ে বেশি।</small> : null}
              </label>
              <div className="product-form-field">
                <span className="product-field-label">ফেরতের পর অবশিষ্ট ক্রেডিট</span>
                <div className="product-field-control sales-summary-readonly customer-refund-balance customer-refund-remaining">৳ {formatReportMoney(remainingCredit)}</div>
              </div>
              <label className="product-form-field" htmlFor="customer-refund-method">
                <span className="product-field-label">টাকা ফেরতের মাধ্যম</span>
                <SearchableSelect
                  id="customer-refund-method"
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  options={[
                    { value: "cash", label: "By Cash · নগদ" },
                    { value: "bank", label: "By Bank · ব্যাংক" },
                  ]}
                  placeholder="ফেরতের মাধ্যম নির্বাচন করুন"
                  value={paymentMethod}
                />
              </label>
              {paymentMethod === "bank" ? (
                <label className="product-form-field" htmlFor="customer-refund-bank">
                  <span className="product-field-label">ব্যাংক হিসাব</span>
                  {loadingBanks ? (
                    <span className="product-field-control">ব্যাংক হিসাব লোড হচ্ছে...</span>
                  ) : (
                    <SearchableSelect
                      id="customer-refund-bank"
                      onChange={(event) => setBankAccountId(event.target.value)}
                      options={[
                        { value: "", label: "ব্যাংক হিসাব নির্বাচন করুন" },
                        ...bankAccounts.map((account) => ({
                          value: account.id,
                          label: `${account.bank_name} · ${account.account_name}${account.account_number ? ` · ${account.account_number}` : ""}`,
                        })),
                      ]}
                      placeholder="ব্যাংক বা হিসাবের নাম লিখে খুঁজুন"
                      required
                      value={bankAccountId}
                    />
                  )}
                  {!loadingBanks && bankAccounts.length === 0 ? <small>ব্যাংক ফেরতের আগে ব্যাংক সেটআপ করুন।</small> : null}
                </label>
              ) : null}
            </div>
            <label className="product-form-field stock-entry-notes" htmlFor="customer-refund-note">
              <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
              <textarea className="product-field-control customer-address-control" id="customer-refund-note" maxLength={500} onChange={(event) => setNote(event.target.value)} rows={2} value={note} />
            </label>
            <footer className="product-form-actions purchase-form-actions">
              <strong>ফেরত: ৳ {formatReportMoney(Number.isFinite(numericRefund) ? numericRefund : 0)}</strong>
              <div>
                <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || savedRefundId !== null || !selectedCustomer || numericRefund <= 0 || numericRefund > availableCredit || (paymentMethod === "bank" && (loadingBanks || bankAccounts.length === 0))} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : savedRefundId !== null ? "রিফান্ড সংরক্ষিত" : "টাকা ফেরত সংরক্ষণ"}
                </button>
              </div>
            </footer>
            {savedRefundId !== null ? (
              <p className="user-management-note">
                রিফান্ড সংরক্ষিত হয়েছে। রসিদ লোড না হলে{" "}
                <button className="user-action-button" onClick={() => openRefundReceipt(savedRefundId)} type="button">রসিদ আবার খুলুন</button>।
              </p>
            ) : null}
          </form>
        )}
      </section>
    </div>
  );
}

function DamageStockForm({ token, shopId, onClose, onDataChanged, showToast }) {
  const [products, setProducts] = useState([]);
  const [values, setValues] = useState({
    product_id: "",
    product_search: "",
    quantity: "",
    adjustment_date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    notes: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/products/list.php", { token, shopId })
      .then((response) => {
        if (active) setProducts(response.data.products);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  function updateProductSearch(productId) {
    const product = products.find((entry) => String(entry.id) === String(productId));
    setValues((current) => ({
      ...current,
      product_id: product ? String(product.id) : "",
    }));
  }

  const selectedProduct = products.find((product) => product.id === Number(values.product_id));

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.product_id || !values.quantity || Number(values.quantity) <= 0) {
      showToast("error", "ড্যামেজ হওয়া পণ্য ও পরিমাণ দিন।");
      return;
    }
    if (Number(values.quantity) > Number(selectedProduct?.current_stock || 0)) {
      showToast("error", "ড্যামেজের পরিমাণ বর্তমান স্টকের চেয়ে বেশি হতে পারবে না।");
      return;
    }
    setSaving(true);
    try {
      const response = await apiRequest("/stock/damage.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify(values),
      });
      showToast("success", response.message);
      onDataChanged();
      onClose();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="damage-stock-title" aria-modal="true" className="product-modal stock-entry-modal readable-operation-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Package size={22} /></span>
          <div><h2 id="damage-stock-title">ড্যামেজ স্টক এন্ট্রি</h2><p>নষ্ট পণ্য স্টক থেকে বাদ দিয়ে রিপোর্টে সংরক্ষণ করুন।</p></div>
          <button aria-label="ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loading ? <div className="user-list-empty"><span className="button-spinner" /> পণ্যের তালিকা লোড হচ্ছে...</div> : (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="sales-form-grid">
              <label className="product-form-field" htmlFor="damage-product">
                <span className="product-field-label">পণ্য খুঁজুন</span>
                <SearchableSelect
                  ariaLabel="ড্যামেজ হওয়া পণ্য নির্বাচন"
                  className="product-field-control product-select-control"
                  id="damage-product"
                  name="product_id"
                  highlightMatch
                  onChange={(event) => updateProductSearch(event.target.value)}
                  options={products.map((product) => ({
                    value: product.id,
                    label: `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ` · #${product.id}`}`,
                  }))}
                  placeholder="নাম বা কোড লিখুন"
                  required
                  value={values.product_id}
                />
                {selectedProduct ? <small>বর্তমান স্টক: {selectedProduct.current_stock} {selectedProduct.unit || ""}</small> : null}
              </label>
              <label className="product-form-field" htmlFor="damage-quantity"><span className="product-field-label">ড্যামেজ পরিমাণ</span><input autoComplete="off" className="product-field-control" id="damage-quantity" inputMode="decimal" maxLength={13} onChange={(event) => setValues((current) => ({ ...current, quantity: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(values.quantity)} /></label>
              <label className="product-form-field" htmlFor="damage-date"><span className="product-field-label">তারিখ</span><input className="product-field-control" id="damage-date" max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} onChange={(event) => setValues((current) => ({ ...current, adjustment_date: event.target.value }))} required type="date" value={values.adjustment_date} /></label>
            </div>
            <label className="product-form-field stock-entry-notes" htmlFor="damage-notes"><span className="product-field-label">কারণ/নোট <span className="optional-label">ঐচ্ছিক</span></span><textarea className="product-field-control customer-address-control" id="damage-notes" maxLength={500} onChange={(event) => setValues((current) => ({ ...current, notes: event.target.value }))} rows={2} value={values.notes} /></label>
            <footer className="product-form-actions purchase-form-actions"><button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button><button className="product-save-button" disabled={saving || !products.length} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />}{saving ? "সংরক্ষণ হচ্ছে..." : "ড্যামেজ স্টক সংরক্ষণ"}</button></footer>
          </form>
        )}
      </section>
    </div>
  );
}

function StockCorrectionForm({ token, shopId, onClose, onDataChanged, showToast }) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [products, setProducts] = useState([]);
  const [values, setValues] = useState({
    product_id: "",
    adjustment_type: "correction_in",
    quantity: "",
    unit_cost: "",
    adjustment_date: today,
    notes: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/products/list.php", { token, shopId })
      .then((response) => {
        if (active) setProducts(response.data.products);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  const selectedProduct = products.find((product) => product.id === Number(values.product_id));
  const addingStock = values.adjustment_type === "correction_in";

  function selectProduct(productId) {
    const product = products.find((entry) => String(entry.id) === String(productId));
    setValues((current) => ({
      ...current,
      product_id: product ? String(product.id) : "",
      unit_cost: product?.purchase_price || "",
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!values.product_id || !values.quantity || Number(values.quantity) <= 0 || !values.notes.trim()) {
      showToast("error", "পণ্য, সমন্বয়ের পরিমাণ এবং কারণ পূরণ করুন।");
      return;
    }
    if (!addingStock && Number(values.quantity) > Number(selectedProduct?.current_stock || 0)) {
      showToast("error", "কমাতে চাওয়া পরিমাণ বর্তমান দোকান স্টকের চেয়ে বেশি।");
      return;
    }
    if (addingStock && (values.unit_cost.trim() === "" || Number(values.unit_cost) < 0)) {
      showToast("error", "বাড়তি স্টকের প্রতি ইউনিট ক্রয়মূল্য লিখুন।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/stock/adjust.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify(values),
      });
      showToast("success", response.message);
      onDataChanged();
      onClose();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="stock-correction-title" aria-modal="true" className="product-modal stock-entry-modal readable-operation-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><PackagePlus size={22} /></span>
          <div><h2 id="stock-correction-title">স্টক সমন্বয়</h2><p>ভুল opening/current stock ঠিক করতে যতটুকু পার্থক্য, শুধু সেটুকু এন্ট্রি করুন।</p></div>
          <button aria-label="ফর্ম বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loading ? <div className="user-list-empty"><span className="button-spinner" /> পণ্যের তালিকা লোড হচ্ছে...</div> : (
          <form className="product-form" onSubmit={handleSubmit}>
            <div className="sales-form-grid">
              <label className="product-form-field">
                <span className="product-field-label">সমন্বয়ের ধরন</span>
                <select className="product-field-control" onChange={(event) => setValues((current) => ({ ...current, adjustment_type: event.target.value }))} value={values.adjustment_type}>
                  <option value="correction_in">স্টক বাড়ান</option>
                  <option value="correction_out">স্টক কমান</option>
                </select>
              </label>
              <label className="product-form-field">
                <span className="product-field-label">পণ্য খুঁজুন</span>
                <SearchableSelect
                  ariaLabel="স্টক সমন্বয়ের পণ্য নির্বাচন"
                  className="product-field-control product-select-control"
                  id="stock-correction-product"
                  name="product_id"
                  highlightMatch
                  onChange={(event) => selectProduct(event.target.value)}
                  options={products.map((product) => ({
                    value: product.id,
                    label: `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ` · #${product.id}`}`,
                  }))}
                  placeholder="নাম বা কোড লিখুন"
                  required
                  value={values.product_id}
                />
                {selectedProduct ? <small>বর্তমান দোকান স্টক: {selectedProduct.current_stock} {selectedProduct.unit || ""}</small> : null}
              </label>
              <label className="product-form-field">
                <span className="product-field-label">{addingStock ? "যে পরিমাণ যোগ হবে" : "যে পরিমাণ বাদ যাবে"}</span>
                <input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setValues((current) => ({ ...current, quantity: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(values.quantity)} />
              </label>
              {addingStock ? (
                <label className="product-form-field">
                  <span className="product-field-label">প্রতি ইউনিট ক্রয়মূল্য (৳)</span>
                  <input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setValues((current) => ({ ...current, unit_cost: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_AMOUNT_PATTERN} required type="text" value={formatBengaliDigits(values.unit_cost)} />
                </label>
              ) : null}
              <label className="product-form-field">
                <span className="product-field-label">সমন্বয়ের তারিখ</span>
                <input className="product-field-control" max={today} onChange={(event) => setValues((current) => ({ ...current, adjustment_date: event.target.value }))} required type="date" value={values.adjustment_date} />
              </label>
            </div>
            <label className="product-form-field stock-entry-notes">
              <span className="product-field-label">কেন সমন্বয় করছেন</span>
              <textarea className="product-field-control customer-address-control" maxLength={500} onChange={(event) => setValues((current) => ({ ...current, notes: event.target.value }))} required rows={2} value={values.notes} />
            </label>
            <p className="user-management-note product-stock-note">উদাহরণ: ভুল opening stock ১০০, সঠিক ৮০ হলে “স্টক কমান” দিয়ে ২০ লিখুন—১০০ নয়। এন্ট্রিটি ক্রয়/বিক্রয় না হয়ে সমন্বয় হিসেবে রিপোর্টে থাকবে।</p>
            <footer className="product-form-actions purchase-form-actions">
              <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
              <button className="product-save-button" disabled={saving || !products.length} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />}{saving ? "সংরক্ষণ হচ্ছে..." : "সমন্বয় সংরক্ষণ"}</button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function WarehouseTransferPanel({ token, shopId, onClose, onSaved, showToast }) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [stockItems, setStockItems] = useState([]);
  const [items, setItems] = useState([{ product_id: "", quantity: "" }]);
  const [transferDate, setTransferDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingStock, setLoadingStock] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/warehouses/list.php", { token, shopId })
      .then((response) => {
        if (!active) return;
        const available = response.data.warehouses;
        setWarehouses(available);
        setWarehouseId(available[0] ? String(available[0].id) : "");
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (!warehouseId) {
      setStockItems([]);
      return undefined;
    }
    let active = true;
    setLoadingStock(true);
    apiRequest(`/warehouses/stock.php?${new URLSearchParams({ warehouse_id: warehouseId })}`, { token, shopId })
      .then((response) => {
        if (active) setStockItems(response.data.items);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingStock(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast, warehouseId]);

  function updateItem(index, key, value) {
    setItems((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, [key]: key === "quantity" ? normalizeBengaliDigits(value) : value }
        : item
    )));
  }

  async function submitTransfer(event) {
    event.preventDefault();
    if (!warehouseId) {
      showToast("error", "যে গুদাম থেকে স্টক নেবেন সেটি নির্বাচন করুন।");
      return;
    }
    if (items.some((item) => !item.product_id || !item.quantity || Number(item.quantity) <= 0)) {
      showToast("error", "প্রতিটি সারিতে পণ্য এবং শূন্যের বেশি পরিমাণ দিন।");
      return;
    }
    const productIds = items.map((item) => String(item.product_id));
    if (new Set(productIds).size !== productIds.length) {
      showToast("error", "একই পণ্য একাধিক সারিতে আছে; একটি সারিতে পরিমাণ একত্র করুন।");
      return;
    }
    const exceedsStock = items.some((item) => {
      const available = stockItems.find((stockItem) => String(stockItem.product_id) === String(item.product_id));
      return !available || Number(item.quantity) > Number(available.quantity);
    });
    if (exceedsStock) {
      showToast("error", "স্থানান্তরের পরিমাণ নির্বাচিত গুদামের স্টকের চেয়ে বেশি হতে পারবে না।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/warehouses/transfer.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          warehouse_id: Number(warehouseId),
          transfer_date: transferDate,
          notes,
          items: items.map(({ product_id, quantity }) => ({ product_id, quantity })),
        }),
      });
      showToast("success", response.message);
      onSaved();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const productOptions = stockItems.map((item) => ({
    value: item.product_id,
    label: `${item.product_name}${item.product_code ? ` · ${item.product_code}` : ""} · স্টক ${item.quantity}${item.unit ? ` ${item.unit}` : ""}`,
  }));

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="warehouse-transfer-title" aria-modal="true" className="product-modal warehouse-transfer-modal stock-transfer-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Truck size={22} /></span>
          <div><h2 id="warehouse-transfer-title">গুদাম থেকে দোকানে স্টক</h2><p>গুদামের FIFO ক্রয়ব্যাচ ও ক্রয়দর অক্ষত রেখে দোকানে স্থানান্তর করুন।</p></div>
          <button aria-label="স্টক স্থানান্তর বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loading ? (
          <div className="user-list-empty"><span className="button-spinner" /> গুদামের তালিকা লোড হচ্ছে...</div>
        ) : warehouses.length === 0 ? (
          <div className="user-list-empty">গুদাম সেটআপ করা নেই। আগে সেটআপ থেকে গুদাম যোগ করুন।</div>
        ) : (
          <form className="warehouse-transfer-form" onSubmit={submitTransfer}>
            <div className="warehouse-transfer-fields">
              <label className="product-form-field">
                <span className="product-field-label">যে গুদাম থেকে নেওয়া হবে</span>
                <SearchableSelect
                  ariaLabel="যে গুদাম থেকে নেওয়া হবে"
                  onChange={(event) => {
                    setWarehouseId(event.target.value);
                    setItems([{ product_id: "", quantity: "" }]);
                  }}
                  options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.warehouse_name }))}
                  placeholder="গুদামের নাম লিখে খুঁজুন"
                  value={warehouseId}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">স্থানান্তরের তারিখ</span>
                <input className="product-field-control" max={today} onChange={(event) => setTransferDate(event.target.value)} required type="date" value={transferDate} />
              </label>
            </div>
            {loadingStock ? (
              <div className="user-list-empty"><span className="button-spinner" /> গুদামের পণ্য লোড হচ্ছে...</div>
            ) : stockItems.length === 0 ? (
              <div className="user-list-empty">নির্বাচিত গুদামে স্থানান্তরের জন্য কোনো স্টক নেই।</div>
            ) : (
              <>
                <div className="warehouse-transfer-items">
                  {items.map((item, index) => {
                    const selectedItem = stockItems.find((stockItem) => String(stockItem.product_id) === String(item.product_id));
                    return (
                      <div className="warehouse-transfer-row" key={index}>
                        <SearchableReportSelect
                          label={`পণ্য ${index + 1}`}
                          highlightMatch
                          onChange={(value) => updateItem(index, "product_id", value)}
                          options={productOptions}
                          placeholder="পণ্যের নাম বা কোড খুঁজুন"
                          value={item.product_id}
                        />
                        <label className="product-form-field">
                          <span className="product-field-label">পরিমাণ{selectedItem ? ` · স্টক ${selectedItem.quantity} ${selectedItem.unit || ""}` : ""}</span>
                          <input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => updateItem(index, "quantity", event.target.value)} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(item.quantity)} />
                        </label>
                        <button aria-label={`পণ্য ${index + 1} বাদ দিন`} className="user-action-button warehouse-transfer-remove" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} type="button"><X size={16} /></button>
                      </div>
                    );
                  })}
                </div>
                <button className="user-action-button warehouse-transfer-add" onClick={() => setItems((current) => [...current, { product_id: "", quantity: "" }])} type="button"><Plus size={16} /> আরেকটি পণ্য যোগ করুন</button>
                <label className="product-form-field warehouse-transfer-notes">
                  <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
                  <textarea className="product-field-control customer-address-control" maxLength={500} onChange={(event) => setNotes(event.target.value)} rows={2} value={notes} />
                </label>
              </>
            )}
            <footer className="product-form-actions purchase-form-actions">
              <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
              <button className="product-save-button" disabled={saving || loadingStock || !stockItems.length} type="submit">{saving ? <span className="button-spinner" /> : <Truck size={17} />}{saving ? "স্থানান্তর হচ্ছে..." : "দোকানে স্থানান্তর করুন"}</button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function ShopStockTransferPanel({ token, shopId, shop, shops, onClose, onSaved, showToast }) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const otherShops = shops.filter((entry) => Number(entry.id) !== Number(shopId));
  const [destinationShopId, setDestinationShopId] = useState(
    otherShops[0] ? String(otherShops[0].id) : "",
  );
  const [sourceItems, setSourceItems] = useState([]);
  const [destinationProducts, setDestinationProducts] = useState([]);
  const [items, setItems] = useState([{ product_id: "", quantity: "" }]);
  const [transferDate, setTransferDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [loadingSource, setLoadingSource] = useState(true);
  const [loadingDestination, setLoadingDestination] = useState(false);
  const [sourceLoadError, setSourceLoadError] = useState("");
  const [destinationLoadError, setDestinationLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingSource(true);
    setSourceLoadError("");
    apiRequest("/products/list.php?stock_source=shop", { token, shopId })
      .then((response) => {
        if (active) setSourceItems(response.data.products);
      })
      .catch((error) => {
        if (active) {
          setSourceLoadError(error.message);
          showToast("error", error.message);
        }
      })
      .finally(() => {
        if (active) setLoadingSource(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (!otherShops.some((entry) => String(entry.id) === destinationShopId)) {
      setDestinationShopId(otherShops[0] ? String(otherShops[0].id) : "");
    }
  }, [destinationShopId, shops, shopId]);

  useEffect(() => {
    if (!destinationShopId) {
      setDestinationProducts([]);
      return undefined;
    }
    let active = true;
    setLoadingDestination(true);
    setDestinationLoadError("");
    setDestinationProducts([]);
    apiRequest("/products/list.php", { token, shopId: destinationShopId })
      .then((response) => {
        if (active) setDestinationProducts(response.data.products);
      })
      .catch((error) => {
        if (active) {
          setDestinationLoadError(error.message);
          showToast("error", error.message);
        }
      })
      .finally(() => {
        if (active) setLoadingDestination(false);
      });
    return () => {
      active = false;
    };
  }, [token, destinationShopId, showToast]);

  function matchingDestinationProduct(sourceProduct) {
    const sourceCode = String(sourceProduct.product_code || "").trim();
    return destinationProducts.find((product) => {
      if (sourceCode) {
        return String(product.product_code || "").trim().toLocaleLowerCase()
          === sourceCode.toLocaleLowerCase();
      }
      return String(product.product_name || "").trim().toLocaleLowerCase()
          === String(sourceProduct.product_name || "").trim().toLocaleLowerCase()
        && String(product.brand || "").trim().toLocaleLowerCase()
          === String(sourceProduct.brand || "").trim().toLocaleLowerCase()
        && String(product.unit || "").trim().toLocaleLowerCase()
          === String(sourceProduct.unit || "").trim().toLocaleLowerCase();
    });
  }

  function updateItem(index, key, value) {
    setItems((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, [key]: key === "quantity" ? normalizeBengaliDigits(value) : value }
        : item
    )));
  }

  async function submitTransfer(event) {
    event.preventDefault();
    if (!destinationShopId || destinationShopId === String(shopId)) {
      showToast("error", "অন্য একটি গন্তব্য দোকান নির্বাচন করুন।");
      return;
    }
    if (items.some((item) => !item.product_id || !item.quantity || Number(item.quantity) <= 0)) {
      showToast("error", "প্রতিটি সারিতে পণ্য এবং শূন্যের বেশি পরিমাণ দিন।");
      return;
    }
    const productIds = items.map((item) => String(item.product_id));
    if (new Set(productIds).size !== productIds.length) {
      showToast("error", "একই পণ্য একাধিক সারিতে আছে; একটি সারিতে পরিমাণ একত্র করুন।");
      return;
    }
    if (loadingDestination) {
      showToast("error", "গন্তব্য দোকানের পণ্য তালিকা লোড হওয়া পর্যন্ত অপেক্ষা করুন।");
      return;
    }
    if (destinationLoadError) {
      showToast("error", destinationLoadError);
      return;
    }
    const missingDestinationProduct = items.find((item) => {
      const sourceProduct = sourceItems.find((product) => String(product.id) === String(item.product_id));
      return !sourceProduct || !matchingDestinationProduct(sourceProduct);
    });
    if (missingDestinationProduct) {
      const sourceProduct = sourceItems.find((product) => String(product.id) === String(missingDestinationProduct.product_id));
      showToast("error", `${sourceProduct?.product_name || "নির্বাচিত পণ্য"} গন্তব্য দোকানে সেটআপ করা নেই। আগে সমতুল্য পণ্য সেটআপ করুন।`);
      return;
    }
    const exceedsStock = items.some((item) => {
      const product = sourceItems.find((entry) => String(entry.id) === String(item.product_id));
      return !product || Number(item.quantity) > Number(product.available_stock ?? product.current_stock);
    });
    if (exceedsStock) {
      showToast("error", "স্থানান্তরের পরিমাণ উৎস দোকানের স্টকের চেয়ে বেশি হতে পারবে না।");
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/shops/transfer-stock.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          destination_shop_id: Number(destinationShopId),
          transfer_date: transferDate,
          notes,
          items: items.map(({ product_id, quantity }) => ({ product_id, quantity })),
        }),
      });
      showToast("success", response.message);
      onSaved();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const productOptions = sourceItems.map((item) => {
    const matchingProduct = matchingDestinationProduct(item);
    const productCode = item.product_code ? ` · ${item.product_code}` : "";
    const availableStock = item.available_stock ?? item.current_stock;
    const stockDetails = ` · স্টক ${formatReceiptQuantity(availableStock)}${item.unit ? ` ${item.unit}` : ""}`;
    return {
      value: item.id,
      label: `${item.product_name}${productCode}${stockDetails}${loadingDestination ? "" : matchingProduct ? "" : " · গন্তব্যে সেটআপ নেই"}`,
    };
  });

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="shop-stock-transfer-title" aria-modal="true" className="product-modal warehouse-transfer-modal stock-transfer-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Store size={22} /></span>
          <div><h2 id="shop-stock-transfer-title">দোকান থেকে দোকানে স্টক</h2><p>উৎস দোকানের FIFO ক্রয়ব্যাচ ও ক্রয়দর অক্ষত রেখে অন্য দোকানে স্থানান্তর করুন।</p></div>
          <button aria-label="স্টক স্থানান্তর বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {otherShops.length === 0 ? (
          <div className="user-list-empty">স্টক স্থানান্তরের জন্য অন্য কোনো সক্রিয় দোকান নেই। আগে দোকান সেটআপ করুন।</div>
        ) : loadingSource ? (
          <div className="user-list-empty"><span className="button-spinner" /> উৎস দোকানের স্টক লোড হচ্ছে...</div>
        ) : sourceLoadError ? (
          <div className="user-list-empty" role="alert">{sourceLoadError}</div>
        ) : (
          <form className="warehouse-transfer-form" onSubmit={submitTransfer}>
            <div className="warehouse-transfer-fields">
              <div className="product-form-field">
                <span className="product-field-label">স্টক নেওয়া হবে</span>
                <div aria-readonly="true" className="product-field-control sales-summary-readonly shop-stock-transfer-source" role="textbox">{shop?.shop_name || "বর্তমান দোকান"}</div>
              </div>
              <label className="product-form-field">
                <span className="product-field-label">গন্তব্য দোকান</span>
                <SearchableSelect
                  ariaLabel="গন্তব্য দোকান নির্বাচন"
                  onChange={(event) => {
                    setDestinationShopId(event.target.value);
                    setItems([{ product_id: "", quantity: "" }]);
                  }}
                  options={otherShops.map((entry) => ({ value: entry.id, label: entry.shop_name }))}
                  placeholder="দোকানের নাম লিখে খুঁজুন"
                  required
                  value={destinationShopId}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">স্থানান্তরের তারিখ</span>
                <input className="product-field-control" max={today} onChange={(event) => setTransferDate(event.target.value)} required type="date" value={transferDate} />
              </label>
            </div>
            {loadingDestination ? (
              <div className="user-list-empty"><span className="button-spinner" /> গন্তব্য দোকানের পণ্য লোড হচ্ছে...</div>
            ) : destinationLoadError ? (
              <div className="user-list-empty" role="alert">{destinationLoadError}</div>
            ) : sourceItems.length === 0 ? (
              <div className="user-list-empty">উৎস দোকানে স্থানান্তরের জন্য কোনো স্টক নেই।</div>
            ) : (
              <>
                <p className="user-management-note shop-stock-transfer-note">গন্তব্য দোকানে একই পণ্য কোড, অথবা কোড না থাকলে একই নাম, ব্র্যান্ড ও ইউনিটের পণ্য আগে থেকে থাকতে হবে।</p>
                <div className="warehouse-transfer-items">
                  {items.map((item, index) => {
                    const selectedItem = sourceItems.find((source) => String(source.id) === String(item.product_id));
                    const matchingProduct = selectedItem ? matchingDestinationProduct(selectedItem) : null;
                    const availableStock = selectedItem?.available_stock ?? selectedItem?.current_stock;
                    return (
                      <div className="warehouse-transfer-row" key={index}>
                        <SearchableReportSelect
                          label={`পণ্য ${index + 1}`}
                          highlightMatch
                          onChange={(value) => updateItem(index, "product_id", value)}
                          options={productOptions}
                          placeholder="পণ্যের নাম বা কোড খুঁজুন"
                          value={item.product_id}
                        />
                        <label className="product-form-field">
                          <span className="product-field-label">পরিমাণ{selectedItem ? ` · স্টক ${formatReceiptQuantity(availableStock)} ${selectedItem.unit || ""}` : ""}</span>
                          <input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => updateItem(index, "quantity", event.target.value)} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(item.quantity)} />
                          {selectedItem && !matchingProduct ? <small>গন্তব্য দোকানে সমতুল্য পণ্য সেটআপ নেই।</small> : null}
                        </label>
                        <button aria-label={`পণ্য ${index + 1} বাদ দিন`} className="user-action-button warehouse-transfer-remove" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} type="button"><X size={16} /></button>
                      </div>
                    );
                  })}
                </div>
                <button className="user-action-button warehouse-transfer-add" onClick={() => setItems((current) => [...current, { product_id: "", quantity: "" }])} type="button"><Plus size={16} /> আরেকটি পণ্য যোগ করুন</button>
                <label className="product-form-field warehouse-transfer-notes">
                  <span className="product-field-label">নোট <span className="optional-label">ঐচ্ছিক</span></span>
                  <textarea className="product-field-control customer-address-control" maxLength={500} onChange={(event) => setNotes(event.target.value)} rows={2} value={notes} />
                </label>
              </>
            )}
            <footer className="product-form-actions purchase-form-actions">
              <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
              <button className="product-save-button" disabled={saving || loadingSource || loadingDestination || Boolean(sourceLoadError) || Boolean(destinationLoadError) || !sourceItems.length} type="submit">{saving ? <span className="button-spinner" /> : <Truck size={17} />}{saving ? "স্থানান্তর হচ্ছে..." : "দোকানে স্থানান্তর করুন"}</button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function WarehouseStockPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [productId, setProductId] = useState("");
  const [items, setItems] = useState([]);
  const [loadingWarehouses, setLoadingWarehouses] = useState(true);
  const [loadingStock, setLoadingStock] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/warehouses/list.php", { token, shopId })
      .then((response) => {
        if (!active) return;
        const available = response.data.warehouses;
        setWarehouses(available);
        setWarehouseId(available[0] ? String(available[0].id) : "");
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingWarehouses(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast]);

  useEffect(() => {
    if (!warehouseId) {
      setItems([]);
      return undefined;
    }
    let active = true;
    setLoadingStock(true);
    const query = new URLSearchParams({ warehouse_id: warehouseId });
    apiRequest(`/warehouses/stock.php?${query}`, { token, shopId })
      .then((response) => {
        if (active) setItems(response.data.items);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoadingStock(false);
      });
    return () => {
      active = false;
    };
  }, [token, shopId, showToast, warehouseId]);

  const visibleItems = productId
    ? items.filter((item) => String(item.product_id) === productId)
    : items;
  const selectedProduct = items.find((item) => String(item.product_id) === productId);
  const productOptions = items.map((item) => ({
    value: item.product_id,
    label: `${item.product_name}${item.product_code ? ` · ${item.product_code}` : ""}`,
  }));

  const formatQuantity = (value) => new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(Number(value) || 0);

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="warehouse-stock-title" aria-modal="true" className="product-modal warehouse-stock-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><Boxes size={22} /></span>
          <div><h2 id="warehouse-stock-title">গুদাম স্টক রিপোর্ট</h2><p>নির্বাচিত গুদামে থাকা পণ্যের মজুত দেখুন এবং প্রিন্ট করুন।</p></div>
          <button aria-label="গুদাম স্টক রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        {loadingWarehouses ? (
          <div className="user-list-empty"><span className="button-spinner" /> গুদামের তালিকা লোড হচ্ছে...</div>
        ) : warehouses.length === 0 ? (
          <div className="user-list-empty">গুদাম সেটআপ করা নেই। আগে সেটআপ থেকে গুদাম যোগ করুন।</div>
        ) : (
          <>
            <div className="warehouse-stock-filters">
              <label className="product-form-field" htmlFor="warehouse-stock-warehouse">
                <span className="product-field-label">গুদাম</span>
                <SearchableSelect
                  id="warehouse-stock-warehouse"
                  onChange={(event) => {
                    setWarehouseId(event.target.value);
                    setProductId("");
                  }}
                  options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.warehouse_name }))}
                  placeholder="গুদামের নাম লিখে খুঁজুন"
                  value={warehouseId}
                />
              </label>
              <SearchableReportSelect
                label="পণ্য খুঁজুন"
                onChange={setProductId}
                options={productOptions}
                placeholder="নাম বা কোড দিয়ে খুঁজুন"
                value={productId}
              />
            </div>
            <div className="warehouse-stock-toolbar">
              <strong className="warehouse-stock-count">মোট পণ্য: {formatQuantity(visibleItems.length)}</strong>
              <button className="warehouse-stock-print-button cashbook-print-button no-print" disabled={loadingStock || !items.length} onClick={() => window.print()} type="button"><Printer size={17} /> প্রিন্ট রিপোর্ট</button>
            </div>
            <div className="warehouse-stock-print-heading">
              <ShopPrintHeader shop={shop} />
              <span>গুদাম স্টক · {warehouses.find((warehouse) => String(warehouse.id) === warehouseId)?.warehouse_name || ""}{selectedProduct ? ` · ${selectedProduct.product_name}` : ""}</span>
            </div>
            <div className="warehouse-stock-table-wrap">
              {loadingStock ? (
                <div className="user-list-empty"><span className="button-spinner" /> গুদামের স্টক লোড হচ্ছে...</div>
              ) : visibleItems.length === 0 ? (
                <div className="user-list-empty">{productId ? "নির্বাচিত পণ্যের স্টক পাওয়া যায়নি।" : "এই গুদামে বর্তমানে কোনো পণ্য স্টক নেই।"}</div>
              ) : (
                <table className="warehouse-stock-table">
                  <thead><tr><th>ক্রম</th><th>পণ্যের নাম</th><th>কোড</th><th>স্টক</th><th>ইউনিট</th></tr></thead>
                  <tbody>{visibleItems.map((item, index) => (
                    <tr key={item.product_id}>
                      <td>{formatQuantity(index + 1)}</td>
                      <td>{item.product_name}</td>
                      <td>{item.product_code || "—"}</td>
                      <td>{formatQuantity(item.quantity)}</td>
                      <td>{item.unit || "—"}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </div>
            <ReportPrintFooter printedBy={printedBy} show={!loadingStock && items.length > 0} />
          </>
        )}
      </section>
    </div>
  );
}

function renderSearchMatch(label, search) {
  const text = String(label);
  const term = search.trim();
  if (!term) return text;

  const normalizedText = text.toLocaleLowerCase();
  const normalizedTerm = term.toLocaleLowerCase();
  const parts = [];
  let cursor = 0;
  let matchIndex = normalizedText.indexOf(normalizedTerm, cursor);

  while (matchIndex !== -1) {
    if (matchIndex > cursor) parts.push(text.slice(cursor, matchIndex));
    parts.push(
      <mark className="searchable-select-match" key={`${matchIndex}-${parts.length}`}>
        {text.slice(matchIndex, matchIndex + term.length)}
      </mark>,
    );
    cursor = matchIndex + term.length;
    matchIndex = normalizedText.indexOf(normalizedTerm, cursor);
  }

  if (!parts.length) return text;
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

function SearchableSelect({
  id,
  name,
  label,
  value,
  options,
  placeholder = "লিখে খুঁজুন",
  onChange,
  className = "product-field-control product-select-control",
  disabled = false,
  required = false,
  ariaLabel,
  portalOptions = false,
  highlightMatch = true,
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const inputRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [portalStyle, setPortalStyle] = useState(null);
  const selectedOption = value === "" || value === null
    ? null
    : options.find((option) => String(option.value) === String(value));
  const visibleOptions = options.filter((option) => (
    option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ));

  useLayoutEffect(() => {
    inputRef.current?.setCustomValidity(
      required && !selectedOption ? "তালিকা থেকে একটি বিকল্প নির্বাচন করুন।" : "",
    );
  }, [required, selectedOption]);

  useLayoutEffect(() => {
    if (!isOpen || !portalOptions) {
      setPortalStyle(null);
      return undefined;
    }

    function updatePortalPosition() {
      const input = inputRef.current;
      if (!input) return;
      const rect = input.getBoundingClientRect();
      const margin = 8;
      const gap = 3;
      const availableWidth = Math.max(0, window.innerWidth - margin * 2);
      const dropdownWidth = Math.min(Math.max(rect.width, 280), availableWidth);
      const left = Math.min(
        Math.max(rect.left, margin),
        window.innerWidth - dropdownWidth - margin,
      );
      const belowSpace = window.innerHeight - rect.bottom - margin;
      const aboveSpace = rect.top - margin;
      const openAbove = belowSpace < 180 && aboveSpace > belowSpace;
      const availableSpace = openAbove ? aboveSpace : belowSpace;
      const maxHeight = Math.max(100, Math.min(260, availableSpace - gap));

      setPortalStyle({
        position: "fixed",
        left: `${left}px`,
        width: `${dropdownWidth}px`,
        maxHeight: `${maxHeight}px`,
        top: openAbove ? "auto" : `${rect.bottom + gap}px`,
        bottom: openAbove ? `${window.innerHeight - rect.top + gap}px` : "auto",
      });
    }

    updatePortalPosition();
    window.addEventListener("resize", updatePortalPosition);
    document.addEventListener("scroll", updatePortalPosition, true);
    return () => {
      window.removeEventListener("resize", updatePortalPosition);
      document.removeEventListener("scroll", updatePortalPosition, true);
    };
  }, [isOpen, portalOptions]);

  function chooseOption(option) {
    onChange({ target: { name, value: String(option.value) } });
    setIsOpen(false);
    setSearch("");
  }

  function closeOptions() {
    setIsOpen(false);
    setSearch("");
    setActiveIndex(0);
  }

  return (
    <div className={`searchable-select${isOpen ? " searchable-select-open" : ""}`}>
      {label ? <label className="stock-report-select-label" htmlFor={controlId}>{label}</label> : null}
      <div className="searchable-select-control-wrap">
        <input
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-label={ariaLabel || label}
          aria-controls={isOpen ? `${controlId}-options` : undefined}
          aria-activedescendant={isOpen && visibleOptions[activeIndex]
            ? `${controlId}-option-${activeIndex}`
            : undefined}
          aria-required={required}
          autoComplete="off"
          className={`searchable-select-input ${className}`}
          disabled={disabled}
          id={controlId}
          onBlur={closeOptions}
          onChange={(event) => {
            setSearch(event.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onClick={() => setIsOpen(true)}
          onFocus={() => {
            setSearch("");
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeOptions();
            if (event.key === "ArrowDown" && isOpen && visibleOptions.length) {
              event.preventDefault();
              setActiveIndex((index) => Math.min(index + 1, visibleOptions.length - 1));
            }
            if (event.key === "ArrowUp" && isOpen && visibleOptions.length) {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            }
            if (event.key === "Enter" && isOpen && visibleOptions.length) {
              event.preventDefault();
              chooseOption(visibleOptions[activeIndex] || visibleOptions[0]);
            }
          }}
          placeholder={!isOpen && selectedOption ? "" : placeholder}
          ref={inputRef}
          role="combobox"
          required={required && !selectedOption}
          value={isOpen ? search : (selectedOption?.label || "")}
        />
        <span aria-hidden="true" className="searchable-select-arrow" />
      </div>
      {isOpen ? (() => {
        const optionsList = (
          <div
            className={`searchable-select-options${portalOptions ? " searchable-select-options-portal" : ""}`}
            id={`${controlId}-options`}
            role="listbox"
            style={portalOptions ? portalStyle || undefined : undefined}
          >
          {visibleOptions.map((option, index) => (
            <button
              aria-selected={String(value) === String(option.value)}
              className={`searchable-select-option${String(value) === String(option.value) ? " selected" : ""}${index === activeIndex ? " active" : ""}`}
              id={`${controlId}-option-${index}`}
              key={option.value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseOption(option)}
              role="option"
              type="button"
            >
              {highlightMatch ? renderSearchMatch(option.label, search) : option.label}
            </button>
          ))}
          {visibleOptions.length === 0 ? <span className="searchable-select-empty">কোনো মিল পাওয়া যায়নি</span> : null}
          </div>
        );
        return portalOptions && typeof document !== "undefined"
          ? createPortal(optionsList, document.body)
          : optionsList;
      })() : null}
    </div>
  );
}

function SearchableReportSelect({ label, value, options, placeholder, onChange, highlightMatch = true }) {
  return (
    <SearchableSelect
      ariaLabel={label}
      id={`stock-report-select-${label}`}
      label={label}
      onChange={(event) => onChange(event.target.value)}
      options={[{ value: "", label: "সব" }, ...options]}
      placeholder={placeholder}
      value={value}
      highlightMatch={highlightMatch}
    />
  );
}

function StockReportPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({ date_from: today, date_to: today, product_id: "", category: "", stock_status: "with_stock" });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/stock/report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const formatQuantity = (value) => numberFormatter.format(Number(value) || 0);

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="stock-report-title" aria-modal="true" className="product-modal stock-report-modal stock-inventory-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><FileText size={22} /></span>
          <div><h2 id="stock-report-title">স্টক রিপোর্ট</h2><p>তারিখ ও পণ্য অনুযায়ী মজুতের চলাচল দেখুন ও প্রিন্ট করুন।</p></div>
          <button aria-label="রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="stock-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <SearchableReportSelect
            label="পণ্য/কোড"
            onChange={(productId) => setFilters((current) => ({ ...current, product_id: productId }))}
            options={(report?.products || []).map((product) => ({
              value: product.product_id,
              label: `${product.product_name}${product.product_code ? ` · ${product.product_code}` : ""}`,
            }))}
            placeholder="পণ্য বা কোড খুঁজুন"
            value={filters.product_id}
            highlightMatch
          />
          <SearchableReportSelect
            label="ক্যাটাগরি"
            onChange={(category) => setFilters((current) => ({ ...current, category }))}
            options={(report?.categories || []).map((category) => ({ value: category, label: category }))}
            placeholder="ক্যাটাগরি খুঁজুন"
            value={filters.category}
          />
          <label>
            <span>স্টকের অবস্থা</span>
            <select
              className="product-field-control"
              onChange={(event) => setFilters((current) => ({ ...current, stock_status: event.target.value }))}
              value={filters.stock_status}
            >
              <option value="">সব পণ্য</option>
              <option value="with_stock">স্টক আছে</option>
              <option value="without_stock">স্টক নেই (০ বা কম)</option>
            </select>
          </label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>স্টক রিপোর্ট · {report?.date_from || filters.date_from} থেকে {report?.date_to || filters.date_to}</span>
        </div>
        <div className="stock-report-table-wrap">
          {loading && !report ? <div className="user-list-empty"><span className="button-spinner" /> স্টক রিপোর্ট তৈরি হচ্ছে...</div> : report?.rows.length ? (
            <table className="stock-report-table">
              <thead><tr><th>পণ্য</th><th>পূর্বের দিনের স্টক</th><th>নির্বাচিত সময়ে ক্রয়</th><th>গুদাম থেকে স্থানান্তর</th><th>নির্বাচিত সময়ে বিক্রয়</th><th>কাস্টমার ফেরত</th><th>সাপ্লায়ার ফেরত</th><th>ড্যামেজ</th><th>স্টক বাড়ানো</th><th>স্টক কমানো</th><th>বর্তমান ব্যালেন্স</th></tr></thead>
              <tbody>{report.rows.map((row) => (
                <tr key={row.product_id}>
                  <td><strong>{row.product_name}</strong><small>{[row.product_code, row.category].filter(Boolean).join(" · ") || "—"}</small></td>
                  <td>{formatQuantity(row.previous_day_stock)} {row.unit || ""}</td>
                  <td>{formatQuantity(row.today_purchase)}</td>
                  <td>{formatQuantity(row.today_transfer)}</td>
                  <td>{formatQuantity(row.today_sale)}</td>
                  <td>{formatQuantity(row.today_customer_return)}</td>
                  <td>{formatQuantity(row.today_supplier_return)}</td>
                  <td>{formatQuantity(row.today_damage)}</td>
                  <td>{formatQuantity(row.today_correction_in)}</td>
                  <td>{formatQuantity(row.today_correction_out)}</td>
                  <td><strong>{formatQuantity(row.balance)} {row.unit || ""}</strong></td>
                </tr>
              ))}</tbody>
              <tfoot><tr><th>মোট পণ্য: {report.rows.length}</th><td colSpan="10">রিপোর্ট তৈরির সময়: {new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short", numberingSystem: "latn" }).format(new Date())}</td></tr></tfoot>
            </table>
          ) : report ? <div className="user-list-empty">এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।</div> : null}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report)} />
      </section>
    </div>
  );
}

function StockTransferReportPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const today = localDateInputValue();
  const [filters, setFilters] = useState({
    date_from: localMonthStartInputValue(),
    date_to: today,
    transfer_type: "all",
    search: "",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(
        Object.entries(filters).filter(([, value]) => value !== ""),
      );
      const response = await apiRequest(`/stock/transfer-report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const formatQuantity = (value) => numberFormatter.format(Number(value) || 0);

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="stock-transfer-report-title" aria-modal="true" className="product-modal stock-report-modal stock-transfer-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Truck size={22} /></span>
          <div><h2 id="stock-transfer-report-title">স্টক ট্রান্সফার রিপোর্ট</h2><p>তারিখ অনুযায়ী কোন পণ্য কোথা থেকে কোথায় গেছে দেখুন ও প্রিন্ট করুন।</p></div>
          <button aria-label="রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="stock-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label>
            <span>ট্রান্সফারের ধরন</span>
            <select className="product-field-control" onChange={(event) => setFilters((current) => ({ ...current, transfer_type: event.target.value }))} value={filters.transfer_type}>
              <option value="all">সব ট্রান্সফার</option>
              <option value="warehouse">গুদাম থেকে দোকানে</option>
              <option value="shop">দোকান থেকে দোকানে</option>
            </select>
          </label>
          <label><span>পণ্য / কোড / নোট</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="খুঁজুন" type="search" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.rows.length} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>স্টক ট্রান্সফার রিপোর্ট · {report?.date_from || filters.date_from} থেকে {report?.date_to || filters.date_to}</span>
        </div>
        <div className="stock-report-table-wrap">
          {loading && !report ? <div className="user-list-empty"><span className="button-spinner" /> ট্রান্সফার রিপোর্ট তৈরি হচ্ছে...</div> : report?.rows.length ? (
            <>
              <table className="stock-report-table stock-transfer-report-table">
                <thead><tr><th>তারিখ</th><th>ধরন</th><th>পণ্য</th><th>কোথা থেকে</th><th>কোথায়</th><th>পরিমাণ</th><th>নোট</th></tr></thead>
                <tbody>{report.rows.map((row) => (
                  <tr key={`${row.transfer_type}-${row.transfer_id}-${row.transfer_item_id}`}>
                    <td>{formatBengaliReportDate(row.transfer_date)}</td>
                    <td>{row.transfer_type === "warehouse" ? "গুদাম → দোকান" : "দোকান → দোকান"}</td>
                    <td><strong>{row.product_name}</strong></td>
                    <td>{row.source_location}</td>
                    <td>{row.destination_location}</td>
                    <td><strong>{formatQuantity(row.quantity)} {row.unit || ""}</strong></td>
                    <td>{row.notes || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
              <div className="stock-transfer-report-total">মোট ট্রান্সফার পণ্য লাইন: {report.rows.length}</div>
            </>
          ) : report ? <div className="user-list-empty">এই তারিখসীমায় কোনো স্টক ট্রান্সফার পাওয়া যায়নি।</div> : null}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report)} />
      </section>
    </div>
  );
}

function CustomerPaymentsReportPanel({
  token,
  shopId,
  shop,
  printedBy,
  onClose,
  onChanged,
  showToast,
  isAdmin,
  initialDate = "",
}) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    date_from: initialDate || `${today.slice(0, 7)}-01`,
    date_to: initialDate || today,
    search: "",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [paymentReceipt, setPaymentReceipt] = useState(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(filters);
      const response = await apiRequest(`/customer-payments/report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  async function openPaymentMemo(payment) {
    setLoadingReceiptId(payment.id);
    try {
      const response = await apiRequest(
        `/customer-payments/receipt.php?id=${encodeURIComponent(payment.id)}`,
        { token, shopId },
      );
      setPaymentReceipt(response.data.payment);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function beginEdit(payment) {
    setEditingPayment(payment);
    setEditForm({
      payment_amount: String(payment.payment_amount),
      discount_amount: String(payment.discount_amount),
      payment_method: payment.payment_method,
      bank_account_id: payment.bank_account_id ? String(payment.bank_account_id) : "",
      note: payment.note || "",
    });
    setLoadingBanks(true);
    try {
      const response = await apiRequest("/banks/list.php", { token, shopId });
      setBankAccounts(response.data.accounts);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingBanks(false);
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    if (!editingPayment || !editForm) return;
    setSaving(true);
    try {
      const response = await apiRequest("/customer-payments/update.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ payment_id: editingPayment.id, ...editForm }),
      });
      showToast("success", response.message);
      setEditingPayment(null);
      setEditForm(null);
      await loadReport();
      onChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deletePayment(payment) {
    const label = `${payment.customer_name} · ৳${formatReportMoney(payment.payment_amount)}`;
    if (!window.confirm(`“${label}” বাকি আদায়টি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${payment.customer_name} বাকি আদায়`, showToast);
    if (!reason) return;
    setSaving(true);
    try {
      const response = await apiRequest("/customer-payments/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ payment_id: payment.id, reason }),
      });
      showToast("success", response.message);
      await loadReport();
      onChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const formatPaymentDate = (value) => new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${value}T00:00:00Z`));
  const bankOptions = [
    { value: "", label: "ব্যাংক হিসাব নির্বাচন করুন" },
    ...bankAccounts.map((account) => ({
      value: account.id,
      label: `${account.bank_name} · ${account.account_name}${account.account_number ? ` · ${account.account_number}` : ""}`,
    })),
  ];

  return (
    <div className={`product-modal-backdrop stock-report-backdrop${paymentReceipt ? " sales-report-receipt-open" : ""}`}>
      <section aria-labelledby="customer-payments-report-title" aria-modal="true" className="product-modal stock-report-modal customer-ledger-modal customer-payments-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="customer-payments-report-title">বাকি আদায় রিপোর্ট</h2><p>নির্বাচিত সময়ের আদায় ও বিশেষ ছাড় দেখুন। অ্যাকশন থেকে মেমো খুলুন; অ্যাডমিন সম্পাদনা বা ডিলিট করতে পারবেন।</p></div>
          <button aria-label="বাকি আদায় রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>কাস্টমার / মোবাইল / নোট</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="নাম, মোবাইল বা নোট দিয়ে খুঁজুন" type="search" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <Search size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.rows?.length} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading customer-ledger-print-heading">
          <ShopPrintHeader shop={shop} />
          <h2>বাকি আদায় রিপোর্ট</h2>
          {report ? <p>{formatPaymentDate(report.date_from)} — {formatPaymentDate(report.date_to)}</p> : null}
        </div>
        {report ? (
          <>
            <div className="cashbook-summary-grid customer-payments-report-summary">
              <article><span>মোট আদায়</span><strong>৳ {formatReportMoney(report.total_payments)}</strong></article>
              <article><span>মোট বিশেষ ছাড়</span><strong>৳ {formatReportMoney(report.total_discounts)}</strong></article>
              <article><span>মোট রেকর্ড</span><strong>{numberFormatter.format(report.total_count)}</strong></article>
            </div>
            {report.truncated ? <p className="user-management-note">অনেক রেকর্ড থাকায় প্রথম ৫,০০০টি দেখানো হয়েছে। ছোট তারিখসীমা বা অনুসন্ধান ব্যবহার করুন।</p> : null}
            <div className="stock-report-table-wrap customer-payments-report-wrap">
              <table className={`stock-report-table customer-payments-report-table customer-refunds-report-table customer-payments-report-with-actions${isAdmin ? " customer-payments-report-admin" : ""}`}>
                <thead><tr>
                  <th>ক্রমিক</th><th>তারিখ</th><th>কাস্টমার</th><th>আদায় (৳)</th>
                  <th>বিশেষ ছাড় (৳)</th><th>আদায়ের মাধ্যম</th><th>নোট</th><th>গ্রহণকারী</th>
                  <th className="no-print">অ্যাকশন</th>
                </tr></thead>
                <tbody>
                  {report.rows.length ? report.rows.map((payment, index) => (
                    <tr key={payment.id}>
                      <td>{numberFormatter.format(index + 1)}</td>
                      <td>{formatPaymentDate(payment.payment_date)}</td>
                      <td>{payment.customer_name}{payment.mobile_number ? <small>{payment.mobile_number}</small> : null}</td>
                      <td>{formatReportMoney(payment.payment_amount)}</td>
                      <td>{formatReportMoney(payment.discount_amount)}</td>
                      <td>{payment.payment_method === "bank" ? `${payment.bank_name || "ব্যাংক"} · ${payment.account_name || ""}` : "নগদ"}</td>
                      <td>{payment.note || "—"}</td>
                      <td>{payment.operator_name || "—"}</td>
                      <td className="no-print">
                        <details className="sales-report-action-menu">
                          <summary className="user-action-button" aria-label={`কাস্টমার আদায় #${payment.id} অ্যাকশন`}>
                            {loadingReceiptId === payment.id ? <span className="button-spinner" /> : <MoreHorizontal size={16} />}
                            অ্যাকশন
                          </summary>
                          <div className="sales-report-action-options">
                            <button disabled={saving || loadingReceiptId !== null} onClick={() => openPaymentMemo(payment)} type="button"><Printer size={14} /> মেমো</button>
                            {isAdmin ? <button disabled={saving || loadingReceiptId !== null} onClick={() => beginEdit(payment)} type="button"><Pencil size={14} /> এডিট</button> : null}
                            {isAdmin ? <button className="sales-report-delete-action" disabled={saving || loadingReceiptId !== null} onClick={() => deletePayment(payment)} type="button"><Trash2 size={14} /> ডিলিট</button> : null}
                          </div>
                        </details>
                      </td>
                    </tr>
                  )) : <tr><td className="stock-report-empty" colSpan={9}>{loading ? "রিপোর্ট তৈরি হচ্ছে..." : "এই তারিখসীমায় কোনো বাকি আদায় নেই।"}</td></tr>}
                </tbody>
                {report.rows.length ? <tfoot>
                  <tr className="customer-payments-report-end-screen">
                    <td className="report-end-footer" colSpan={9}>— সমাপ্ত —</td>
                  </tr>
                  <tr className="customer-payments-report-end-print">
                    <td className="report-end-footer" colSpan={8}>— সমাপ্ত —</td>
                  </tr>
                </tfoot> : null}
              </table>
            </div>
            <ReportPrintFooter printedBy={printedBy} show={report.rows.length > 0} />
          </>
        ) : loading ? <div className="user-list-empty"><span className="button-spinner" /> রিপোর্ট তৈরি হচ্ছে...</div> : null}
      </section>
      {paymentReceipt ? (
        <ActivityReceiptMemo
          onClose={() => setPaymentReceipt(null)}
          receipt={paymentReceipt}
          shop={shop}
          type="customer_payment"
        />
      ) : null}
      {editingPayment && editForm ? (
        <div className="product-modal-backdrop customer-payment-edit-backdrop">
          <section aria-labelledby="edit-customer-payment-title" aria-modal="true" className="product-modal customer-payment-edit-modal" role="dialog">
            <header className="product-modal-header">
              <span className="product-modal-icon"><Pencil size={22} /></span>
              <div><h2 id="edit-customer-payment-title">বাকি আদায় সম্পাদনা</h2><p>{editingPayment.customer_name} · {formatPaymentDate(editingPayment.payment_date)}</p></div>
              <button aria-label="সম্পাদনা বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={() => setEditingPayment(null)} type="button"><X size={20} /></button>
            </header>
            <form className="product-form customer-payment-edit-form" onSubmit={saveEdit}>
              <div className="product-form-grid">
                <label className="product-form-field"><span className="product-field-label">আদায়ের পরিমাণ (৳)</span><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setEditForm((current) => ({ ...current, payment_amount: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_AMOUNT_PATTERN} required type="text" value={formatBengaliDigits(editForm.payment_amount)} /></label>
                <label className="product-form-field"><span className="product-field-label">বিশেষ ছাড় (৳)</span><input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setEditForm((current) => ({ ...current, discount_amount: normalizeBengaliDigits(event.target.value) }))} pattern={BENGALI_AMOUNT_PATTERN} type="text" value={formatBengaliDigits(editForm.discount_amount)} /></label>
                <label className="product-form-field"><span className="product-field-label">আদায়ের মাধ্যম</span><select className="product-field-control" onChange={(event) => setEditForm((current) => ({ ...current, payment_method: event.target.value, bank_account_id: "" }))} value={editForm.payment_method}><option value="cash">নগদ</option><option value="bank">ব্যাংক</option></select></label>
                {editForm.payment_method === "bank" ? <label className="product-form-field"><span className="product-field-label">ব্যাংক হিসাব</span><SearchableSelect onChange={(event) => setEditForm((current) => ({ ...current, bank_account_id: event.target.value }))} options={bankOptions} placeholder={loadingBanks ? "ব্যাংক হিসাব লোড হচ্ছে..." : "ব্যাংক বা হিসাব দিয়ে খুঁজুন"} required value={editForm.bank_account_id} /></label> : null}
                <label className="product-form-field customer-payment-edit-full"><span className="product-field-label">নোট</span><textarea className="product-field-control" maxLength={500} onChange={(event) => setEditForm((current) => ({ ...current, note: event.target.value }))} rows={3} value={editForm.note} /></label>
              </div>
              <div className="product-form-actions">
                <button className="product-cancel-button" disabled={saving} onClick={() => setEditingPayment(null)} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || loadingBanks || (editForm.payment_method === "bank" && !bankAccounts.length)} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />} সংরক্ষণ</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function CustomerRefundsReportPanel({ token, shopId, shop, printedBy, onClose, onChanged, showToast, isAdmin }) {
  const today = localDateInputValue();
  const [filters, setFilters] = useState({
    date_from: `${today.slice(0, 7)}-01`,
    date_to: today,
    search: "",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editingRefund, setEditingRefund] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(filters);
      const response = await apiRequest(`/customer-refunds/report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  async function beginEdit(refund) {
    setEditingRefund(refund);
    setEditForm({
      refund_amount: String(refund.refund_amount),
      payment_method: refund.payment_method,
      bank_account_id: refund.bank_account_id ? String(refund.bank_account_id) : "",
      note: refund.note || "",
    });
    setLoadingBanks(true);
    try {
      const response = await apiRequest("/banks/list.php", { token, shopId });
      setBankAccounts(response.data.accounts);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingBanks(false);
    }
  }

  async function saveEdit(event) {
    event.preventDefault();
    if (!editingRefund || !editForm) return;
    setSaving(true);
    try {
      const response = await apiRequest("/customer-refunds/update.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ refund_id: editingRefund.id, ...editForm }),
      });
      showToast("success", response.message);
      setEditingRefund(null);
      setEditForm(null);
      await loadReport();
      onChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteRefund(refund) {
    const label = `${refund.customer_name} · ৳${formatReportMoney(refund.refund_amount)}`;
    if (!window.confirm(`“${label}” কাস্টমার রিফান্ডটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${refund.customer_name} কাস্টমার রিফান্ড`, showToast);
    if (!reason) return;
    setSaving(true);
    try {
      const response = await apiRequest("/customer-refunds/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ refund_id: refund.id, reason }),
      });
      showToast("success", response.message);
      await loadReport();
      onChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  const formatRefundDate = (value) => new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${value}T00:00:00Z`));
  const bankOptions = [
    { value: "", label: "ব্যাংক হিসাব নির্বাচন করুন" },
    ...bankAccounts.map((account) => ({
      value: account.id,
      label: `${account.bank_name} · ${account.account_name}${account.account_number ? ` · ${account.account_number}` : ""}`,
    })),
  ];

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="customer-refunds-report-title" aria-modal="true" className="product-modal stock-report-modal customer-ledger-modal customer-payments-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Wallet size={22} /></span>
          <div><h2 id="customer-refunds-report-title">কাস্টমার রিফান্ড রিপোর্ট</h2><p>তারিখ অনুযায়ী কাস্টমারকে ফেরত দেওয়া টাকা দেখুন।</p></div>
          <button aria-label="কাস্টমার রিফান্ড রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>কাস্টমার / মোবাইল / নোট</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="নাম, মোবাইল বা নোট দিয়ে খুঁজুন" type="search" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <Search size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.rows?.length} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading customer-ledger-print-heading">
          <ShopPrintHeader shop={shop} />
          <h2>কাস্টমার রিফান্ড রিপোর্ট</h2>
          {report ? <p>{formatRefundDate(report.date_from)} — {formatRefundDate(report.date_to)}</p> : null}
        </div>
        {report ? (
          <>
            <div className="cashbook-summary-grid customer-payments-report-summary">
              <article><span>মোট ফেরত</span><strong>৳ {formatReportMoney(report.total_refunds)}</strong></article>
              <article><span>মোট রেকর্ড</span><strong>{numberFormatter.format(report.total_count)}</strong></article>
            </div>
            {report.truncated ? <p className="user-management-note">অনেক রেকর্ড থাকায় প্রথম ৫,০০০টি দেখানো হয়েছে। ছোট তারিখসীমা বা অনুসন্ধান ব্যবহার করুন।</p> : null}
            <div className="stock-report-table-wrap customer-payments-report-wrap">
              <table className={`stock-report-table customer-payments-report-table customer-refunds-report-table${isAdmin ? " customer-payments-report-admin" : ""}`}>
                <thead><tr>
                  <th>ক্রমিক</th><th>তারিখ ও সময়</th><th>কাস্টমার</th><th>ফেরত (৳)</th>
                  <th>আগের পাওনা (৳)</th><th>অবশিষ্ট পাওনা (৳)</th><th>মাধ্যম</th><th>নোট</th><th className="no-print">অপারেটর</th>
                  {isAdmin ? <th className="no-print">অ্যাকশন</th> : null}
                </tr></thead>
                <tbody>
                  {report.rows.length ? report.rows.map((refund, index) => (
                    <tr key={refund.id}>
                      <td>{numberFormatter.format(index + 1)}</td>
                      <td>{formatRefundDate(refund.refund_date)}<small>{refund.refund_time}</small></td>
                      <td>{refund.customer_name}<small>{refund.mobile_number || "—"}</small></td>
                      <td>{formatReportMoney(refund.refund_amount)}</td>
                      <td>{formatReportMoney(Math.abs(refund.previous_balance))}</td>
                      <td>{formatReportMoney(Math.abs(refund.current_balance))}</td>
                      <td>{refund.payment_method === "bank" ? `${refund.bank_name || "ব্যাংক"} · ${refund.account_name || ""}` : "নগদ"}</td>
                      <td>{refund.note || "—"}</td>
                      <td className="no-print">{refund.operator_name || "—"}</td>
                      {isAdmin ? <td className="no-print">
                        <div className="user-action-buttons">
                          <button aria-label="রিফান্ড সম্পাদনা" className="user-action-button edit" disabled={saving} onClick={() => beginEdit(refund)} type="button"><Pencil size={15} /> সম্পাদনা</button>
                          <button aria-label="রিফান্ড মুছুন" className="user-action-button user-action-delete" disabled={saving} onClick={() => deleteRefund(refund)} type="button"><Trash2 size={15} /> মুছুন</button>
                        </div>
                      </td> : null}
                    </tr>
                  )) : <tr><td className="stock-report-empty" colSpan={isAdmin ? 10 : 9}>{loading ? "রিপোর্ট তৈরি হচ্ছে..." : "এই তারিখসীমায় কোনো কাস্টমার রিফান্ড নেই।"}</td></tr>}
                </tbody>
                {report.rows.length ? <tfoot><tr>
                  <th colSpan="3">মোট</th>
                  <th>{formatReportMoney(report.total_refunds)}</th>
                  <th colSpan="4"></th>
                  <th className="no-print"></th>
                  {isAdmin ? <th className="no-print"></th> : null}
                </tr></tfoot> : null}
              </table>
            </div>
            <ReportPrintFooter printedBy={printedBy} show={report.rows.length > 0} />
          </>
        ) : loading ? <div className="user-list-empty"><span className="button-spinner" /> রিপোর্ট তৈরি হচ্ছে...</div> : null}
      </section>
      {editingRefund && editForm ? (
        <div className="product-modal-backdrop customer-payment-edit-backdrop">
          <section aria-labelledby="edit-customer-refund-title" aria-modal="true" className="product-modal customer-payment-edit-modal" role="dialog">
            <header className="product-modal-header">
              <span className="product-modal-icon"><Pencil size={22} /></span>
              <div><h2 id="edit-customer-refund-title">কাস্টমার রিফান্ড সম্পাদনা</h2><p>{editingRefund.customer_name} · {formatRefundDate(editingRefund.refund_date)}</p></div>
              <button aria-label="সম্পাদনা বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={() => setEditingRefund(null)} type="button"><X size={20} /></button>
            </header>
            <form className="product-form customer-payment-edit-form" onSubmit={saveEdit}>
              <div className="product-form-grid">
                <label className="product-form-field"><span className="product-field-label">ফেরতের পরিমাণ (৳)</span><input className="product-field-control" min="0.01" onChange={(event) => setEditForm((current) => ({ ...current, refund_amount: event.target.value }))} required step="0.01" type="number" value={editForm.refund_amount} /></label>
                <label className="product-form-field"><span className="product-field-label">ফেরতের মাধ্যম</span><select className="product-field-control" onChange={(event) => setEditForm((current) => ({ ...current, payment_method: event.target.value, bank_account_id: "" }))} value={editForm.payment_method}><option value="cash">নগদ</option><option value="bank">ব্যাংক</option></select></label>
                {editForm.payment_method === "bank" ? <label className="product-form-field"><span className="product-field-label">ব্যাংক হিসাব</span><SearchableSelect onChange={(event) => setEditForm((current) => ({ ...current, bank_account_id: event.target.value }))} options={bankOptions} placeholder={loadingBanks ? "ব্যাংক হিসাব লোড হচ্ছে..." : "ব্যাংক বা হিসাব দিয়ে খুঁজুন"} required value={editForm.bank_account_id} /></label> : null}
                <label className="product-form-field customer-payment-edit-full"><span className="product-field-label">নোট</span><textarea className="product-field-control" maxLength={500} onChange={(event) => setEditForm((current) => ({ ...current, note: event.target.value }))} rows={3} value={editForm.note} /></label>
              </div>
              <div className="product-form-actions">
                <button className="product-cancel-button" disabled={saving} onClick={() => setEditingRefund(null)} type="button">বাতিল</button>
                <button className="product-save-button" disabled={saving || loadingBanks || (editForm.payment_method === "bank" && !bankAccounts.length)} type="submit">{saving ? <span className="button-spinner" /> : <Save size={17} />} সংরক্ষণ</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function CustomerLedgerPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    customer_id: "",
    date_from: `${today.slice(0, 7)}-01`,
    date_to: today,
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/customers/ledger-report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const formatLedgerDate = (value) => new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${value}T00:00:00Z`));

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="customer-ledger-title" aria-modal="true" className="product-modal stock-report-modal customer-ledger-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><ContactRound size={22} /></span>
          <div><h2 id="customer-ledger-title">কাস্টমার লেজার</h2><p>কাস্টমারের বিক্রয়, ফেরত, আদায় ও চলতি বকেয়া দেখুন।</p></div>
          <button aria-label="কাস্টমার লেজার বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label>
            <span>কাস্টমার</span>
            <SearchableSelect
              onChange={(event) => setFilters((current) => ({ ...current, customer_id: event.target.value }))}
              options={[
                { value: "", label: "কাস্টমার নির্বাচন করুন" },
                ...(report?.customers || []).map((customer) => ({
                  value: customer.id,
                  label: `${customer.customer_name}${customer.mobile_number ? ` · ${customer.mobile_number}` : ""}${customer.address ? ` · ${customer.address}` : ""}`,
                })),
              ]}
              placeholder="নাম, মোবাইল বা ঠিকানা দিয়ে খুঁজুন"
              value={filters.customer_id}
            />
          </label>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} লেজার দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.customer} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading customer-ledger-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>
            কাস্টমার লেজার
            {report?.customer ? ` · ${report.customer.customer_name}` : ""}
            {" · "}{report?.date_from ? formatLedgerDate(report.date_from) : filters.date_from}
            {" থেকে "}{report?.date_to ? formatLedgerDate(report.date_to) : filters.date_to}
          </span>
          {report?.customer?.mobile_number ? <small>মোবাইল: {report.customer.mobile_number}</small> : null}
        </div>
        {report?.customer ? (
          <div className="sales-report-summary customer-ledger-summary">
            <div><span>শুরুর বকেয়া</span><strong>৳ {formatMoney(report.opening_balance)}</strong></div>
            <div><span>মোট ডেবিট</span><strong>৳ {formatMoney(report.summary.debit)}</strong></div>
            <div><span>মোট ক্রেডিট</span><strong>৳ {formatMoney(report.summary.credit)}</strong></div>
            <div><span>শেষ বকেয়া</span><strong>৳ {formatMoney(report.closing_balance)}</strong></div>
          </div>
        ) : null}
        <div className="sales-report-table-wrap customer-ledger-table-wrap">
          {loading && !report ? (
            <div className="user-list-empty"><span className="button-spinner" /> কাস্টমার লেজার তৈরি হচ্ছে...</div>
          ) : !report?.customer ? (
            <div className="user-list-empty">লেজার দেখতে কাস্টমার নির্বাচন করুন।</div>
          ) : report.customer ? (
            <>
              <table className="sales-report-table customer-ledger-table">
                <thead><tr><th>তারিখ</th><th>বিবরণ</th><th>রেফারেন্স</th><th>ডেবিট</th><th>ক্রেডিট</th><th>বকেয়া</th></tr></thead>
                <tbody>
                  <tr className="customer-ledger-opening">
                    <td>{formatLedgerDate(report.date_from)}</td>
                    <td>প্রারম্ভিক বকেয়া</td><td>—</td>
                    <td>—</td><td>—</td><td>৳ {formatMoney(report.opening_balance)}</td>
                  </tr>
                  {report.rows.map((row, index) => (
                    <tr key={`${row.event_type}-${row.reference}-${index}`}>
                      <td>{formatLedgerDate(row.transaction_date)}</td>
                      <td>{row.description}</td>
                      <td>{row.reference}</td>
                      <td>{row.debit > 0 ? `৳ ${formatMoney(row.debit)}` : "—"}</td>
                      <td>{row.credit > 0 ? `৳ ${formatMoney(row.credit)}` : "—"}</td>
                      <td><strong>৳ {formatMoney(row.balance)}</strong></td>
                    </tr>
                  ))}
                  {report.rows.length === 0 ? <tr><td colSpan="6">নির্বাচিত সময়ে কোনো লেনদেন নেই।</td></tr> : null}
                </tbody>
                <tfoot>
                  <tr className="customer-ledger-total">
                    <td colSpan="3">মোট</td>
                    <td>৳ {formatMoney(report.summary.debit)}</td>
                    <td>৳ {formatMoney(report.summary.credit)}</td>
                    <td>—</td>
                  </tr>
                  <tr><td className="report-end-footer" colSpan="6">— সমাপ্ত —</td></tr>
                </tfoot>
              </table>
              <p className="ledger-caption">মোট · {reportCountFormatter.format(report.summary.transaction_count)}টি লেনদেন</p>
              {report.truncated ? <p className="sales-report-limit">প্রদর্শিত সীমা {numberFormatter.format(report.limit)}টি লেনদেন। ছোট সময়সীমা নির্বাচন করে আবার দেখুন।</p> : null}
            </>
          ) : <div className="user-list-empty">লেজার দেখতে কাস্টমার নির্বাচন করুন।</div>}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report?.customer)} />
      </section>
    </div>
  );
}

function SupplierLedgerPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    supplier_id: "",
    date_from: `${today.slice(0, 7)}-01`,
    date_to: today,
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/suppliers/ledger-report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const formatLedgerDate = (value) => new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  }).format(new Date(`${value}T00:00:00Z`));

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="supplier-ledger-title" aria-modal="true" className="product-modal stock-report-modal supplier-ledger-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Truck size={22} /></span>
          <div><h2 id="supplier-ledger-title">সাপ্লায়ার লেজার</h2><p>সাপ্লায়ারের ক্রয়, রিটার্ন, পেমেন্ট ও চলতি বকেয়া দেখুন।</p></div>
          <button aria-label="সাপ্লায়ার লেজার বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label>
            <span>সাপ্লায়ার</span>
            <SearchableSelect
              onChange={(event) => setFilters((current) => ({ ...current, supplier_id: event.target.value }))}
              options={[
                { value: "", label: "সাপ্লায়ার নির্বাচন করুন" },
                ...(report?.suppliers || []).map((supplier) => ({
                  value: supplier.id,
                  label: `${supplier.supplier_name}${supplier.mobile_number ? ` · ${supplier.mobile_number}` : ""}${supplier.address ? ` · ${supplier.address}` : ""}`,
                })),
              ]}
              placeholder="নাম, মোবাইল বা ঠিকানা দিয়ে খুঁজুন"
              value={filters.supplier_id}
            />
          </label>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} লেজার দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.supplier} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading supplier-ledger-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>
            সাপ্লায়ার লেজার
            {report?.supplier ? ` · ${report.supplier.supplier_name}` : ""}
            {" · "}{report?.date_from ? formatLedgerDate(report.date_from) : filters.date_from}
            {" থেকে "}{report?.date_to ? formatLedgerDate(report.date_to) : filters.date_to}
          </span>
          {report?.supplier?.mobile_number ? <small>মোবাইল: {report.supplier.mobile_number}</small> : null}
          {report?.supplier?.address ? <small>ঠিকানা: {report.supplier.address}</small> : null}
        </div>
        {report?.supplier ? (
          <div className="sales-report-summary supplier-ledger-summary">
            <div><span>শুরুর বকেয়া</span><strong>৳ {formatMoney(report.opening_balance)}</strong></div>
            <div><span>মোট ক্রয়</span><strong>৳ {formatMoney(report.summary.purchase)}</strong></div>
            <div><span>মোট রিটার্ন</span><strong>৳ {formatMoney(report.summary.returns)}</strong></div>
            <div><span>মোট পরিশোধ</span><strong>৳ {formatMoney(report.summary.payments)}</strong></div>
            <div><span>শেষ বকেয়া</span><strong>৳ {formatMoney(report.closing_balance)}</strong></div>
          </div>
        ) : null}
        <div className="sales-report-table-wrap supplier-ledger-table-wrap">
          {loading && !report ? (
            <div className="user-list-empty"><span className="button-spinner" /> সাপ্লায়ার লেজার তৈরি হচ্ছে...</div>
          ) : !report?.supplier ? (
            <div className="user-list-empty">লেজার দেখতে সাপ্লায়ার নির্বাচন করুন।</div>
          ) : (
            <>
              <table className="sales-report-table supplier-ledger-table">
                <thead><tr><th>তারিখ</th><th>বিবরণ</th><th>রেফারেন্স</th><th>ডেবিট</th><th>ক্রেডিট</th><th>বকেয়া</th></tr></thead>
                <tbody>
                  <tr className="supplier-ledger-opening">
                    <td>{formatLedgerDate(report.date_from)}</td>
                    <td>প্রারম্ভিক বকেয়া</td><td>—</td>
                    <td>—</td><td>—</td><td>৳ {formatMoney(report.opening_balance)}</td>
                  </tr>
                  {report.rows.map((row, index) => (
                    <tr key={`${row.event_type}-${row.reference}-${index}`}>
                      <td>{formatLedgerDate(row.transaction_date)}</td>
                      <td>{row.description}</td>
                      <td>{row.reference}</td>
                      <td>{row.debit > 0 ? `৳ ${formatMoney(row.debit)}` : "—"}</td>
                      <td>{row.credit > 0 ? `৳ ${formatMoney(row.credit)}` : "—"}</td>
                      <td><strong>৳ {formatMoney(row.balance)}</strong></td>
                    </tr>
                  ))}
                  {report.rows.length === 0 ? <tr><td colSpan="6">নির্বাচিত সময়ে কোনো লেনদেন নেই।</td></tr> : null}
                </tbody>
                <tfoot>
                  <tr><td className="report-end-footer" colSpan="6">— সমাপ্ত —</td></tr>
                </tfoot>
              </table>
              <p className="ledger-caption">মোট · {reportCountFormatter.format(report.summary.transaction_count)}টি লেনদেন</p>
              {report.truncated ? <p className="sales-report-limit">প্রদর্শিত সীমা {numberFormatter.format(report.limit)}টি লেনদেন। ছোট সময়সীমা নির্বাচন করে আবার দেখুন।</p> : null}
            </>
          )}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report?.supplier)} />
      </section>
    </div>
  );
}

function OutstandingBalancePanel({ type, token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const [report, setReport] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [printingCustomerId, setPrintingCustomerId] = useState(null);
  const title = type === "customer" ? "কাস্টমার বকেয়া তালিকা" : "মহাজন পাওনা তালিকা";
  const subject = type === "customer" ? "কাস্টমার" : "মহাজন";

  function printReport() {
    setPrintingCustomerId(null);
    requestAnimationFrame(() => window.print());
  }

  function printCustomer(customerId) {
    setPrintingCustomerId(customerId);
    requestAnimationFrame(() => window.print());
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReport(null);
    apiRequest(`/reports/outstanding-balances.php?type=${encodeURIComponent(type)}`, { token, shopId })
      .then((response) => {
        if (active) setReport(response.data);
      })
      .catch((error) => {
        if (active) showToast("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, token, shopId, showToast]);

  useEffect(() => {
    function clearIndividualPrint() {
      setPrintingCustomerId(null);
    }

    window.addEventListener("afterprint", clearIndividualPrint);
    return () => window.removeEventListener("afterprint", clearIndividualPrint);
  }, []);

  const rows = report?.rows || [];
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleRows = normalizedSearch
    ? rows.filter((row) => [row.name, row.mobile_number, row.address]
      .some((value) => String(value || "").toLocaleLowerCase().includes(normalizedSearch)))
    : rows;
  const visibleDue = visibleRows.reduce((total, row) => total + Number(row.due || 0), 0);

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="outstanding-report-title" aria-modal="true" className={`product-modal stock-report-modal outstanding-report-modal${type === "customer" ? " customer-due-list-modal" : " supplier-payable-list-modal"}${printingCustomerId !== null ? " individual-customer-print" : ""}`} role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon">{type === "customer" ? <Users size={22} /> : <Wallet size={22} />}</span>
          <div><h2 id="outstanding-report-title">{title}</h2><p>{type === "customer" ? "কাস্টমারের কাছ থেকে আদায়যোগ্য বর্তমান বকেয়ার তালিকা।" : "মহাজন/সাপ্লায়ারকে পরিশোধযোগ্য বর্তমান পাওনার তালিকা।"}</p></div>
          <button aria-label={`${title} বন্ধ করুন`} className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="outstanding-report-tools no-print">
          <label className="product-list-search">
            <span>{subject} খুঁজুন</span>
            <input className="product-field-control" onChange={(event) => setSearch(event.target.value)} placeholder="নাম, মোবাইল বা ঠিকানা" value={search} />
          </label>
          <button className="user-action-button cashbook-print-button" disabled={!visibleRows.length} onClick={printReport} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </div>
        <div className="stock-report-print-heading outstanding-report-print-heading">
          {type === "customer" ? <span className="outstanding-report-bismillah">বিসমিল্লাহির রাহমানির রাহিম</span> : null}
          <ShopPrintHeader shop={shop} />
          <span>{printingCustomerId !== null ? "একক কাস্টমার বকেয়া বিবরণ" : title}</span>
          <small>প্রস্তুতের সময়: {report?.generated_at || "—"}</small>
        </div>
        {report ? (
          <div className="sales-report-summary outstanding-report-summary">
            <div><span>দেখানো {subject}</span><strong>{numberFormatter.format(report.summary.record_count)} জন</strong></div>
            <div><span>{search ? "খুঁজে পাওয়া" : "দেখানো"} মোট {type === "customer" ? "বকেয়া" : "পাওনা"}</span><strong>৳ {formatMoney(search ? visibleDue : report.summary.total_due)}</strong></div>
          </div>
        ) : null}
        <div className="sales-report-table-wrap outstanding-report-table-wrap">
          {loading ? (
            <div className="user-list-empty"><span className="button-spinner" /> রিপোর্ট তৈরি হচ্ছে...</div>
          ) : !visibleRows.length ? (
            <div className="user-list-empty">{rows.length ? "অনুসন্ধানের সাথে মেলে এমন কোনো রেকর্ড নেই।" : "বর্তমানে কোনো বকেয়া/পাওনা নেই।"}</div>
          ) : (
            <>
              <table className="sales-report-table outstanding-report-table">
                <thead><tr><th>ক্রম</th><th>{subject}</th><th>মোবাইল</th><th>ঠিকানা</th><th>{type === "customer" ? "বকেয়া" : "পাওনা"}</th>{type === "customer" ? <th className="no-print">প্রিন্ট</th> : null}</tr></thead>
                <tbody>
                  {visibleRows.map((row, index) => (
                    <tr className={printingCustomerId === row.id ? "outstanding-report-print-row" : undefined} key={row.id}>
                      <td>{numberFormatter.format(index + 1)}</td>
                      <td><strong>{row.name}</strong></td>
                      <td>{row.mobile_number || "—"}</td>
                      <td>{row.address || "—"}</td>
                      <td><strong>৳ {formatMoney(row.due)}</strong></td>
                      {type === "customer" ? (
                        <td className="no-print">
                          <button
                            aria-label={`${row.name} এর বকেয়া প্রিন্ট করুন`}
                            className="user-action-button customer-due-print-button"
                            onClick={() => printCustomer(row.id)}
                            type="button"
                          >
                            <Printer size={14} /> প্রিন্ট
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={type === "customer" ? "outstanding-report-end-screen" : undefined}>
                    <td className="report-end-footer" colSpan={type === "customer" ? 6 : 5}>— সমাপ্ত —</td>
                  </tr>
                  {type === "customer" ? (
                    <tr className="outstanding-report-end-print">
                      <td className="report-end-footer" colSpan="5">— সমাপ্ত —</td>
                    </tr>
                  ) : null}
                </tfoot>
              </table>
              {report.truncated && !search ? <p className="sales-report-limit">প্রথম {numberFormatter.format(report.limit)}টি রেকর্ড দেখানো হয়েছে। নাম/মোবাইল দিয়ে খুঁজে নির্দিষ্ট রেকর্ড দেখুন।</p> : null}
            </>
          )}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={visibleRows.length > 0} />
      </section>
    </div>
  );
}

function ProfitLossPanel({ token, shopId, shop, printedBy, onClose, showToast }) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    date_from: `${today.slice(0, 7)}-01`,
    date_to: today,
    sale_source: "",
    report_type: "memo",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/reports/profit-loss.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  return (
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="profit-loss-title" aria-modal="true" className="product-modal stock-report-modal profit-loss-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Activity size={22} /></span>
          <div><h2 id="profit-loss-title">লাভ-ক্ষতি</h2><p>মেমো, প্রোডাক্ট বা কাস্টমার অনুযায়ী বিক্রয় ও FIFO ক্রয়মূল্যের মোট লাভ দেখুন।</p></div>
          <button aria-label="লাভ-ক্ষতি রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label><span>বিক্রয়ের তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>বিক্রয়ের তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>রিপোর্টের ধরন</span><SearchableSelect onChange={(event) => setFilters((current) => ({ ...current, report_type: event.target.value }))} options={[{ value: "memo", label: "মেমো প্রতি" }, { value: "product", label: "প্রোডাক্ট প্রতি" }, { value: "customer", label: "কাস্টমার প্রতি" }]} placeholder="রিপোর্টের ধরন বাছুন" value={filters.report_type} /></label>
          <label><span>বিক্রয়ের স্থান</span><SearchableSelect onChange={(event) => setFilters((current) => ({ ...current, sale_source: event.target.value }))} options={[{ value: "", label: "সব স্থান" }, { value: "shop", label: shop?.sale_location_name?.trim() || "দোকান" }, { value: "warehouse", label: "গুদাম" }]} placeholder="দোকান/গুদাম বাছুন" value={filters.sale_source} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.rows.length} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading profit-loss-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>লাভ-ক্ষতি রিপোর্ট · {report?.report_type === "product" ? "প্রোডাক্ট প্রতি" : report?.report_type === "customer" ? "কাস্টমার প্রতি" : "মেমো প্রতি"} · {report?.date_from ? formatBengaliReportDate(report.date_from) : filters.date_from} থেকে {report?.date_to ? formatBengaliReportDate(report.date_to) : filters.date_to}</span>
          {report?.sale_source ? <small>বিক্রয়ের স্থান: {report.sale_source === "warehouse" ? "গুদাম" : shop?.sale_location_name?.trim() || "দোকান"}</small> : null}
        </div>
        {report ? (
          <>
            <div className="sales-report-summary profit-loss-summary">
              <div><span>মোট বিল</span><strong>{reportCountFormatter.format(report.summary.bill_count)}টি</strong></div>
              <div><span>মোট বিক্রয়</span><strong><span className="profit-loss-amount">৳ {formatMoney(report.summary.sales)}</span></strong></div>
              <div><span>ছাড়</span><strong><span className="profit-loss-amount">৳ {formatMoney(report.summary.discount)}</span></strong></div>
              <div><span>বিলে রিটার্ন</span><strong><span className="profit-loss-amount">৳ {formatMoney(report.summary.returns)}</span></strong></div>
              <div><span>নিট বিক্রয়</span><strong><span className="profit-loss-amount">৳ {formatMoney(report.summary.net_sales)}</span></strong></div>
              <div><span>বিক্রীত পণ্যের ক্রয়মূল্য</span><strong><span className="profit-loss-amount">৳ {formatMoney(report.summary.cost_of_goods_sold)}</span></strong></div>
              <div className="profit-loss-total"><span>মোট লাভ</span><strong className={report.summary.gross_profit < 0 ? "profit-loss-negative" : ""}><span className="profit-loss-amount">৳ {formatMoney(report.summary.gross_profit)}</span></strong></div>
            </div>
            <aside className="profit-loss-notice">
              <strong>এই রিপোর্টের হিসাব</strong>
              <p><b>লাভ:</b> শুধু পণ্য বিক্রির মোট লাভ দেখানো হয়; দোকানভাড়া, বেতনসহ অন্যান্য পরিচালন খরচ এতে অন্তর্ভুক্ত নয়।</p>
              <p><b>তারিখ ও রিটার্ন:</b> তারিখ বিক্রয় মেমোর। ওই মেমোগুলোর বিপরীতে নথিভুক্ত সব রিটার্ন হিসাব করা হয়েছে।</p>
            </aside>
            {report.summary.un_costed_items > 0 ? (
              <p className="sales-report-limit profit-loss-warning">
                সতর্কতা: {numberFormatter.format(report.summary.un_costed_items)}টি পণ্যের FIFO ক্রয়মূল্য পাওয়া যায়নি; মোট লাভ আংশিক।
              </p>
            ) : null}
            {report.truncated ? <p className="sales-report-limit">প্রদর্শিত সীমা {numberFormatter.format(report.limit)}টি {report.report_type === "memo" ? "বিল" : report.report_type === "product" ? "প্রোডাক্ট" : "কাস্টমার"}। ছোট সময়সীমা নির্বাচন করে আবার দেখুন।</p> : null}
            <div className="sales-report-table-wrap">
              <table className={`sales-report-table profit-loss-table${report.report_type === "product" ? " profit-loss-product-table" : report.report_type === "customer" ? " profit-loss-customer-table" : ""}`}>
                <thead>
                  {report.report_type === "product" ? (
                    <tr><th>প্রোডাক্ট</th><th>বিক্রিত পরিমাণ</th><th>ফেরত পরিমাণ</th><th>বিক্রয়</th><th>ছাড়</th><th>রিটার্ন</th><th>নিট বিক্রয়</th><th>পণ্যের ক্রয়মূল্য</th><th>মোট লাভ</th></tr>
                  ) : report.report_type === "customer" ? (
                    <tr><th>কাস্টমার</th><th>মোট বিল</th><th>বিক্রয়</th><th>ছাড়</th><th>রিটার্ন</th><th>নিট বিক্রয়</th><th>পণ্যের ক্রয়মূল্য</th><th>মোট লাভ</th></tr>
                  ) : (
                    <tr><th>তারিখ</th><th>মেমো / কাস্টমার</th><th>স্থান</th><th>বিক্রয়</th><th>ছাড়</th><th>রিটার্ন</th><th>নিট বিক্রয়</th><th>পণ্যের ক্রয়মূল্য</th><th>মোট লাভ</th></tr>
                  )}
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.id}>
                      {report.report_type === "product" ? (
                        <>
                          <td><strong>{row.label}</strong></td>
                          <td>{numberFormatter.format(row.quantity)}</td>
                          <td>{numberFormatter.format(row.returned_quantity)}</td>
                        </>
                      ) : report.report_type === "customer" ? (
                        <>
                          <td><strong>{row.label}</strong></td>
                          <td>{numberFormatter.format(row.bill_count)}টি</td>
                        </>
                      ) : (
                        <>
                          <td>{formatBengaliReportDate(row.sale_date)}</td>
                          <td><strong>{row.invoice_number}</strong><br />{row.customer_name}</td>
                          <td>{row.sale_source === "warehouse" ? "গুদাম" : shop?.sale_location_name?.trim() || "দোকান"}</td>
                        </>
                      )}
                      <td><span className="profit-loss-amount">৳ {formatMoney(row.sales)}</span></td>
                      <td><span className="profit-loss-amount">৳ {formatMoney(row.discount)}</span></td>
                      <td><span className="profit-loss-amount">৳ {formatMoney(row.returns)}</span></td>
                      <td><span className="profit-loss-amount">৳ {formatMoney(row.net_sales)}</span></td>
                      <td><span className="profit-loss-amount">৳ {formatMoney(row.cost_of_goods_sold)}</span>{row.un_costed_items > 0 ? <small className="profit-loss-cost-warning">ক্রয়মূল্য অসম্পূর্ণ</small> : null}</td>
                      <td><strong><span className="profit-loss-amount">৳ {formatMoney(row.gross_profit)}</span></strong></td>
                    </tr>
                  ))}
                  {report.rows.length === 0 ? <tr><td colSpan={report.report_type === "customer" ? 8 : 9}>নির্বাচিত সময়ে কোনো বিক্রয় নেই।</td></tr> : null}
                </tbody>
                <tfoot>
                  <tr><td className="report-end-footer" colSpan={report.report_type === "customer" ? 8 : 9}>— সমাপ্ত —</td></tr>
                </tfoot>
              </table>
            </div>
          </>
        ) : (
          <div className="user-list-empty">{loading ? <><span className="button-spinner" /> রিপোর্ট তৈরি হচ্ছে...</> : "রিপোর্ট দেখতে তারিখ নির্বাচন করুন।"}</div>
        )}
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report?.rows.length)} />
      </section>
    </div>
  );
}

function SalesReportPanel({ token, shopId, shop, printedBy, onClose, onChanged, showToast, canEdit, canDelete, isAdmin = false, initialDate = "" }) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    date_from: initialDate || `${today.slice(0, 7)}-01`,
    date_to: initialDate || today,
    sale_source: "",
    search: "",
  });
  const [report, setReport] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [editingSale, setEditingSale] = useState(null);
  const [deletingSaleId, setDeletingSaleId] = useState(null);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/sales/report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  async function openReceipt(bill) {
    setLoadingReceiptId(bill.id);
    try {
      const response = await apiRequest(`/sales/receipt.php?id=${encodeURIComponent(bill.id)}`, { token, shopId });
      setReceipt(response.data.sale);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function openEdit(bill) {
    setLoadingReceiptId(bill.id);
    try {
      const response = await apiRequest(`/sales/receipt.php?id=${encodeURIComponent(bill.id)}`, { token, shopId });
      setEditingSale(response.data.sale);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function deleteSale(bill) {
    if (!window.confirm(`“${bill.invoice_number}” বিক্রয় মেমোটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${bill.invoice_number} বিক্রয় মেমো`, showToast);
    if (!reason) return;
    setDeletingSaleId(bill.id);
    try {
      const response = await apiRequest("/sales/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ sale_id: bill.id, reason }),
      });
      showToast("success", response.message);
      onChanged();
      await loadReport();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setDeletingSaleId(null);
    }
  }

  function printReport() {
    requestAnimationFrame(() => window.print());
  }

  return (
    <div className={`product-modal-backdrop stock-report-backdrop${receipt ? " sales-report-receipt-open" : ""}`}>
      <section aria-labelledby="sales-report-title" aria-modal="true" className="product-modal stock-report-modal sales-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><BarChart3 size={22} /></span>
          <div><h2 id="sales-report-title">বিক্রয় রিপোর্ট</h2><p>তারিখ, বিল নম্বর বা কাস্টমার দিয়ে বিল খুঁজুন এবং মেমো পুনরায় প্রিন্ট করুন।</p></div>
          <button aria-label="বিক্রয় রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>বিক্রয়ের স্থান</span><SearchableSelect onChange={(event) => setFilters((current) => ({ ...current, sale_source: event.target.value }))} options={[{ value: "", label: "সব স্থান" }, { value: "shop", label: shop?.sale_location_name?.trim() || "দোকান" }, { value: "warehouse", label: "গুদাম" }]} placeholder="দোকান/গুদাম বাছুন" value={filters.sale_source} /></label>
          <label><span>বিল / কাস্টমার</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="বিল নম্বর, কাস্টমার নাম বা ID" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.bills.length} onClick={printReport} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading sales-report-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>বিক্রয় রিপোর্ট · {report?.date_from ? formatBengaliReportDate(report.date_from) : filters.date_from} থেকে {report?.date_to ? formatBengaliReportDate(report.date_to) : filters.date_to}</span>
        </div>
        {report ? (
          <div className="sales-report-summary">
            <div><span>মোট বিল</span><strong>{reportCountFormatter.format(report.summary.bill_count)}টি</strong></div>
            <div><span>মোট বিক্রয়</span><strong>৳ {formatMoney(report.summary.subtotal + report.summary.labor_cost + report.summary.delivery_cost)}</strong></div>
            <div><span>লেবার খরচ</span><strong>৳ {formatMoney(report.summary.labor_cost)}</strong></div>
            <div><span>ডেলিভারি খরচ</span><strong>৳ {formatMoney(report.summary.delivery_cost)}</strong></div>
            <div><span>বিক্রয় ফেরত</span><strong>৳ {formatMoney(report.summary.returned_amount)}</strong></div>
            <div><span>আদায়</span><strong>৳ {formatMoney(report.summary.collected_amount)}</strong></div>
          </div>
        ) : null}
        <div className="sales-report-table-wrap">
          {loading && !report ? <div className="user-list-empty"><span className="button-spinner" /> বিক্রয় রিপোর্ট তৈরি হচ্ছে...</div> : report?.bills.length ? (
            <>
              <table className="sales-report-table">
                <thead><tr><th>তারিখ</th><th>বিল নম্বর</th><th>কাস্টমার</th><th>স্থান</th><th>পণ্য</th><th>বিক্রয় মূল্য</th><th>লেবার</th><th>ডেলিভারি</th><th>আদায়</th><th>বর্তমান বকেয়া</th><th className="no-print">অ্যাকশন</th></tr></thead>
                <tbody>{report.bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>{formatBengaliReportDate(bill.sale_date)}</td>
                    <td><strong>{bill.invoice_number || `বিক্রয় #${bill.id}`}</strong></td>
                    <td>{bill.customer_name}</td>
                    <td>{bill.sale_source === "warehouse" ? `গুদাম${bill.warehouse_name ? ` · ${bill.warehouse_name}` : ""}` : shop?.sale_location_name?.trim() || "দোকান"}</td>
                    <td>{numberFormatter.format(bill.item_count)}টি · {numberFormatter.format(bill.total_quantity)}</td>
                    <td>৳ {formatMoney(bill.subtotal)}</td>
                    <td>৳ {formatMoney(bill.labor_cost)}</td>
                    <td>৳ {formatMoney(bill.delivery_cost)}</td>
                    <td>৳ {formatMoney(bill.payment_received)}</td>
                    <td><strong>৳ {formatMoney(bill.net_amount)}</strong></td>
                    <td className="no-print">
                      <details className="sales-report-action-menu">
                        <summary className="user-action-button" aria-label={`${bill.invoice_number} মেমো অ্যাকশন`}>
                          {loadingReceiptId === bill.id || deletingSaleId === bill.id ? <span className="button-spinner" /> : <MoreHorizontal size={16} />}
                          অ্যাকশন
                        </summary>
                        <div className="sales-report-action-options">
                          <button disabled={loadingReceiptId !== null} onClick={() => openReceipt(bill)} type="button"><Printer size={14} /> মেমো</button>
                          {canEdit ? <button disabled={loadingReceiptId !== null || deletingSaleId !== null} onClick={() => openEdit(bill)} type="button"><Pencil size={14} /> এডিট</button> : null}
                          {canDelete ? <button className="sales-report-delete-action" disabled={loadingReceiptId !== null || deletingSaleId !== null} onClick={() => deleteSale(bill)} type="button"><Trash2 size={14} /> ডিলিট</button> : null}
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}</tbody>
                <tfoot>
                  <tr><td className="report-end-footer" colSpan="11">— সমাপ্ত —</td></tr>
                </tfoot>
              </table>
              {report.bills.length >= report.limit ? <p className="sales-report-limit">সর্বোচ্চ {numberFormatter.format(report.limit)}টি বিল দেখানো হয়েছে। ফল কমাতে তারিখ বা অনুসন্ধান ব্যবহার করুন।</p> : null}
            </>
          ) : report ? <div className="user-list-empty">এই ফিল্টারে কোনো বিক্রয় বিল পাওয়া যায়নি।</div> : null}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report?.bills.length)} />
      </section>
      {receipt ? <SalesReceiptMemo receipt={receipt} shop={shop} onClose={() => setReceipt(null)} showToast={showToast} isAdmin={isAdmin} /> : null}
      {editingSale ? (
        <SalesForm
          initialSale={editingSale}
          isAdmin={isAdmin}
          onClose={() => setEditingSale(null)}
          onSaved={() => {
            onChanged();
            loadReport();
          }}
          shop={shop}
          shopId={shopId}
          showToast={showToast}
          token={token}
        />
      ) : null}
    </div>
  );
}

function CustomerReturnEditForm({ token, shopId, row, onClose, onSaved, showToast }) {
  const [quantity, setQuantity] = useState(String(row.quantity));
  const [returnDate, setReturnDate] = useState(row.return_date);
  const [saving, setSaving] = useState(false);
  const today = localDateInputValue();

  async function saveReturn(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await apiRequest("/sales/return-edit.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({
          action: "update",
          return_id: row.id,
          quantity: normalizeBengaliDigits(quantity),
          return_date: returnDate,
        }),
      });
      showToast("success", response.message);
      onSaved();
      onClose();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop customer-return-edit-backdrop">
      <section aria-labelledby="customer-return-edit-title" aria-modal="true" className="product-modal customer-return-edit-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><RotateCcw size={22} /></span>
          <div>
            <h2 id="customer-return-edit-title">কাস্টমার রিটার্ন সম্পাদনা</h2>
            <p>{row.return_invoice_number || `রিটার্ন #${row.return_sale_id}`} · {row.product_name}</p>
          </div>
          <button aria-label="রিটার্ন সম্পাদনা বন্ধ করুন" className="product-modal-close" disabled={saving} onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form onSubmit={saveReturn}>
          <div className="product-form-grid">
            <label className="product-form-field">
              <span className="product-field-label">ফেরতের তারিখ</span>
              <input className="product-field-control" max={today} onChange={(event) => setReturnDate(event.target.value)} required type="date" value={returnDate} />
            </label>
            <label className="product-form-field">
              <span className="product-field-label">ফেরত পরিমাণ ({row.unit || "ইউনিট"})</span>
              <input autoComplete="off" className="product-field-control" inputMode="decimal" maxLength={13} onChange={(event) => setQuantity(normalizeBengaliDigits(event.target.value))} pattern={BENGALI_QUANTITY_PATTERN} required type="text" value={formatBengaliDigits(quantity)} />
            </label>
            <div className="product-form-field">
              <span className="product-field-label">একক বিক্রয়মূল্য</span>
              <span className="product-field-control customer-return-edit-price">৳ {formatReportUnitPriceMoney(row.unit_price)}</span>
            </div>
          </div>
          <p className="customer-return-edit-note">মূল বিক্রয়মূল্য অপরিবর্তিত থাকবে। নতুন পরিমাণ অনুযায়ী ফেরতের মোট ও স্টকের হিসাব আপডেট হবে।</p>
          <div className="product-form-actions">
            <span>{row.original_invoice_number ? `মূল বিক্রয় বিল: ${row.original_invoice_number}` : "মূল বিক্রয় বিল"}</span>
            <div>
              <button className="product-cancel-button" disabled={saving} onClick={onClose} type="button">বাতিল</button>
              <button className="product-save-button" disabled={saving} type="submit">{saving ? <span className="button-spinner" /> : <Save size={16} />} সংরক্ষণ</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}

function CustomerReturnsReportPanel({
  token,
  shopId,
  shop,
  printedBy,
  onClose,
  onChanged,
  showToast,
  canEdit,
  canDelete,
  isAdmin = false,
  initialDate = "",
}) {
  const today = localDateInputValue();
  const [filters, setFilters] = useState({
    date_from: initialDate || `${today.slice(0, 7)}-01`,
    date_to: initialDate || today,
    search: "",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [editingReturn, setEditingReturn] = useState(null);
  const [deletingReturnId, setDeletingReturnId] = useState(null);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(filters);
      const response = await apiRequest(`/sales/returns-report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  async function openReceipt(row) {
    setLoadingReceiptId(row.return_sale_id);
    try {
      const response = await apiRequest(`/sales/receipt.php?id=${encodeURIComponent(row.return_sale_id)}`, { token, shopId });
      setReceipt(response.data.sale);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function deleteReturn(row) {
    const label = `${row.product_name} · ${row.return_invoice_number || `রিটার্ন #${row.return_sale_id}`}`;
    if (!window.confirm(`“${label}” পণ্য-ফেরত লাইনটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(label, showToast);
    if (!reason) return;
    setDeletingReturnId(row.id);
    try {
      const response = await apiRequest("/sales/return-edit.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ action: "delete", return_id: row.id, reason }),
      });
      showToast("success", response.message);
      onChanged();
      await loadReport();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setDeletingReturnId(null);
    }
  }

  function printReport() {
    requestAnimationFrame(() => window.print());
  }

  return (
    <div className={`product-modal-backdrop stock-report-backdrop${receipt ? " sales-report-receipt-open" : ""}`}>
      <section aria-labelledby="customer-returns-report-title" aria-modal="true" className="product-modal stock-report-modal customer-returns-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><RotateCcw size={22} /></span>
          <div><h2 id="customer-returns-report-title">কাস্টমার রিটার্ন রিপোর্ট</h2><p>তারিখ অনুযায়ী ফেরত আসা পণ্যের হিসাব দেখুন।</p></div>
          <button aria-label="কাস্টমার রিটার্ন রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="sales-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>কাস্টমার / বিল / পণ্য</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="কাস্টমার, বিল বা পণ্যের নাম" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <Search size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report?.rows?.length} onClick={printReport} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading customer-ledger-print-heading">
          <ShopPrintHeader shop={shop} />
          <h2>কাস্টমার রিটার্ন রিপোর্ট</h2>
          {report ? <p>{formatBengaliReportDate(report.date_from)} — {formatBengaliReportDate(report.date_to)}</p> : null}
        </div>
        {report ? (
          <>
            <div className="cashbook-summary-grid customer-payments-report-summary customer-returns-report-summary">
              <article><span>মোট রিটার্ন</span><strong className="customer-returns-total-amount">৳&nbsp;{formatReportMoney(report.summary.total_amount)}</strong></article>
              <article><span>মোট রেকর্ড</span><strong>{reportCountFormatter.format(report.summary.total_count)}টি</strong></article>
              <article><span>ফেরত পরিমাণ</span><strong>{formatReceiptQuantity(report.summary.total_quantity)}</strong></article>
            </div>
            {report.truncated ? <p className="user-management-note">অনেক রেকর্ড থাকায় প্রথম ৫০০টি দেখানো হয়েছে। ছোট তারিখসীমা বা অনুসন্ধান ব্যবহার করুন।</p> : null}
            <div className="stock-report-table-wrap customer-returns-report-table-wrap">
              <table className="stock-report-table customer-returns-report-table">
                <thead><tr>
                  <th>তারিখ</th><th>মূল বিক্রয় বিল</th><th>কাস্টমার</th><th>পণ্য</th>
                  <th>পরিমাণ</th><th>একক মূল্য (৳)</th><th>ফেরত (৳)</th><th>অপারেটর</th>
                  <th className="no-print">অ্যাকশন</th>
                </tr></thead>
                <tbody>
                  {report.rows.length ? report.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatBengaliReportDate(row.return_date)}</td>
                      <td>{row.original_invoice_number || "—"}</td>
                      <td>{row.customer_name}</td>
                      <td>{row.product_name}</td>
                      <td>{formatReceiptQuantity(row.quantity)} {row.unit || ""}</td>
                      <td>{formatReportUnitPriceMoney(row.unit_price)}</td>
                      <td>{formatReportMoney(row.line_total)}</td>
                      <td>{row.operator_name}</td>
                      <td className="no-print">
                        <details className="sales-report-action-menu">
                          <summary className="user-action-button" aria-label={`${row.product_name} রিটার্ন অ্যাকশন`}>
                            {loadingReceiptId === row.return_sale_id || deletingReturnId === row.id ? <span className="button-spinner" /> : <MoreHorizontal size={16} />}
                            অ্যাকশন
                          </summary>
                          <div className="sales-report-action-options">
                            <button disabled={loadingReceiptId !== null || deletingReturnId !== null} onClick={() => openReceipt(row)} type="button"><Printer size={14} /> মেমো</button>
                            {canEdit ? <button disabled={loadingReceiptId !== null || deletingReturnId !== null || !row.can_manage} onClick={() => setEditingReturn(row)} title={row.can_manage ? undefined : "এই পুরোনো বিক্রয়ের FIFO কস্ট-তথ্য নেই; সম্পাদনা করা যাবে না।"} type="button"><Pencil size={14} /> এডিট</button> : null}
                            {canDelete ? <button className="sales-report-delete-action" disabled={loadingReceiptId !== null || deletingReturnId !== null || !row.can_manage} onClick={() => deleteReturn(row)} title={row.can_manage ? undefined : "এই পুরোনো বিক্রয়ের FIFO কস্ট-তথ্য নেই; মুছা যাবে না।"} type="button"><Trash2 size={14} /> ডিলিট</button> : null}
                          </div>
                        </details>
                      </td>
                    </tr>
                  )) : <tr><td className="stock-report-empty" colSpan={9}>{loading ? "রিপোর্ট তৈরি হচ্ছে..." : "এই তারিখসীমায় কোনো কাস্টমার রিটার্ন নেই।"}</td></tr>}
                </tbody>
                {report.rows.length ? <tfoot>
                  <tr><td className="report-end-footer" colSpan={9}>— সমাপ্ত —</td></tr>
                </tfoot> : null}
              </table>
            </div>
            <ReportPrintFooter printedBy={printedBy} show={report.rows.length > 0} />
          </>
        ) : loading ? <div className="user-list-empty"><span className="button-spinner" /> রিপোর্ট তৈরি হচ্ছে...</div> : null}
      </section>
      {receipt ? <SalesReceiptMemo receipt={receipt} shop={shop} onClose={() => setReceipt(null)} showToast={showToast} isAdmin={isAdmin} /> : null}
      {editingReturn ? (
        <CustomerReturnEditForm
          onClose={() => setEditingReturn(null)}
          onSaved={() => {
            onChanged();
            loadReport();
          }}
          row={editingReturn}
          shopId={shopId}
          showToast={showToast}
          token={token}
        />
      ) : null}
    </div>
  );
}

function PurchaseReportPanel({
  token,
  shopId,
  shop,
  onClose,
  onChanged,
  showToast,
  printedBy,
  canEdit,
  canDelete,
  canCreateSupplier = false,
}) {
  const formatMoney = formatReportMoney;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [filters, setFilters] = useState({
    date_from: today,
    date_to: today,
    supplier_id: "",
    destination: "",
    search: "",
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [purchaseReceipt, setPurchaseReceipt] = useState(null);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [loadingPurchaseMemoId, setLoadingPurchaseMemoId] = useState(null);
  const [deletingPurchaseId, setDeletingPurchaseId] = useState(null);

  async function loadReport(event) {
    if (event) event.preventDefault();
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
      const response = await apiRequest(`/purchases/report.php?${query.toString()}`, { token, shopId });
      setReport(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  async function openPurchaseMemo(bill) {
    setLoadingPurchaseMemoId(bill.id);
    try {
      const response = await apiRequest(`/purchases/receipt.php?id=${encodeURIComponent(bill.id)}`, { token, shopId });
      setPurchaseReceipt(response.data.purchase);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingPurchaseMemoId(null);
    }
  }

  async function deletePurchase(bill) {
    const billLabel = bill.bill_number || `ক্রয় #${bill.id}`;
    if (!window.confirm(`“${billLabel}” ক্রয় চালানটি মুছে ফেলবেন?`)) return;
    const reason = promptDeletionReason(`${billLabel} ক্রয় চালান`, showToast);
    if (!reason) return;
    setDeletingPurchaseId(bill.id);
    try {
      const response = await apiRequest("/purchases/delete.php", {
        method: "POST",
        token,
        shopId,
        body: JSON.stringify({ purchase_id: bill.id, reason }),
      });
      showToast("success", response.message);
      onChanged();
      await loadReport();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setDeletingPurchaseId(null);
    }
  }

  useEffect(() => {
    loadReport();
  }, [token, shopId]);

  const formatQuantity = (value) => new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(Number(value) || 0);

  return (
    <>
    <div className="product-modal-backdrop stock-report-backdrop">
      <section aria-labelledby="purchase-report-title" aria-modal="true" className="product-modal stock-report-modal purchase-report-modal" role="dialog">
        <header className="product-modal-header no-print">
          <span className="product-modal-icon"><Receipt size={22} /></span>
          <div><h2 id="purchase-report-title">ক্রয় / চালান রিপোর্ট</h2><p>তারিখ, সাপ্লায়ার, গন্তব্য ও চালান অনুযায়ী ক্রয়ের হিসাব দেখুন।</p></div>
          <button aria-label="রিপোর্ট বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <form className="purchase-report-filters no-print" onSubmit={loadReport}>
          <label><span>তারিখ থেকে</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_from: event.target.value }))} required type="date" value={filters.date_from} /></label>
          <label><span>তারিখ পর্যন্ত</span><input className="product-field-control" max={today} onChange={(event) => setFilters((current) => ({ ...current, date_to: event.target.value }))} required type="date" value={filters.date_to} /></label>
          <label><span>সাপ্লায়ার</span><SearchableSelect onChange={(event) => setFilters((current) => ({ ...current, supplier_id: event.target.value }))} options={[{ value: "", label: "সব সাপ্লায়ার" }, ...(report?.suppliers || []).map((supplier) => ({ value: supplier.id, label: `${supplier.supplier_name}${supplier.address ? ` · ${supplier.address}` : ""}` }))]} placeholder="সাপ্লায়ারের নাম বা ঠিকানা লিখে খুঁজুন" value={filters.supplier_id} /></label>
          <label><span>পণ্যের গন্তব্য</span><SearchableSelect onChange={(event) => setFilters((current) => ({ ...current, destination: event.target.value }))} options={[{ value: "", label: "সব গন্তব্য" }, { value: "shop", label: "দোকান" }, { value: "warehouse", label: "গুদাম" }]} placeholder="গন্তব্য লিখে খুঁজুন" value={filters.destination} /></label>
          <label><span>চালান/সাপ্লায়ার/পণ্য</span><input className="product-field-control" maxLength={120} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="নাম, কোড বা চালান নম্বর" value={filters.search} /></label>
          <button className="product-save-button" disabled={loading} type="submit">{loading ? <span className="button-spinner" /> : <BarChart3 size={16} />} রিপোর্ট দেখুন</button>
          <button className="user-action-button cashbook-print-button" disabled={!report} onClick={() => window.print()} type="button"><Printer size={16} /> প্রিন্ট রিপোর্ট</button>
        </form>
        <div className="stock-report-print-heading purchase-report-print-heading">
          <ShopPrintHeader shop={shop} />
          <span>ক্রয় / চালান রিপোর্ট · {report?.date_from || filters.date_from} থেকে {report?.date_to || filters.date_to}</span>
        </div>
        {report ? (
          <div className="purchase-report-summary">
            <div><span>চালান</span><strong>{reportCountFormatter.format(report.summary.bill_count)}টি</strong></div>
            <div><span>মোট ক্রয়</span><strong>৳ {formatMoney(report.summary.total_purchase)}</strong></div>
            <div><span>সাপ্লায়ার রিটার্ন</span><strong>৳ {formatMoney(report.summary.total_returned)}</strong></div>
            <div><span>নিট ক্রয়</span><strong>৳ {formatMoney(report.summary.net_purchase)}</strong></div>
          </div>
        ) : null}
        <div className="stock-report-table-wrap">
          {loading && !report ? <div className="user-list-empty"><span className="button-spinner" /> ক্রয় রিপোর্ট তৈরি হচ্ছে...</div> : report?.bills.length ? (
            <table className="purchase-report-table">
              <thead><tr><th>চালান / তারিখ</th><th>সাপ্লায়ার</th><th>গন্তব্য</th><th>পণ্য</th><th>মোট ক্রয়</th><th>রিটার্ন</th><th>নিট ক্রয়</th><th className="no-print">অ্যাকশন</th></tr></thead>
              <tbody>{report.bills.map((bill) => (
                <tr key={bill.id}>
                  <td><strong>{bill.bill_number || `ক্রয় #${bill.id}`}</strong><small>{bill.purchase_date}</small></td>
                  <td>{bill.supplier_name}</td>
                  <td>{bill.destination_type === "warehouse" ? `গুদাম · ${bill.warehouse_name || ""}` : "দোকান"}</td>
                  <td>
                    <details className="purchase-report-items">
                      <summary>{numberFormatter.format(bill.items.length)}টি পণ্য দেখুন</summary>
                      <div>{bill.items.map((item) => (
                        <span key={item.id}>
                          <strong>{item.product_name}</strong>{item.product_code ? ` · ${item.product_code}` : ""}
                          {" · "}{formatQuantity(item.quantity)} {item.unit || ""}
                          {" × ৳"}<span className="print-money-value">{formatUnitPriceMoney(item.unit_price)}</span>
                          {" = ৳"}<span className="print-money-value">{formatMoney(item.line_total)}</span>
                          {item.returned_quantity > 0 ? ` · ফেরত ${formatQuantity(item.returned_quantity)}` : ""}
                        </span>
                      ))}</div>
                    </details>
                  </td>
                  <td>৳ {formatMoney(bill.total_amount)}</td>
                  <td>৳ {formatMoney(bill.returned_amount)}</td>
                  <td><strong>৳ {formatMoney(bill.net_amount)}</strong></td>
                  <td className="no-print">
                    <details className="sales-report-action-menu">
                      <summary className="user-action-button" aria-label={`${bill.bill_number || `ক্রয় #${bill.id}`} চালান অ্যাকশন`}>
                        {loadingPurchaseMemoId === bill.id || deletingPurchaseId === bill.id ? <span className="button-spinner" /> : <MoreHorizontal size={16} />}
                        অ্যাকশন
                      </summary>
                      <div className="sales-report-action-options">
                        <button disabled={loadingPurchaseMemoId !== null || deletingPurchaseId !== null} onClick={() => openPurchaseMemo(bill)} type="button"><Printer size={14} /> মেমো</button>
                        {canEdit ? <button disabled={loadingPurchaseMemoId !== null || deletingPurchaseId !== null} onClick={() => setEditingPurchase(bill)} type="button"><Pencil size={14} /> এডিট</button> : null}
                        {canDelete ? <button className="sales-report-delete-action" disabled={loadingPurchaseMemoId !== null || deletingPurchaseId !== null} onClick={() => deletePurchase(bill)} type="button"><Trash2 size={14} /> ডিলিট</button> : null}
                      </div>
                    </details>
                  </td>
                </tr>
              ))}</tbody>
              <tfoot>
                <tr><td className="report-end-footer" colSpan="8">— সমাপ্ত —</td></tr>
              </tfoot>
            </table>
          ) : report ? <div className="user-list-empty">এই ফিল্টারে কোনো ক্রয় চালান পাওয়া যায়নি।</div> : null}
        </div>
        <ReportPrintFooter printedBy={printedBy} show={Boolean(report)} />
      </section>
    </div>
    {purchaseReceipt ? <ActivityReceiptMemo receipt={purchaseReceipt} type="purchase" shop={shop} onClose={() => setPurchaseReceipt(null)} /> : null}
    {editingPurchase ? (
      <PurchaseForm
        canCreateSupplier={canCreateSupplier}
        initialPurchase={editingPurchase}
        onClose={() => setEditingPurchase(null)}
        onDataChanged={onChanged}
        onSaved={() => {
          setEditingPurchase(null);
          onChanged();
          loadReport();
        }}
        showToast={showToast}
        shopId={shopId}
        token={token}
      />
    ) : null}
    </>
  );
}

const USER_MENU_OPTIONS = [
  { key: "overview", label: "ওভারভিউ" },
  { key: "setup", label: "সেটআপ" },
  { key: "purchase", label: "ক্রয় ও স্টক" },
  { key: "sales", label: "বিক্রয়" },
  { key: "warranty", label: "ওয়ারেন্টি" },
  { key: "banking", label: "অন্যান্য হিসাব" },
  { key: "reports", label: "রিপোর্ট" },
];

const EMPTY_USER_FORM = {
  username: "",
  display_name: "",
  role: "staff",
  shop_id: "",
  password: "",
  permissions: ["overview", "setup"],
};

function UserManagementPanel({ token, shops, selectedShopId, onClose, onDataChanged, showToast }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_USER_FORM);

  async function loadUsers() {
    setLoading(true);
    try {
      const response = await apiRequest("/users/list.php", { token });
      setUsers(response.data.users);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  function startCreate() {
    setEditingUser(false);
    setForm({
      ...EMPTY_USER_FORM,
      shop_id: String(selectedShopId || ""),
      permissions: [...EMPTY_USER_FORM.permissions],
    });
  }

  function startEdit(user) {
    setEditingUser(user);
    setForm({
      username: user.username,
      display_name: user.display_name,
      role: user.role,
      shop_id: String(user.shop_id || ""),
      password: "",
      permissions: [...user.permissions],
    });
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function togglePermission(permission) {
    setForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  }

  async function submitUser(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const isEditing = Boolean(editingUser);
      const response = await apiRequest(
        isEditing ? "/users/update.php" : "/users/create.php",
        {
          method: "POST",
          token,
          body: JSON.stringify({
            ...form,
            ...(isEditing ? { id: editingUser.id } : {}),
          }),
        },
      );
      showToast("success", response.message);
      setEditingUser(null);
      await loadUsers();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deactivateUser(user) {
    if (!window.confirm(`“${user.display_name}” অ্যাকাউন্টটি নিষ্ক্রিয় করবেন? আগের হিসাব মুছে যাবে না।`)) {
      return;
    }
    const reason = promptDeletionReason(`${user.display_name} ইউজার`, showToast);
    if (!reason) return;
    try {
      const response = await apiRequest("/users/delete.php", {
        method: "POST",
        token,
        body: JSON.stringify({ id: user.id, reason }),
      });
      showToast("success", response.message);
      await loadUsers();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  async function reactivateUser(user) {
    try {
      const response = await apiRequest("/users/activate.php", {
        method: "POST",
        token,
        body: JSON.stringify({ id: user.id }),
      });
      showToast("success", response.message);
      await loadUsers();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section
        aria-labelledby="user-management-title"
        aria-modal="true"
        className="product-modal user-management-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><ShieldCheck size={22} /></span>
          <div>
            <h2 id="user-management-title">ইউজার ও পারমিশন</h2>
            <p>কর্মচারীর অ্যাকাউন্ট, মেনু প্রবেশাধিকার ও কাজের অনুমতি পরিচালনা করুন।</p>
          </div>
          <button
            aria-label="ইউজার ব্যবস্থাপনা বন্ধ করুন"
            className="product-modal-close"
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {editingUser !== null ? (
          <form className="product-form" onSubmit={submitUser}>
            <div className="product-form-grid">
              <label className="product-form-field">
                <span className="product-field-label">ইউজারনেম</span>
                <input
                  autoComplete="username"
                  className="product-field-control"
                  maxLength={80}
                  name="username"
                  onChange={updateField}
                  pattern="[A-Za-z0-9._\\x2d]{3,80}"
                  required
                  value={form.username}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">নাম</span>
                <input
                  className="product-field-control"
                  maxLength={120}
                  name="display_name"
                  onChange={updateField}
                  required
                  value={form.display_name}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">রোল</span>
                <SearchableSelect
                  className="product-field-control product-select-control"
                  id="user-role"
                  name="role"
                  onChange={updateField}
                  options={[
                    { value: "staff", label: "কর্মচারী" },
                    { value: "manager", label: "ম্যানেজার" },
                  ]}
                  placeholder="রোল লিখে খুঁজুন"
                  value={form.role}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">কোন দোকানে কাজ করবে?</span>
                <SearchableSelect
                  className="product-field-control product-select-control"
                  id="user-shop-id"
                  name="shop_id"
                  onChange={updateField}
                  options={[
                    { value: "", label: "দোকান নির্বাচন করুন" },
                    ...shops.map((shop) => ({ value: shop.id, label: shop.shop_name })),
                  ]}
                  placeholder="দোকানের নাম লিখে খুঁজুন"
                  required
                  value={form.shop_id}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">
                  {editingUser ? "নতুন পাসওয়ার্ড" : "পাসওয়ার্ড"}
                  {editingUser ? <span className="optional-label">ফাঁকা রাখলে অপরিবর্তিত</span> : null}
                </span>
                <input
                  autoComplete="new-password"
                  className="product-field-control"
                  minLength={8}
                  name="password"
                  onChange={updateField}
                  required={!editingUser}
                  type="password"
                  value={form.password}
                />
              </label>
            </div>

            <div className="user-permission-group">
              <div className="user-permission-heading">
                <strong>কোন কোন মেনু ব্যবহার করতে পারবে?</strong>
                <span>টিক চিহ্ন দিয়ে প্রবেশাধিকার দিন</span>
              </div>
              <div className="user-permission-grid">
                {USER_MENU_OPTIONS.map(({ key, label }) => (
                  <label className="permission-choice" key={key}>
                    <input
                      checked={form.permissions.includes(key)}
                      onChange={() => togglePermission(key)}
                      type="checkbox"
                    />
                    <span className="permission-checkmark" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="user-permission-group user-action-permissions">
              <div className="user-permission-heading">
                <strong>তথ্য পরিবর্তনের অনুমতি</strong>
                <span>ভবিষ্যতের এডিট ও ডিলিট সুবিধার জন্য</span>
              </div>
              <div className="user-permission-grid">
                {[
                  ["can_edit", "এডিট করতে পারবে"],
                  ["can_delete", "ডিলিট করতে পারবে"],
                ].map(([key, label]) => (
                  <label className="permission-choice" key={key}>
                    <input
                      checked={form.permissions.includes(key)}
                      onChange={() => togglePermission(key)}
                      type="checkbox"
                    />
                    <span className="permission-checkmark" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <footer className="product-form-actions">
              <span>পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন</span>
              <div>
                <button
                  className="product-cancel-button"
                  disabled={saving}
                  onClick={() => setEditingUser(null)}
                  type="button"
                >
                  বাতিল
                </button>
                <button className="product-save-button" disabled={saving} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="user-list-content">
            <div className="user-list-toolbar">
              <span>দোকানের ব্যবহারকারী ও তাদের প্রবেশাধিকার</span>
              <button className="product-save-button" onClick={startCreate} type="button">
                <UserPlus size={17} /> নতুন ইউজার
              </button>
            </div>
            {loading ? (
              <div className="user-list-empty"><span className="button-spinner" /> ইউজার তালিকা লোড হচ্ছে...</div>
            ) : users.length === 0 ? (
              <div className="user-list-empty">কোনো ইউজার পাওয়া যায়নি।</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-management-table">
                  <thead>
                    <tr>
                      <th>নাম / ইউজারনেম</th>
                      <th>ধরন / দোকান</th>
                      <th>মেনু ও কাজের অনুমতি</th>
                      <th>অবস্থা</th>
                      <th>অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const isOwner = user.role === "owner";
                      const allowedMenus = USER_MENU_OPTIONS
                        .filter(({ key }) => user.permissions.includes(key))
                        .map(({ label }) => label);
                      return (
                        <tr className={user.is_active ? "" : "user-management-row-disabled"} key={user.id}>
                          <td>
                            <strong>{user.display_name}</strong>
                            <span className="user-table-secondary">{user.username}</span>
                          </td>
                          <td>
                            <span>{isOwner ? "System Admin" : user.role === "manager" ? "ম্যানেজার" : "কর্মচারী"}</span>
                            <span className="user-table-secondary">{user.shop_name || "—"}</span>
                          </td>
                          <td className="user-table-permissions">
                            {isOwner ? "সব মেনু ও কাজের পূর্ণ অনুমতি" : allowedMenus.length ? allowedMenus.join(" · ") : "কোনো মেনু অনুমতি নেই"}
                            {!isOwner && user.permissions.includes("can_edit") ? " · এডিট" : ""}
                            {!isOwner && user.permissions.includes("can_delete") ? " · ডিলিট" : ""}
                          </td>
                          <td>
                            <span className={`user-status ${user.is_active ? "user-status-active" : ""}`}>
                              {user.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                            </span>
                          </td>
                          <td>
                            {!isOwner ? (
                              <div className="user-list-actions">
                                <button
                                  aria-label={`${user.display_name} সম্পাদনা করুন`}
                                  className="user-action-button product-action-edit"
                                  onClick={() => startEdit(user)}
                                  title="এডিট"
                                  type="button"
                                >
                                  <Pencil size={16} />
                                </button>
                                {user.is_active ? (
                                  <button
                                    aria-label={`${user.display_name} নিষ্ক্রিয় করুন`}
                                    className="user-action-button user-action-delete product-action-trash"
                                    onClick={() => deactivateUser(user)}
                                    title="নিষ্ক্রিয় করুন"
                                    type="button"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                ) : (
                                  <button
                                    aria-label={`${user.display_name} সক্রিয় করুন`}
                                    className="user-action-button product-action-activate"
                                    onClick={() => reactivateUser(user)}
                                    title="সক্রিয় করুন"
                                    type="button"
                                  >
                                    <UserPlus size={16} />
                                  </button>
                                )}
                              </div>
                            ) : <span className="user-table-secondary">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="user-management-note">
              নিষ্ক্রিয় করলে ইউজার লগইন করতে পারবে না, তবে তার করা আগের হিসাব মুছে যাবে না।
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function ShopManagementPanel({ token, shops, maxShops, onClose, onChanged, showToast }) {
  const [editingShop, setEditingShop] = useState(null);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState({
    shop_name: "",
    sale_location_name: "",
    memo_heading: "",
    address: "",
    contact_number: "",
  });

  function startCreate() {
    setEditingShop(false);
    setValues({ shop_name: "", sale_location_name: "", memo_heading: "", address: "", contact_number: "" });
  }

  function startEdit(shop) {
    setEditingShop(shop);
    setValues({
      shop_name: shop.shop_name,
      sale_location_name: shop.sale_location_name || "",
      memo_heading: shop.memo_heading || "",
      address: shop.address || "",
      contact_number: shop.contact_number || "",
    });
  }

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function submitShop(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const isEditing = Boolean(editingShop);
      const response = await apiRequest(
        isEditing ? "/shops/update.php" : "/shops/create.php",
        {
          method: "POST",
          token,
          body: JSON.stringify({
            ...values,
            ...(isEditing ? { id: editingShop.id } : {}),
          }),
        },
      );
      showToast("success", response.message);
      const createdShopId = response.data.shop?.id;
      setEditingShop(null);
      await onChanged(createdShopId);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="product-modal-backdrop">
      <section
        aria-labelledby="shop-management-title"
        aria-modal="true"
        className="product-modal user-management-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><Store size={22} /></span>
          <div>
            <h2 id="shop-management-title">দোকান পরিচালনা</h2>
            <p>সর্বোচ্চ {numberFormatter.format(maxShops)}টি দোকান; প্রতিটি দোকানের বিক্রয় স্থানের নাম, মেমো ও যোগাযোগের তথ্য আলাদা।</p>
          </div>
          <button
            aria-label="দোকান পরিচালনা বন্ধ করুন"
            className="product-modal-close"
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {editingShop !== null ? (
          <form className="product-form" onSubmit={submitShop}>
            <div className="product-form-grid">
              <label className="product-form-field">
                <span className="product-field-label">দোকানের নাম</span>
                <input
                  autoComplete="organization"
                  className="product-field-control"
                  maxLength={180}
                  name="shop_name"
                  onChange={updateField}
                  required
                  value={values.shop_name}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">পণ্য বিক্রির স্থানের নাম</span>
                <input
                  autoComplete="off"
                  className="product-field-control"
                  maxLength={180}
                  name="sale_location_name"
                  onChange={updateField}
                  placeholder="যেমন: দোকান-১ (বাবুল)"
                  required
                  value={values.sale_location_name}
                />
                <small>এই নামটি শুধু নতুন বিক্রয় ফর্মের “পণ্য বিক্রির স্থান” হিসেবে দেখাবে।</small>
              </label>
              <label className="product-form-field">
                <span className="product-field-label">মেমো হেডিং</span>
                <input
                  className="product-field-control"
                  maxLength={180}
                  name="memo_heading"
                  onChange={updateField}
                  placeholder="ফাঁকা রাখলে দোকানের নাম ব্যবহার হবে"
                  value={values.memo_heading}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">যোগাযোগের তথ্য / ফোন নম্বর</span>
                <input
                  className="product-field-control"
                  maxLength={120}
                  name="contact_number"
                  onChange={updateField}
                  placeholder="ফোন: ০২৩৩৪৪-৭৪৫৯৮, ০১৮৯৩-৩৯৪৯০১; দোকান: ০১৮১৯-৬৪৮১৮১, ০১৬১৯-৬৪৮১৮১"
                  value={values.contact_number}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">দোকানের ঠিকানা</span>
                <input
                  autoComplete="street-address"
                  className="product-field-control"
                  maxLength={255}
                  name="address"
                  onChange={updateField}
                  value={values.address}
                />
              </label>
            </div>
            <footer className="product-form-actions">
              <span>{shops.length}/{numberFormatter.format(maxShops)}টি দোকান</span>
              <div>
                <button
                  className="product-cancel-button"
                  disabled={saving}
                  onClick={() => setEditingShop(null)}
                  type="button"
                >
                  বাতিল
                </button>
                <button className="product-save-button" disabled={saving} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : "দোকান সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="user-list-content">
            <div className="user-list-toolbar">
              <span>{shops.length}/{numberFormatter.format(maxShops)}টি দোকান খোলা হয়েছে</span>
              {shops.length < maxShops ? (
                <button className="product-save-button" onClick={startCreate} type="button">
                  <UserPlus size={17} /> নতুন দোকান
                </button>
              ) : null}
            </div>
            <div className="user-table-wrap shop-management-table-wrap">
              <table className="user-management-table shop-management-table">
                <thead>
                  <tr>
                    <th scope="col">ক্রম</th>
                    <th scope="col">দোকানের নাম</th>
                    <th scope="col">মেমো হেডিং</th>
                    <th scope="col">ঠিকানা</th>
                    <th scope="col">যোগাযোগ</th>
                    <th scope="col">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody>
                  {shops.map((shop, index) => (
                    <tr key={shop.id}>
                      <td>{index + 1}</td>
                      <td><strong>{shop.shop_name}</strong></td>
                      <td>{shop.memo_heading || shop.shop_name}</td>
                      <td>{shop.address || "ঠিকানা দেওয়া হয়নি"}</td>
                      <td>{shop.contact_number || "—"}</td>
                      <td>
                        <div className="user-list-actions">
                          <button aria-label={`${shop.shop_name} এডিট করুন`} className="user-action-button product-action-edit" onClick={() => startEdit(shop)} title="এডিট" type="button">
                            <Pencil size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {shops.length >= maxShops ? (
              <p className="user-management-note">
                সর্বোচ্চ {numberFormatter.format(maxShops)}টি দোকান খোলা আছে। নতুন দোকানের সীমা বাড়াতে ডেভেলপারের অনুমোদন নিতে হবে।
              </p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function WarehouseManagementPanel({ token, onClose, onDataChanged, showToast }) {
  const [warehouses, setWarehouses] = useState([]);
  const [maxWarehouses, setMaxWarehouses] = useState(6);
  const [loading, setLoading] = useState(true);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState(null);
  const [values, setValues] = useState({
    warehouse_name: "",
    address: "",
    contact_number: "",
  });

  async function loadWarehouses() {
    setLoading(true);
    try {
      const response = await apiRequest("/warehouses/list.php?include_inactive=1", { token });
      setWarehouses(response.data.warehouses);
      setMaxWarehouses(response.data.max_warehouses);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWarehouses();
  }, []);

  function startCreate() {
    setValues({ warehouse_name: "", address: "", contact_number: "" });
    setEditingWarehouse(false);
  }

  function startEdit(warehouse) {
    setValues({
      warehouse_name: warehouse.warehouse_name,
      address: warehouse.address || "",
      contact_number: warehouse.contact_number || "",
    });
    setEditingWarehouse(warehouse);
  }

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function submitWarehouse(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const isEditing = Boolean(editingWarehouse);
      const response = await apiRequest(
        isEditing ? "/warehouses/update.php" : "/warehouses/create.php",
        {
          method: "POST",
          token,
          body: JSON.stringify({
            ...values,
            ...(isEditing ? { id: editingWarehouse.id } : {}),
          }),
        },
      );
      showToast("success", response.message);
      setEditingWarehouse(null);
      await loadWarehouses();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleWarehouseStatus(warehouse) {
    setStatusBusyId(warehouse.id);
    try {
      const response = await apiRequest("/warehouses/update.php", {
        method: "POST",
        token,
        body: JSON.stringify({
          id: warehouse.id,
          warehouse_name: warehouse.warehouse_name,
          address: warehouse.address || "",
          contact_number: warehouse.contact_number || "",
          is_active: !warehouse.is_active,
        }),
      });
      showToast("success", response.message);
      await loadWarehouses();
      onDataChanged();
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setStatusBusyId(null);
    }
  }

  const activeWarehouseCount = warehouses.filter((warehouse) => warehouse.is_active).length;

  return (
    <div className="product-modal-backdrop">
      <section
        aria-labelledby="warehouse-management-title"
        aria-modal="true"
        className="product-modal user-management-modal"
        role="dialog"
      >
        <header className="product-modal-header">
          <span className="product-modal-icon"><Boxes size={22} /></span>
          <div>
            <h2 id="warehouse-management-title">গুদাম সেটআপ</h2>
            <p>সব দোকানের ক্রয় ও স্টক ব্যবস্থাপনায় ব্যবহারযোগ্য সর্বোচ্চ {numberFormatter.format(maxWarehouses)}টি গুদাম।</p>
          </div>
          <button
            aria-label="গুদাম সেটআপ বন্ধ করুন"
            className="product-modal-close"
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        {editingWarehouse !== null ? (
          <form className="product-form" onSubmit={submitWarehouse}>
            <div className="product-form-grid">
              <label className="product-form-field">
                <span className="product-field-label">গুদামের নাম</span>
                <input
                  autoComplete="organization"
                  className="product-field-control product-required-field"
                  maxLength={180}
                  name="warehouse_name"
                  onChange={updateField}
                  required
                  value={values.warehouse_name}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">যোগাযোগের তথ্য / ফোন নম্বর</span>
                <input
                  className="product-field-control"
                  maxLength={120}
                  name="contact_number"
                  onChange={updateField}
                  placeholder="ফোন: ০১৭১২৩৪৫৬৭৮"
                  value={values.contact_number}
                />
              </label>
              <label className="product-form-field">
                <span className="product-field-label">গুদামের ঠিকানা</span>
                <input
                  autoComplete="street-address"
                  className="product-field-control"
                  maxLength={255}
                  name="address"
                  onChange={updateField}
                  value={values.address}
                />
              </label>
            </div>
            <footer className="product-form-actions">
              <span>{numberFormatter.format(activeWarehouseCount)}/{numberFormatter.format(maxWarehouses)}টি সক্রিয় গুদাম</span>
              <div>
                <button
                  className="product-cancel-button"
                  disabled={saving}
                  onClick={() => setEditingWarehouse(null)}
                  type="button"
                >
                  বাতিল
                </button>
                <button className="product-save-button" disabled={saving} type="submit">
                  {saving ? <span className="button-spinner" /> : <Save size={17} />}
                  {saving ? "সংরক্ষণ হচ্ছে..." : "গুদাম সংরক্ষণ"}
                </button>
              </div>
            </footer>
          </form>
        ) : (
          <div className="user-list-content">
            <div className="user-list-toolbar">
              <span>{numberFormatter.format(activeWarehouseCount)}/{numberFormatter.format(maxWarehouses)}টি গুদাম সক্রিয় · সব দোকানের জন্য</span>
              {activeWarehouseCount < maxWarehouses ? (
                <button className="product-save-button" onClick={startCreate} type="button">
                  <UserPlus size={17} /> নতুন গুদাম
                </button>
              ) : null}
            </div>
            {loading ? (
              <div className="user-list-empty"><span className="button-spinner" /> গুদামের তালিকা লোড হচ্ছে...</div>
            ) : warehouses.length === 0 ? (
              <div className="user-list-empty">এখনো কোনো গুদাম যোগ করা হয়নি।</div>
            ) : (
              <div className="user-table-wrap warehouse-management-table-wrap">
                <table className="user-management-table warehouse-management-table">
                  <thead>
                    <tr>
                      <th scope="col">ক্রম</th>
                      <th scope="col">গুদামের নাম</th>
                      <th scope="col">ঠিকানা</th>
                      <th scope="col">যোগাযোগ</th>
                      <th scope="col">অবস্থা</th>
                      <th scope="col">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouses.map((warehouse, index) => (
                      <tr key={warehouse.id}>
                        <td>{index + 1}</td>
                        <td><strong>{warehouse.warehouse_name}</strong></td>
                        <td>{warehouse.address || "ঠিকানা দেওয়া হয়নি"}</td>
                        <td>{warehouse.contact_number || "—"}</td>
                        <td>
                          <span className={`warehouse-status-badge ${warehouse.is_active ? "warehouse-status-active" : "warehouse-status-inactive"}`}>
                            {warehouse.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                          </span>
                        </td>
                        <td>
                          <div className="user-list-actions">
                            <button aria-label={`${warehouse.warehouse_name} এডিট করুন`} className="user-action-button product-action-edit warehouse-action-edit" onClick={() => startEdit(warehouse)} title="এডিট" type="button">
                              <Pencil size={16} />
                            </button>
                            <button
                              aria-label={`${warehouse.warehouse_name} ${warehouse.is_active ? "নিষ্ক্রিয়" : "সক্রিয়"} করুন`}
                              className={`user-action-button ${warehouse.is_active ? "warehouse-action-deactivate" : "warehouse-action-activate"}`}
                              disabled={statusBusyId === warehouse.id || saving}
                              onClick={() => toggleWarehouseStatus(warehouse)}
                              type="button"
                            >
                              {statusBusyId === warehouse.id
                                ? <span className="button-spinner" />
                                : warehouse.is_active ? <X size={16} /> : <BadgeCheck size={16} />}
                              {warehouse.is_active ? "নিষ্ক্রিয়" : "সক্রিয়"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {activeWarehouseCount >= maxWarehouses ? (
              <p className="user-management-note">
                সর্বোচ্চ {numberFormatter.format(maxWarehouses)}টি গুদাম সক্রিয় আছে। নতুন গুদাম যোগ করতে একটি গুদাম নিষ্ক্রিয় করুন বা সীমা বাড়াতে ডেভেলপারের অনুমোদন নিন।
              </p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function UserPresencePanel({ token, shopId }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return undefined;
    let active = true;
    let timer;

    async function loadPresence() {
      try {
        const response = await apiRequest("/users/presence.php", { token, shopId });
        if (active) {
          setUsers(response.data.users);
          setError("");
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) {
          setLoading(false);
          timer = window.setTimeout(loadPresence, 30_000);
        }
      }
    }

    setLoading(true);
    loadPresence();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token, shopId]);

  const formatDateTime = (value) => {
    if (!value) return "লগইন তথ্য নেই";
    const date = new Date(value.replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("bn-BD", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      numberingSystem: "latn",
    }).format(date);
  };

  return (
    <div className="dashboard-presence" aria-live="polite">
      <div className="dashboard-presence-heading">
        <h3><Users size={16} /> ইউজার উপস্থিতি</h3>
        <span>প্রতি ৩০ সেকেন্ডে আপডেট</span>
      </div>
      {loading ? (
        <div className="dashboard-presence-message"><span className="button-spinner" /> তথ্য লোড হচ্ছে...</div>
      ) : error ? (
        <div className="dashboard-presence-message dashboard-presence-error" role="alert">{error}</div>
      ) : users.length ? (
        <div className="dashboard-presence-list">
          {users.map((presenceUser) => (
            <div className="dashboard-presence-item" key={presenceUser.id}>
              <span className={`presence-status-dot ${presenceUser.is_online ? "presence-online" : ""}`} />
              <div className="dashboard-presence-user">
                <strong>
                  {presenceUser.display_name || presenceUser.username}
                  {!presenceUser.is_active ? " · নিষ্ক্রিয়" : ""}
                </strong>
                <small>শেষ লগইন: {formatDateTime(presenceUser.last_login_at)}</small>
              </div>
              <span className={`presence-status-label ${presenceUser.is_online ? "presence-online-label" : ""}`}>
                {presenceUser.is_online ? "অনলাইন" : "অফলাইন"}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="dashboard-presence-message">এই দোকানে কোনো ইউজার পাওয়া যায়নি।</div>
      )}
    </div>
  );
}

function DeleteAuditLogPanel({ token, onClose, showToast }) {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [entries, setEntries] = useState([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadLogs(searchValue = appliedSearch, pageValue = 1) {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ search: searchValue, page: String(pageValue) });
      const response = await apiRequest(`/audit/deletions.php?${query.toString()}`, { token });
      setEntries(response.data.entries);
      setPage(response.data.page);
      setPageCount(response.data.page_count);
      setTotal(response.data.total);
      setAppliedSearch(searchValue);
    } catch (requestError) {
      setError(requestError.message);
      showToast("error", requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs("", 1);
  }, [token]);

  const entityLabels = {
    product: "পণ্য",
    customer: "কাস্টমার",
    supplier: "সাপ্লায়ার",
    bank_account: "ব্যাংক হিসাব",
    bank_transaction: "ব্যাংক লেনদেন",
    sale: "বিক্রয় মেমো",
    sale_return: "কাস্টমার রিটার্ন",
    purchase: "ক্রয় চালান",
    user: "ইউজার",
  };
  const formatDeletedAt = (value) => {
    const date = new Date(value.replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("bn-BD", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      numberingSystem: "latn",
    }).format(date);
  };

  return (
    <div className="product-modal-backdrop">
      <section aria-labelledby="delete-audit-title" aria-modal="true" className="product-modal user-management-modal delete-audit-modal" role="dialog">
        <header className="product-modal-header">
          <span className="product-modal-icon"><ClipboardList size={22} /></span>
          <div><h2 id="delete-audit-title">ডিলিট লগ</h2><p>কে, কখন, কোন রেকর্ড কী কারণে মুছেছেন—সার্চ করে দেখুন।</p></div>
          <button aria-label="ডিলিট লগ বন্ধ করুন" className="product-modal-close" onClick={onClose} type="button"><X size={20} /></button>
        </header>
        <div className="user-list-content">
          <form className="delete-audit-search" onSubmit={(event) => {
            event.preventDefault();
            loadLogs(search.trim(), 1);
          }}>
            <label className="product-list-search">
              <span>সার্চ</span>
              <input
                className="product-field-control"
                maxLength={120}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="নাম, দোকান, ইউজার বা মুছার কারণ"
                value={search}
              />
            </label>
            <button className="product-save-button search-action-button" disabled={loading} type="submit">
              {loading ? <span className="button-spinner" /> : <Search size={16} />} খুঁজুন
            </button>
          </form>
          <div className="user-list-toolbar">
            <span>মোট {numberFormatter.format(total)}টি রেকর্ড</span>
            <div className="delete-audit-pagination">
              <button className="user-action-button" disabled={loading || page <= 1} onClick={() => loadLogs(appliedSearch, page - 1)} type="button">আগের</button>
              <strong>{numberFormatter.format(page)} / {numberFormatter.format(pageCount)}</strong>
              <button className="user-action-button" disabled={loading || page >= pageCount} onClick={() => loadLogs(appliedSearch, page + 1)} type="button">পরের</button>
            </div>
          </div>
          {error ? (
            <div className="user-list-empty" role="alert">{error}</div>
          ) : loading ? (
            <div className="user-list-empty"><span className="button-spinner" /> ডিলিট লগ লোড হচ্ছে...</div>
          ) : entries.length ? (
            <div className="user-table-wrap delete-audit-table-wrap">
              <table className="user-management-table delete-audit-table">
                <thead><tr><th>সময়</th><th>দোকান</th><th>রেকর্ড</th><th>যিনি মুছেছেন</th><th>কারণ</th></tr></thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDeletedAt(entry.deleted_at)}</td>
                      <td>{entry.shop_name || "—"}</td>
                      <td><strong>{entityLabels[entry.entity_type] || entry.entity_type} · {entry.record_label}</strong><small>রেকর্ড #{entry.record_id}</small></td>
                      <td>{entry.actor_name}<small>@{entry.actor_username}</small></td>
                      <td className="delete-audit-reason">{entry.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="user-list-empty">সার্চের সাথে মেলে এমন ডিলিট লগ নেই।</div>
          )}
        </div>
      </section>
    </div>
  );
}

function DashboardCalculator() {
  const [isOpen, setIsOpen] = useState(false);
  const [display, setDisplay] = useState("0");
  const [storedValue, setStoredValue] = useState(null);
  const [operator, setOperator] = useState(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [lastExpression, setLastExpression] = useState("");
  const [hasError, setHasError] = useState(false);
  const launcherRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (isOpen) closeRef.current?.focus();
  }, [isOpen]);

  function closeCalculator() {
    setIsOpen(false);
    launcherRef.current?.focus();
  }

  function clearCalculator() {
    setDisplay("0");
    setStoredValue(null);
    setOperator(null);
    setWaitingForOperand(false);
    setLastExpression("");
    setHasError(false);
  }

  function formatCalculatorValue(value) {
    return Number.isFinite(value) ? String(Number(value.toPrecision(12))) : null;
  }

  function calculate(left, right, operation) {
    if (operation === "÷" && right === 0) return null;
    const result = operation === "+"
      ? left + right
      : operation === "−"
        ? left - right
        : operation === "×"
          ? left * right
          : left / right;
    return formatCalculatorValue(result);
  }

  function enterDigit(digit) {
    if (hasError) {
      clearCalculator();
      setDisplay(digit === "." ? "0." : digit);
      return;
    }
    setLastExpression("");
    if (waitingForOperand) {
      setDisplay(digit === "." ? "0." : digit);
      setWaitingForOperand(false);
      return;
    }
    if (digit === "." && display.includes(".")) return;
    if (display.replace("-", "").replace(".", "").length >= 16) return;
    if (digit === "." && (display === "0" || display === "-0")) {
      setDisplay(display === "-0" ? "-0." : "0.");
      return;
    }
    if (display === "-0" && digit !== ".") {
      setDisplay(`-${digit}`);
      return;
    }
    setDisplay(display === "0" && digit !== "." ? digit : `${display}${digit}`);
  }

  function chooseOperator(nextOperator) {
    if (hasError) return;
    const currentValue = Number(display);
    if (storedValue !== null && operator && !waitingForOperand) {
      const result = calculate(storedValue, currentValue, operator);
      if (result === null) {
        setDisplay("ত্রুটি");
        setHasError(true);
        setStoredValue(null);
        setOperator(null);
        setWaitingForOperand(true);
        return;
      }
      setDisplay(result);
      setStoredValue(Number(result));
    } else if (storedValue === null) {
      setStoredValue(currentValue);
    }
    setOperator(nextOperator);
    setWaitingForOperand(true);
  }

  function showResult() {
    if (hasError || storedValue === null || !operator || waitingForOperand) return;
    const expression = `${formatCalculatorValue(storedValue)} ${operator} ${display}`;
    const result = calculate(storedValue, Number(display), operator);
    setLastExpression(expression);
    if (result === null) {
      setDisplay("ত্রুটি");
      setHasError(true);
      setStoredValue(null);
      setOperator(null);
    } else {
      setDisplay(result);
    }
    setStoredValue(null);
    setOperator(null);
    setWaitingForOperand(true);
  }

  function deleteLastDigit() {
    if (hasError || waitingForOperand) return;
    setLastExpression("");
    const nextDisplay = display.slice(0, -1);
    setDisplay(!nextDisplay || nextDisplay === "-" ? "0" : nextDisplay);
  }

  const calculationExpression = storedValue !== null && operator
    ? `${formatCalculatorValue(storedValue)} ${operator}${waitingForOperand ? "" : ` ${display}`}`
    : lastExpression;

  function handleCalculatorKeyDown(event) {
    if (!isOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeCalculator();
    } else if (/^[0-9]$/.test(event.key) || event.key === ".") {
      event.preventDefault();
      enterDigit(event.key);
    } else if (["+", "-", "*", "/"].includes(event.key)) {
      event.preventDefault();
      chooseOperator({ "+": "+", "-": "−", "*": "×", "/": "÷" }[event.key]);
    } else if (event.key === "Enter" || event.key === "=") {
      event.preventDefault();
      showResult();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      deleteLastDigit();
    } else if (event.key.toLowerCase() === "c") {
      event.preventDefault();
      clearCalculator();
    }
  }

  const calculatorButtons = [
    { label: "C", action: clearCalculator, style: "calculator-function", description: "সব মুছুন" },
    { label: "±", action: () => {
      if (hasError) return;
      setLastExpression("");
      setDisplay(String(Number(display) * -1));
    }, style: "calculator-function", description: "চিহ্ন বদলান" },
    { label: "%", action: () => {
      if (hasError) return;
      setLastExpression("");
      setDisplay(formatCalculatorValue(Number(display) / 100) || "0");
    }, style: "calculator-function", description: "শতকরা" },
    { label: "÷", action: () => chooseOperator("÷"), style: "calculator-operator", description: "ভাগ" },
    { label: "7", action: () => enterDigit("7") },
    { label: "8", action: () => enterDigit("8") },
    { label: "9", action: () => enterDigit("9") },
    { label: "×", action: () => chooseOperator("×"), style: "calculator-operator", description: "গুণ" },
    { label: "4", action: () => enterDigit("4") },
    { label: "5", action: () => enterDigit("5") },
    { label: "6", action: () => enterDigit("6") },
    { label: "−", action: () => chooseOperator("−"), style: "calculator-operator", description: "বিয়োগ" },
    { label: "1", action: () => enterDigit("1") },
    { label: "2", action: () => enterDigit("2") },
    { label: "3", action: () => enterDigit("3") },
    { label: "+", action: () => chooseOperator("+"), style: "calculator-operator", description: "যোগ" },
    { label: "⌫", action: deleteLastDigit, style: "calculator-function", description: "শেষ অঙ্ক মুছুন" },
    { label: "0", action: () => enterDigit("0") },
    { label: ".", action: () => enterDigit(".") },
    { label: "=", action: showResult, style: "calculator-equals", description: "ফলাফল" },
  ];

  return (
    <div className="dashboard-calculator" onKeyDown={handleCalculatorKeyDown}>
      {isOpen ? (
        <section
          aria-label="ক্যালকুলেটর"
          aria-modal="false"
          className="dashboard-calculator-panel"
          id="dashboard-calculator-panel"
          role="dialog"
        >
          <header className="dashboard-calculator-heading">
            <h2><Calculator aria-hidden="true" size={18} /> ক্যালকুলেটর</h2>
            <button aria-label="ক্যালকুলেটর বন্ধ করুন" onClick={closeCalculator} ref={closeRef} type="button">
              <X aria-hidden="true" size={18} />
            </button>
          </header>
          <output
            aria-label={hasError ? "হিসাবে ত্রুটি হয়েছে" : calculationExpression ? `হিসাব ${calculationExpression}, ফলাফল ${display}` : `ফলাফল ${display}`}
            className="dashboard-calculator-display"
            aria-live="polite"
            aria-atomic="true"
          >
            {calculationExpression ? <span className="dashboard-calculator-expression">{calculationExpression}</span> : null}
            <strong className="dashboard-calculator-result">{display}</strong>
          </output>
          <div className="dashboard-calculator-keypad">
            {calculatorButtons.map(({ label, action, style = "", description }) => (
              <button
                aria-label={description || label}
                aria-pressed={style === "calculator-operator" ? operator === label : undefined}
                className={`dashboard-calculator-key ${style}`}
                key={label}
                onClick={action}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      ) : null}
      <button
        aria-controls={isOpen ? "dashboard-calculator-panel" : undefined}
        aria-expanded={isOpen}
        aria-label={isOpen ? "ক্যালকুলেটর বন্ধ করুন" : "ক্যালকুলেটর খুলুন"}
        className="dashboard-calculator-launcher"
        onClick={() => setIsOpen((open) => !open)}
        ref={launcherRef}
        type="button"
      >
        <Calculator aria-hidden="true" size={19} />
        <span>ক্যালকুলেটর</span>
      </button>
    </div>
  );
}

function WelcomePage({ user, token, onLogout, onTokenRefresh, showToast }) {
  const [activeTab, setActiveTab] = useState(() => (
    user.role === "owner" || user.permissions?.includes("overview")
      ? "overview"
      : DASHBOARD_TABS.find((tab) => user.permissions?.includes(tab.id))?.id || "overview"
  ));
  const [showProductForm, setShowProductForm] = useState(false);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [showSupplierPaymentForm, setShowSupplierPaymentForm] = useState(false);
  const [showBankSetup, setShowBankSetup] = useState(false);
  const [showBankTransactions, setShowBankTransactions] = useState(false);
  const [showOtherAccounts, setShowOtherAccounts] = useState(false);
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [showSalesForm, setShowSalesForm] = useState(false);
  const [showQuotationPanel, setShowQuotationPanel] = useState(false);
  const [showCustomerPaymentForm, setShowCustomerPaymentForm] = useState(false);
  const [showCustomerRefundForm, setShowCustomerRefundForm] = useState(false);
  const [showCustomerReturnForm, setShowCustomerReturnForm] = useState(false);
  const [showSupplierReturnForm, setShowSupplierReturnForm] = useState(false);
  const [showDamageStockForm, setShowDamageStockForm] = useState(false);
  const [showStockCorrectionForm, setShowStockCorrectionForm] = useState(false);
  const [showStockReport, setShowStockReport] = useState(false);
  const [showStockTransferReport, setShowStockTransferReport] = useState(false);
  const [showSalesReport, setShowSalesReport] = useState(false);
  const [salesReportInitialDate, setSalesReportInitialDate] = useState("");
  const [showCustomerLedger, setShowCustomerLedger] = useState(false);
  const [showCustomerPaymentsReport, setShowCustomerPaymentsReport] = useState(false);
  const [showCustomerRefundsReport, setShowCustomerRefundsReport] = useState(false);
  const [showCustomerReturnsReport, setShowCustomerReturnsReport] = useState(false);
  const [customerPaymentsReportInitialDate, setCustomerPaymentsReportInitialDate] = useState("");
  const [customerReturnsReportInitialDate, setCustomerReturnsReportInitialDate] = useState("");
  const [showSupplierLedger, setShowSupplierLedger] = useState(false);
  const [outstandingReportType, setOutstandingReportType] = useState("");
  const [showProfitLoss, setShowProfitLoss] = useState(false);
  const [showPurchaseReport, setShowPurchaseReport] = useState(false);
  const [showCashbookReport, setShowCashbookReport] = useState(false);
  const [showWarehouseStock, setShowWarehouseStock] = useState(false);
  const [showWarehouseTransfer, setShowWarehouseTransfer] = useState(false);
  const [showShopStockTransfer, setShowShopStockTransfer] = useState(false);
  const [showUserManagement, setShowUserManagement] = useState(false);
  const [showShopManagement, setShowShopManagement] = useState(false);
  const [showWarehouseManagement, setShowWarehouseManagement] = useState(false);
  const [showDeleteAuditLog, setShowDeleteAuditLog] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const logoutCancelButton = useRef(null);
  const [shops, setShops] = useState([]);
  const [maxShops, setMaxShops] = useState(4);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardSummaryLoading, setDashboardSummaryLoading] = useState(false);
  const [dashboardSummaryError, setDashboardSummaryError] = useState(false);
  const [smsBalance, setSmsBalance] = useState(null);
  const [smsBalanceLoading, setSmsBalanceLoading] = useState(false);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);
  const [activityMemo, setActivityMemo] = useState(null);
  const [loadingActivityMemoId, setLoadingActivityMemoId] = useState(null);
  const [resendingActivitySmsId, setResendingActivitySmsId] = useState(null);
  const [activityPage, setActivityPage] = useState(1);
  const [selectedShopId, setSelectedShopId] = useState(user.shop_id || "");
  const [shopSwitchNotice, setShopSwitchNotice] = useState(null);
  const shopSwitchTimer = useRef(null);
  const displayName = user.display_name || user.username;
  const activityPageSize = 10;
  const recentActivity = dashboardSummary?.recent_activity || [];
  const activityPageCount = Math.ceil(recentActivity.length / activityPageSize);
  const currentActivityPage = Math.min(activityPage, Math.max(activityPageCount, 1));
  const activityPageStart = (currentActivityPage - 1) * activityPageSize;
  const visibleActivity = recentActivity.slice(activityPageStart, activityPageStart + activityPageSize);
  const activeShop = shops.find((shop) => shop.id === Number(selectedShopId));
  const visibleTabs = DASHBOARD_TABS.filter((tab) => (
    user.role === "owner" || user.permissions?.includes(tab.id)
  ));
  const activeSection = visibleTabs.find((tab) => tab.id === activeTab);
  const today = new Intl.DateTimeFormat("bn-BD", { dateStyle: "full", numberingSystem: "latn" }).format(new Date());
  const canEditSetup = user.role === "owner" || user.permissions?.includes("can_edit");
  const canDeleteSetup = user.role === "owner" || user.permissions?.includes("can_delete");
  const canManageSales = user.role === "owner" || user.permissions?.includes("sales");
  const canManagePurchases = user.role === "owner" || user.permissions?.includes("purchase");
  const refreshDashboardSummary = () => setDashboardRefreshKey((current) => current + 1);

  useEffect(() => {
    let failed = false;
    let pending = false;
    const heartbeat = async () => {
      if (pending) return;
      pending = true;
      try {
        const response = await apiRequest("/auth/heartbeat.php", {
          method: "POST",
          token,
          body: JSON.stringify({}),
        });
        if (response.data.token) onTokenRefresh(token, response.data.token);
        failed = false;
      } catch (error) {
        if (!failed) showToast("error", error.message);
        failed = true;
      } finally {
        pending = false;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") heartbeat();
    };

    heartbeat();
    const intervalId = window.setInterval(heartbeat, 30_000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [token, onTokenRefresh, showToast]);

  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.id === activeTab) && visibleTabs.length > 0) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [activeTab, visibleTabs]);

  useEffect(() => {
    let active = true;
    apiRequest("/shops/list.php", { token })
      .then((response) => {
        if (!active) return;
        const availableShops = response.data.shops;
        setShops(availableShops);
        setMaxShops(response.data.max_shops || 4);
        const savedShopId = user.role === "owner"
          ? Number(sessionStorage.getItem("mitali_shop_id"))
          : user.shop_id;
        const matchingShop = availableShops.find((shop) => shop.id === savedShopId);
        const defaultShopId = matchingShop?.id || availableShops[0]?.id || "";
        setSelectedShopId(defaultShopId);
        if (user.role === "owner" && defaultShopId) {
          sessionStorage.setItem("mitali_shop_id", String(defaultShopId));
        }
      })
      .catch((error) => showToast("error", error.message));
    return () => {
      active = false;
    };
  }, [token, user.role, user.shop_id]);

  useEffect(() => {
    if (!selectedShopId) return undefined;
    let active = true;
    setDashboardSummary(null);
    setDashboardSummaryError(false);
    setDashboardSummaryLoading(true);
    apiRequest("/dashboard/summary.php", { token, shopId: selectedShopId })
      .then((response) => {
        if (active) setDashboardSummary(response.data);
      })
      .catch((error) => {
        if (active) {
          setDashboardSummaryError(true);
          showToast("error", error.message);
        }
      })
      .finally(() => {
        if (active) setDashboardSummaryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, selectedShopId, dashboardRefreshKey, showToast]);

  useEffect(() => {
    if (!selectedShopId || (user.role !== "owner" && !user.permissions?.includes("overview"))) {
      setSmsBalance(null);
      return undefined;
    }
    let active = true;
    setSmsBalance(null);
    setSmsBalanceLoading(true);
    apiRequest("/sms/balance.php", { token, shopId: selectedShopId })
      .then((response) => {
        if (active) setSmsBalance(response.data.sms_balance);
      })
      .catch(() => {
        if (active) setSmsBalance({ available: false, balance: null, message: "ব্যালেন্স লোড করা যায়নি" });
      })
      .finally(() => {
        if (active) setSmsBalanceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, selectedShopId, dashboardRefreshKey, user.role, user.permissions]);

  async function reloadShops(selectShopId) {
    const response = await apiRequest("/shops/list.php", { token });
    setShops(response.data.shops);
    setMaxShops(response.data.max_shops || 4);
    const nextShopId = selectShopId || selectedShopId || response.data.shops[0]?.id || "";
    setSelectedShopId(nextShopId);
    if (user.role === "owner" && nextShopId) {
      sessionStorage.setItem("mitali_shop_id", String(nextShopId));
    }
  }

  function changeShop(event) {
    const nextShopId = Number(event.target.value);
    if (nextShopId === Number(selectedShopId)) return;
    const previousShop = shops.find((shop) => shop.id === Number(selectedShopId));
    const nextShop = shops.find((shop) => shop.id === nextShopId);
    if (previousShop && nextShop) {
      setShopSwitchNotice({ from: previousShop.shop_name, to: nextShop.shop_name });
      if (shopSwitchTimer.current) window.clearTimeout(shopSwitchTimer.current);
      shopSwitchTimer.current = window.setTimeout(() => {
        setShopSwitchNotice(null);
        shopSwitchTimer.current = null;
      }, 2200);
    }
    setSelectedShopId(nextShopId);
    sessionStorage.setItem("mitali_shop_id", String(nextShopId));
  }

  useEffect(() => () => {
    if (shopSwitchTimer.current) window.clearTimeout(shopSwitchTimer.current);
  }, []);

  useEffect(() => {
    if (showLogoutConfirmation) logoutCancelButton.current?.focus();
  }, [showLogoutConfirmation]);

  async function openActivityMemo(activity) {
    setLoadingActivityMemoId(`${activity.activity_type}-${activity.activity_id}`);
    try {
      const endpoints = {
        sale: `/sales/receipt.php?id=${encodeURIComponent(activity.activity_id)}`,
        purchase: `/purchases/receipt.php?id=${encodeURIComponent(activity.activity_id)}`,
        supplier_payment: `/supplier-payments/receipt.php?id=${encodeURIComponent(activity.activity_id)}`,
        customer_payment: `/customer-payments/receipt.php?id=${encodeURIComponent(activity.activity_id)}`,
        customer_refund: `/customer-refunds/receipt.php?id=${encodeURIComponent(activity.activity_id)}`,
      };
      const response = await apiRequest(endpoints[activity.activity_type], { token, shopId: selectedShopId });
      const receipt = activity.activity_type === "sale"
        ? response.data.sale
        : activity.activity_type === "purchase"
          ? response.data.purchase
          : activity.activity_type === "customer_refund"
            ? response.data.refund
            : response.data.payment;
      setActivityMemo({ type: activity.activity_type, receipt });
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setLoadingActivityMemoId(null);
    }
  }

  async function resendActivitySms(activity) {
    setResendingActivitySmsId(activity.activity_id);
    try {
      const response = await apiRequest("/sales/resend-sms.php", {
        method: "POST",
        token,
        shopId: selectedShopId,
        body: JSON.stringify({ sale_id: activity.activity_id }),
      });
      showToast("success", response.message);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setResendingActivitySmsId(null);
    }
  }

  function openModule(module) {
    if (module.key === "user-management") {
      setShowUserManagement(true);
      return;
    }
    if (module.key === "shop-management") {
      setShowShopManagement(true);
      return;
    }
    if (module.key === "warehouse-management") {
      setShowWarehouseManagement(true);
      return;
    }
    if (!selectedShopId) {
      showToast("error", "কাজ করার আগে একটি দোকান নির্বাচন করুন।");
      return;
    }
    if (module.key === "product-setup") {
      setShowProductForm(true);
      return;
    }
    if (module.key === "customer-setup") {
      setShowCustomerForm(true);
      return;
    }
    if (module.key === "supplier-setup") {
      setShowSupplierForm(true);
      return;
    }
    if (module.key === "bank-setup") {
      setShowBankSetup(true);
      return;
    }
    if (module.key === "bank-transactions") {
      setShowBankTransactions(true);
      return;
    }
    if (module.key === "other-accounts") {
      setShowOtherAccounts(true);
      return;
    }
    if (module.key === "purchase-create") {
      setShowPurchaseForm(true);
      return;
    }
    if (module.key === "warehouse-stock") {
      setShowWarehouseStock(true);
      return;
    }
    if (module.key === "warehouse-transfer") {
      setShowWarehouseTransfer(true);
      return;
    }
    if (module.key === "shop-stock-transfer") {
      setShowShopStockTransfer(true);
      return;
    }
    if (module.key === "supplier-return") {
      setShowSupplierReturnForm(true);
      return;
    }
    if (module.key === "supplier-payment") {
      setShowSupplierPaymentForm(true);
      return;
    }
    if (module.key === "stock-damage") {
      setShowDamageStockForm(true);
      return;
    }
    if (module.key === "stock-correction") {
      setShowStockCorrectionForm(true);
      return;
    }
    if (module.key === "stock-report") {
      setShowStockReport(true);
      return;
    }
    if (module.key === "stock-transfer-report") {
      setShowStockTransferReport(true);
      return;
    }
    if (module.key === "sales-report") {
      setSalesReportInitialDate("");
      setShowSalesReport(true);
      return;
    }
    if (module.key === "customer-ledger") {
      setShowCustomerLedger(true);
      return;
    }
    if (module.key === "customer-payments-report") {
      setCustomerPaymentsReportInitialDate("");
      setShowCustomerPaymentsReport(true);
      return;
    }
    if (module.key === "customer-refunds-report") {
      setShowCustomerRefundsReport(true);
      return;
    }
    if (module.key === "customer-returns-report") {
      setCustomerReturnsReportInitialDate("");
      setShowCustomerReturnsReport(true);
      return;
    }
    if (module.key === "customer-due-list") {
      setOutstandingReportType("customer");
      return;
    }
    if (module.key === "supplier-ledger") {
      setShowSupplierLedger(true);
      return;
    }
    if (module.key === "supplier-payable-list") {
      setOutstandingReportType("supplier");
      return;
    }
    if (module.key === "profit-loss") {
      setShowProfitLoss(true);
      return;
    }
    if (module.key === "purchase-report") {
      setShowPurchaseReport(true);
      return;
    }
    if (module.key === "cashbook-report") {
      setShowCashbookReport(true);
      return;
    }
    if (module.key === "sales-create") {
      setShowSalesForm(true);
      return;
    }
    if (module.key === "quotation-create") {
      setShowQuotationPanel(true);
      return;
    }
    if (module.key === "sales-return") {
      setShowCustomerReturnForm(true);
      return;
    }
    if (module.key === "customer-payment") {
      setShowCustomerPaymentForm(true);
      return;
    }
    if (module.key === "customer-refund") {
      setShowCustomerRefundForm(true);
      return;
    }
    showToast("info", `${module.title} মডিউলটি পরবর্তী ধাপে চালু হবে।`);
  }

  function openTodaySalesReport() {
    setSalesReportInitialDate(localDateInputValue());
    setShowSalesReport(true);
  }

  function openTodayCustomerPaymentsReport() {
    setCustomerPaymentsReportInitialDate(localDateInputValue());
    setShowCustomerPaymentsReport(true);
  }

  function openTodayCustomerReturnsReport() {
    setCustomerReturnsReportInitialDate(localDateInputValue());
    setShowCustomerReturnsReport(true);
  }

  function openTodayCashCollectionReport() {
    setShowCashbookReport(true);
  }

  function openTodayPurchaseReport() {
    setShowPurchaseReport(true);
  }

  function moduleBadgeText(moduleKey) {
    const countByModule = {
      "user-management": ["total_users", "ইউজার"],
      "shop-management": ["total_shops", "দোকান"],
      "warehouse-management": ["total_warehouses", "গুদাম"],
      "product-setup": ["total_products", "পণ্য"],
      "customer-setup": ["total_customers", "কাস্টমার"],
      "supplier-setup": ["total_suppliers", "সাপ্লায়ার"],
      "bank-setup": ["total_bank_accounts", "হিসাব"],
      "purchase-create": ["total_purchases", "ক্রয়"],
      "warehouse-transfer": ["total_transfers", "ট্রান্সফার"],
      "shop-stock-transfer": ["total_transfers", "ট্রান্সফার"],
      "supplier-return": ["total_supplier_returns", "রিটার্ন"],
      "supplier-payment": ["total_supplier_payments", "পেমেন্ট"],
      "customer-payment": ["total_customer_payments", "আদায়"],
      "customer-refund": ["total_customer_refunds", "রিফান্ড"],
      "stock-damage": ["total_stock_damages", "এন্ট্রি"],
      "stock-correction": ["total_stock_corrections", "এন্ট্রি"],
      "sales-create": ["total_sales", "বিক্রয়"],
      "quotation-create": ["total_quotations", "কোটেশন"],
      "sales-return": ["total_sales_returns", "রিটার্ন"],
      "sales-report": ["total_sales", "বিল"],
      "customer-ledger": ["total_customers", "কাস্টমার"],
      "supplier-ledger": ["total_suppliers", "সাপ্লায়ার"],
      "profit-loss": ["total_sales", "বিল"],
      "purchase-report": ["total_purchases", "বিল"],
      "stock-report": ["total_products", "পণ্য"],
      "warehouse-stock": ["total_warehouse_stock_items", "স্টক আইটেম"],
    };
    const countInfo = countByModule[moduleKey];
    if (countInfo) {
      const count = moduleKey === "shop-management"
        ? shops.length
        : dashboardSummary?.[countInfo[0]];
      if (count !== undefined) return `${numberFormatter.format(Number(count))} ${countInfo[1]}`;
      return dashboardSummaryLoading ? "লোড হচ্ছে…" : dashboardSummaryError ? "তথ্য নেই" : "—";
    }
    if (moduleKey === "customer-due-list" || moduleKey === "supplier-payable-list") return "রিপোর্ট";
    if (moduleKey === "customer-payments-report") return "রিপোর্ট";
    if (moduleKey === "customer-refunds-report") return "রিপোর্ট";
    if (moduleKey === "customer-returns-report") return "রিপোর্ট";
    if (moduleKey === "stock-transfer-report") return "রিপোর্ট";
    if (moduleKey === "bank-transactions") return "লেনদেন";
    if (moduleKey === "other-accounts") return "হিসাব";
    if (moduleKey === "cashbook-report") return "রিপোর্ট";
    return "শীঘ্রই";
  }

  const countedModuleKeys = [
    "user-management",
    "shop-management",
    "warehouse-management",
    "product-setup",
    "customer-setup",
    "supplier-setup",
    "bank-setup",
    "bank-transactions",
    "other-accounts",
    "purchase-create",
    "warehouse-transfer",
    "shop-stock-transfer",
    "supplier-return",
    "supplier-payment",
    "customer-refund",
    "stock-damage",
    "stock-correction",
    "sales-create",
    "quotation-create",
    "sales-return",
    "sales-report",
    "supplier-ledger",
    "profit-loss",
    "purchase-report",
    "stock-report",
    "stock-transfer-report",
    "warehouse-stock",
    "cashbook-report",
  ];

  return (
    <main className="dashboard-shell">
      {showProductForm ? (
        <ProductSetupForm
          onClose={() => setShowProductForm(false)}
          onDataChanged={refreshDashboardSummary}
          canDelete={canDeleteSetup}
          canEdit={canEditSetup}
          canCopyToAllShops={user.role === "owner"}
          printedBy={displayName}
          shop={activeShop}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerForm ? (
        <CustomerSetupForm
          onClose={() => setShowCustomerForm(false)}
          onDataChanged={refreshDashboardSummary}
          canDelete={canDeleteSetup}
          canEdit={canEditSetup}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSupplierForm ? (
        <SupplierSetupForm
          onClose={() => setShowSupplierForm(false)}
          onDataChanged={refreshDashboardSummary}
          canDelete={canDeleteSetup}
          canEdit={canEditSetup}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showBankSetup ? (
        <BankSetupForm
          onClose={() => setShowBankSetup(false)}
          onDataChanged={refreshDashboardSummary}
          canDelete={canDeleteSetup}
          canEdit={canEditSetup}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showBankTransactions ? (
        <BankTransactionsPanel
          canDelete={canDeleteSetup}
          canEdit={canEditSetup}
          onClose={() => setShowBankTransactions(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showOtherAccounts ? (
        <OtherAccountsPanel
          onClose={() => setShowOtherAccounts(false)}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCashbookReport ? (
        <CashbookReportPanel
          canSetClosingBalance={user.role === "owner"}
          onClose={() => setShowCashbookReport(false)}
          onOpenSupplierPayment={() => {
            setShowCashbookReport(false);
            setShowSupplierPaymentForm(true);
          }}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {activityMemo?.type === "sale" ? (
        <SalesReceiptMemo
          onClose={() => setActivityMemo(null)}
          receipt={activityMemo.receipt}
          isAdmin={user.role === "owner"}
          shop={activeShop}
          showToast={showToast}
        />
      ) : null}
      {activityMemo && activityMemo.type !== "sale" ? (
        <ActivityReceiptMemo
          onClose={() => setActivityMemo(null)}
          receipt={activityMemo.receipt}
          shop={activeShop}
          type={activityMemo.type}
        />
      ) : null}
      {showPurchaseForm ? (
        <PurchaseForm
          canCreateSupplier={user.role === "owner" || user.permissions?.includes("setup")}
          onClose={() => setShowPurchaseForm(false)}
          onDataChanged={refreshDashboardSummary}
          onSaved={() => {
            setShowPurchaseForm(false);
            refreshDashboardSummary();
          }}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showQuotationPanel ? (
        <QuotationPanel
          canCreateCustomer={user.role === "owner" || user.permissions?.includes("setup")}
          isAdmin={user.role === "owner"}
          onClose={() => setShowQuotationPanel(false)}
          onChanged={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSalesForm ? (
        <SalesForm
          canCreateCustomer={user.role === "owner" || user.permissions?.includes("setup")}
          isAdmin={user.role === "owner"}
          onClose={() => setShowSalesForm(false)}
          onSaved={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerPaymentForm ? (
        <CustomerPaymentForm
          onClose={() => setShowCustomerPaymentForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerRefundForm ? (
        <CustomerRefundForm
          onClose={() => setShowCustomerRefundForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerReturnForm ? (
        <CustomerReturnForm
          onClose={() => setShowCustomerReturnForm(false)}
          onSaved={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSupplierReturnForm ? (
        <SupplierReturnForm
          onClose={() => setShowSupplierReturnForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSupplierPaymentForm ? (
        <SupplierPaymentForm
          onClose={() => setShowSupplierPaymentForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showDamageStockForm ? (
        <DamageStockForm
          onClose={() => setShowDamageStockForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showStockCorrectionForm ? (
        <StockCorrectionForm
          onClose={() => setShowStockCorrectionForm(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showStockReport ? (
        <StockReportPanel
          onClose={() => setShowStockReport(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showStockTransferReport ? (
        <StockTransferReportPanel
          onClose={() => setShowStockTransferReport(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSalesReport ? (
        <SalesReportPanel
          canDelete={canDeleteSetup && canManageSales}
          canEdit={canEditSetup && canManageSales}
          isAdmin={user.role === "owner"}
          onClose={() => setShowSalesReport(false)}
          onChanged={refreshDashboardSummary}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          initialDate={salesReportInitialDate}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerLedger ? (
        <CustomerLedgerPanel
          onClose={() => setShowCustomerLedger(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerReturnsReport ? (
        <CustomerReturnsReportPanel
          canDelete={canDeleteSetup && canManageSales}
          canEdit={canEditSetup && canManageSales}
          isAdmin={user.role === "owner"}
          onClose={() => setShowCustomerReturnsReport(false)}
          onChanged={refreshDashboardSummary}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          initialDate={customerReturnsReportInitialDate}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerPaymentsReport ? (
        <CustomerPaymentsReportPanel
          isAdmin={user.role === "owner"}
          onChanged={refreshDashboardSummary}
          onClose={() => setShowCustomerPaymentsReport(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          initialDate={customerPaymentsReportInitialDate}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showCustomerRefundsReport ? (
        <CustomerRefundsReportPanel
          isAdmin={user.role === "owner"}
          onChanged={refreshDashboardSummary}
          onClose={() => setShowCustomerRefundsReport(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showSupplierLedger ? (
        <SupplierLedgerPanel
          onClose={() => setShowSupplierLedger(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {outstandingReportType ? (
        <OutstandingBalancePanel
          onClose={() => setOutstandingReportType("")}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
          type={outstandingReportType}
        />
      ) : null}
      {showProfitLoss ? (
        <ProfitLossPanel
          onClose={() => setShowProfitLoss(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showPurchaseReport ? (
        <PurchaseReportPanel
          canDelete={canDeleteSetup && canManagePurchases}
          canEdit={canEditSetup && canManagePurchases}
          canCreateSupplier={user.role === "owner" || user.permissions?.includes("setup")}
          onClose={() => setShowPurchaseReport(false)}
          onChanged={refreshDashboardSummary}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showWarehouseStock ? (
        <WarehouseStockPanel
          onClose={() => setShowWarehouseStock(false)}
          printedBy={displayName}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showWarehouseTransfer ? (
        <WarehouseTransferPanel
          onClose={() => setShowWarehouseTransfer(false)}
          onSaved={() => {
            setShowWarehouseTransfer(false);
            refreshDashboardSummary();
          }}
          showToast={showToast}
          shopId={selectedShopId}
          token={token}
        />
      ) : null}
      {showShopStockTransfer ? (
        <ShopStockTransferPanel
          onClose={() => setShowShopStockTransfer(false)}
          onSaved={() => {
            setShowShopStockTransfer(false);
            refreshDashboardSummary();
          }}
          showToast={showToast}
          shop={activeShop}
          shopId={selectedShopId}
          shops={shops}
          token={token}
        />
      ) : null}
      {showUserManagement ? (
        <UserManagementPanel
          onDataChanged={refreshDashboardSummary}
          selectedShopId={selectedShopId}
          shops={shops}
          onClose={() => setShowUserManagement(false)}
          showToast={showToast}
          token={token}
        />
      ) : null}
      {showShopManagement ? (
        <ShopManagementPanel
          onChanged={reloadShops}
          onClose={() => setShowShopManagement(false)}
          showToast={showToast}
          shops={shops}
          maxShops={maxShops}
          token={token}
        />
      ) : null}
      {showWarehouseManagement ? (
        <WarehouseManagementPanel
          onClose={() => setShowWarehouseManagement(false)}
          onDataChanged={refreshDashboardSummary}
          showToast={showToast}
          token={token}
        />
      ) : null}
      {showDeleteAuditLog && user.role === "owner" ? (
        <DeleteAuditLogPanel
          onClose={() => setShowDeleteAuditLog(false)}
          showToast={showToast}
          token={token}
        />
      ) : null}
      <header className="welcome-header">
        <div className="dashboard-header-inner">
          <div className="welcome-brand">
            <BrandMark small />
            <div>
              <strong>{activeShop?.shop_name || "মিতালী রেডিও ইলেকট্রিক"}</strong>
            </div>
          </div>
          <div className="dashboard-header-actions">
            <span className="dashboard-live"><span /> সিস্টেম সচল</span>
            {user.role === "owner" && shops.length > 0 ? (
              <div className="active-shop-select-label">
                <Store size={15} />
                <SearchableSelect
                  ariaLabel="বর্তমান দোকান নির্বাচন"
                  className="active-shop-select"
                  onChange={(event) => changeShop({ target: { value: event.target.value } })}
                  options={shops.map((shop) => ({ value: shop.id, label: shop.shop_name }))}
                  portalOptions
                  placeholder="দোকান লিখে খুঁজুন"
                  value={selectedShopId}
                />
              </div>
            ) : activeShop ? (
              <span className="active-shop-badge"><Store size={14} /> {activeShop.shop_name}</span>
            ) : null}
            <div className="dashboard-user">
              <span className="dashboard-avatar">{displayName.charAt(0)}</span>
              <span className="dashboard-user-name">{displayName}</span>
            </div>
            <button className="logout-button" onClick={() => setShowLogoutConfirmation(true)} type="button">
              <LogOut aria-hidden="true" size={16} />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </header>

      {showLogoutConfirmation ? (
        <div className="product-modal-backdrop logout-confirm-backdrop">
          <section
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-description"
            aria-modal="true"
            className="product-modal logout-confirm-modal"
            onKeyDown={(event) => {
              if (event.key === "Escape") setShowLogoutConfirmation(false);
            }}
            role="alertdialog"
          >
            <div className="logout-confirm-icon"><LogOut size={22} /></div>
            <h2 id="logout-confirm-title">লগআউট করতে চান?</h2>
            <p id="logout-confirm-description">আপনি লগআউট করলে এই সেশন থেকে বের হয়ে যাবেন।</p>
            <div className="logout-confirm-actions">
              <button
                className="product-cancel-button"
                onClick={() => setShowLogoutConfirmation(false)}
                ref={logoutCancelButton}
                type="button"
              >
                বাতিল
              </button>
              <button
                className="logout-confirm-button"
                onClick={() => {
                  setShowLogoutConfirmation(false);
                  onLogout();
                }}
                type="button"
              >
                <LogOut size={16} /> লগআউট
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {shopSwitchNotice ? (
        <div className="shop-switch-overlay">
          <section
            aria-labelledby="shop-switch-title"
            aria-modal="true"
            className="shop-switch-dialog"
            role="dialog"
          >
            <span aria-hidden="true" className="shop-switch-spinner" />
            <h2 id="shop-switch-title">দোকান পরিবর্তন হচ্ছে</h2>
            <p>
              আপনাকে <strong>{shopSwitchNotice.from}</strong> থেকে{" "}
              <strong>{shopSwitchNotice.to}</strong>-এ নিয়ে যাওয়া হচ্ছে।
            </p>
          </section>
        </div>
      ) : null}

      <div className="dashboard-container">
        <section className="dashboard-hero">
          <div className="dashboard-hero-pattern" aria-hidden="true" />
          <div className="dashboard-hero-copy">
            <span className="dashboard-hero-kicker"><Store size={15} /> আপনার দোকানের হিসাব, এক জায়গায়</span>
            <h1>স্বাগতম, {displayName}</h1>
            <p>{activeShop?.memo_heading || activeShop?.shop_name || "মিতালী রেডিও ইলেকট্রিক"} · আজকের ব্যবসার সারাংশ</p>
          </div>
          <span className="dashboard-date"><CalendarDays size={15} /> {today}</span>
        </section>

        <section className="dashboard-menu-section">
          <div className="menu-section-heading">
            <div>
              <span className="panel-eyebrow">দোকানের বিভাগ</span>
              <h2>দোকান পরিচালনা</h2>
            </div>
            <span className="menu-section-hint">বিভাগ বেছে নিয়ে মেনু দেখুন</span>
          </div>

          {visibleTabs.length > 0 ? <nav className="dashboard-tabs" role="tablist" aria-label="দোকান পরিচালনা বিভাগ">
            {visibleTabs.map(({ id, label, icon: Icon }) => (
              <button
                aria-selected={activeTab === id}
                className={`dashboard-tab ${activeTab === id ? "dashboard-tab-active" : ""}`}
                id={`tab-${id}`}
                key={id}
                onClick={() => setActiveTab(id)}
                role="tab"
                type="button"
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav> : <div className="overview-tabs-note">আপনার অ্যাকাউন্টে কোনো মেনু ব্যবহারের অনুমতি নেই।</div>}

          {activeTab !== "overview" && activeSection ? (
            <div
              aria-labelledby={`tab-${activeTab}`}
              className={`dashboard-module-panel${activeSection.id === "setup" ? " setup-module-panel" : activeSection.id === "purchase" ? " purchase-module-panel" : activeSection.id === "sales" ? " sales-module-panel" : activeSection.id === "banking" ? " banking-module-panel" : ""}`}
              role="tabpanel"
            >
              <div className="module-panel-heading">
                <div>
                  <h3>{activeSection.label}</h3>
                  <p>{activeSection.description}</p>
                </div>
                <span className="module-count">
                  {activeSection.modules.filter(({ key }) => (
                    (!["user-management", "shop-management", "warehouse-management", "shop-stock-transfer"].includes(key))
                    || user.role === "owner"
                  )).length}টি মেনু
                </span>
              </div>
              <div className={`dashboard-module-grid${activeSection.id === "reports" ? " reports-module-grid" : ""}`}>
                {activeSection.modules
                  .filter(({ key }) => key !== "user-management" || user.role === "owner")
                  .filter(({ key }) => key !== "shop-management" || user.role === "owner")
                  .filter(({ key }) => key !== "warehouse-management" || user.role === "owner")
                  .filter(({ key }) => key !== "shop-stock-transfer" || user.role === "owner")
                  .map(({ key: moduleKey, title, detail, icon: Icon }) => (
                  <button
                    className="dashboard-module-card"
                    key={title}
                    onClick={() => openModule({ key: moduleKey, title })}
                    type="button"
                  >
                    <span className="module-icon"><Icon size={21} /></span>
                    <span className="module-card-copy">
                      <strong>{title}</strong>
                      <small>{detail}</small>
                    </span>
                    <ArrowUpRight className="module-arrow" size={17} />
                    <span className={countedModuleKeys.includes(moduleKey) ? "module-ready-badge" : "module-coming-soon"}>
                      {moduleBadgeText(moduleKey)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : activeTab === "overview" ? (
            null
          ) : null}
        </section>

        {user.role === "owner" || user.permissions?.includes("overview") ? (
        <section className="dashboard-metrics" aria-label="দোকানের সারাংশ">
          {DASHBOARD_METRICS.map(({ key, label, icon: Icon, color, note }) => {
            const value = key === "sms_balance"
              ? smsBalance?.balance
              : key === "today_cash_sales_and_collection"
                ? dashboardSummary?.today_cash_sales === undefined || dashboardSummary?.today_customer_payments === undefined
                  ? undefined
                  : Number(dashboardSummary.today_cash_sales) + Number(dashboardSummary.today_customer_payments)
                : dashboardSummary?.[key];
            const formattedValue = key === "sms_balance"
                ? (smsBalanceLoading
                  ? "লোড হচ্ছে…"
                  : smsBalance?.available
                    ? reportCountFormatter.format(Number(value))
                    : "—")
              : value === undefined
                ? (dashboardSummaryLoading ? "লোড হচ্ছে…" : "—")
                : key === "today_sales" || key === "today_cash_sales_and_collection" || key === "today_purchases" || key === "today_customer_payments" || key === "today_customer_returns"
                  ? `৳ ${formatReportMoney(value)}`
                  : reportCountFormatter.format(Number(value));
            const canOpenTodayMetricReport = (
              key === "today_sales"
              || key === "today_purchases"
              || key === "today_customer_payments"
              || key === "today_customer_returns"
              || key === "today_cash_sales_and_collection"
            )
              && (user.role === "owner" || user.permissions?.includes("reports"));
            const openTodayMetricReport = key === "today_customer_returns"
              ? openTodayCustomerReturnsReport
              : key === "today_purchases"
                ? openTodayPurchaseReport
                : key === "today_customer_payments"
                  ? openTodayCustomerPaymentsReport
                  : key === "today_cash_sales_and_collection"
                    ? openTodayCashCollectionReport
                    : openTodaySalesReport;
            const handleMetricKeyDown = (event) => {
              if (canOpenTodayMetricReport && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                openTodayMetricReport();
              }
            };
            return (
            <article
              aria-label={canOpenTodayMetricReport ? `${label}, আজকের রিপোর্ট খুলুন` : undefined}
              className={`metric-card metric-${color}${canOpenTodayMetricReport ? " metric-card-clickable" : ""}`}
              key={key}
              onClick={canOpenTodayMetricReport ? openTodayMetricReport : undefined}
              onKeyDown={canOpenTodayMetricReport ? handleMetricKeyDown : undefined}
              role={canOpenTodayMetricReport ? "button" : undefined}
              tabIndex={canOpenTodayMetricReport ? 0 : undefined}
            >
              <span className="metric-icon"><Icon size={20} /></span>
              <span className="metric-label">{label}</span>
              <strong className="metric-value">{formattedValue}</strong>
              <span className="metric-note">
                {key === "sms_balance"
                  ? smsBalance?.message || note
                  : dashboardSummaryError ? "তথ্য লোড করা যায়নি" : note}
              </span>
            </article>
          );
          })}
        </section>
        ) : null}

        {activeTab === "overview" && (user.role === "owner" || user.permissions?.includes("overview")) ? (
          <section className="dashboard-overview-grid">
            <article className="dashboard-panel dashboard-activity-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="panel-eyebrow">OVERVIEW</span>
                  <h2><Activity size={19} /> ব্যবসার কার্যক্রম</h2>
                </div>
                <span className="panel-date">{today}</span>
              </div>
              {dashboardSummaryLoading ? (
                <div className="dashboard-empty-state"><span className="button-spinner" /> কার্যক্রম লোড হচ্ছে...</div>
              ) : dashboardSummaryError ? (
                <div className="dashboard-empty-state">
                  <span className="empty-state-icon"><BarChart3 size={24} /></span>
                  <strong>কার্যক্রম লোড করা যায়নি</strong>
                  <span>আবার চেষ্টা করুন অথবা সার্ভার সংযোগ পরীক্ষা করুন।</span>
                </div>
              ) : dashboardSummary?.recent_activity?.length ? (
                <>
                  <div className="dashboard-activity-list">
                    {visibleActivity.map((activity) => {
                    const isSale = activity.activity_type === "sale";
                    const isPurchase = activity.activity_type === "purchase";
                    const isSupplierPayment = activity.activity_type === "supplier_payment";
                    const isCustomerPayment = activity.activity_type === "customer_payment";
                    const isCustomerRefund = activity.activity_type === "customer_refund";
                    const activityKind = isSale
                      ? "বিক্রয়"
                      : isPurchase
                        ? "ক্রয়"
                        : isCustomerPayment ? "বাকি আদায়" : isCustomerRefund ? "কাস্টমারকে টাকা ফেরত" : "সাপ্লায়ার পেমেন্ট";
                    const activityKey = `${activity.activity_type}-${activity.activity_id}`;
                    const activityDate = new Date(`${activity.activity_date}T00:00:00`);
                    const formattedDate = Number.isNaN(activityDate.getTime())
                      ? activity.activity_date
                      : new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "short", numberingSystem: "latn" }).format(activityDate);
                    return (
                      <article className="dashboard-activity-item" key={activityKey}>
                        <span className={`dashboard-activity-icon ${isSale ? "activity-sale" : isPurchase ? "activity-purchase" : "activity-payment"}`}>
                          {isSale ? <ShoppingCart size={17} /> : isPurchase ? <Receipt size={17} /> : <Wallet size={17} />}
                        </span>
                        <span className="dashboard-activity-details">
                          <strong>{activityKind} · {activity.reference}</strong>
                          <small>{activity.party} · {formattedDate}</small>
                        </span>
                        <strong className={`dashboard-activity-amount ${isSale ? "activity-sale-amount" : isSupplierPayment || isCustomerRefund ? "activity-payment-amount" : ""}`}>
                          {isSupplierPayment || isCustomerRefund ? "− " : isCustomerPayment ? "+ " : ""}৳ {formatBengaliDigits(formatMoney(activity.amount))}
                        </strong>
                        <button
                          aria-label={`${activityKind} ${activity.reference} মেমো প্রিন্ট করুন`}
                          className="user-action-button dashboard-activity-print dashboard-activity-print-memo"
                          disabled={loadingActivityMemoId !== null}
                          onClick={() => openActivityMemo(activity)}
                          title="মেমো প্রিন্ট"
                          type="button"
                        >
                          {loadingActivityMemoId === activityKey ? <span className="button-spinner" /> : <Printer size={15} />}
                          <span>মেমো</span>
                        </button>
                        {isSale && canManageSales ? (
                          <button
                            aria-label={`${activity.reference} SMS আবার পাঠান`}
                            className="user-action-button dashboard-activity-print dashboard-activity-print-sms"
                            disabled={resendingActivitySmsId !== null}
                            onClick={() => resendActivitySms(activity)}
                            title="SMS আবার পাঠান"
                            type="button"
                          >
                            {resendingActivitySmsId === activity.activity_id
                              ? <span className="button-spinner" />
                              : <MessageSquareText size={15} />}
                            <span>SMS</span>
                          </button>
                        ) : null}
                      </article>
                    );
                    })}
                  </div>
                  {activityPageCount > 1 ? (
                    <div className="dashboard-activity-pagination">
                      <span>{activityPageStart + 1}–{Math.min(activityPageStart + activityPageSize, recentActivity.length)} / {recentActivity.length}</span>
                      <div>
                        <button
                          disabled={currentActivityPage === 1}
                          onClick={() => setActivityPage(currentActivityPage - 1)}
                          type="button"
                        >
                          আগের
                        </button>
                        <strong>{currentActivityPage} / {activityPageCount}</strong>
                        <button
                          disabled={currentActivityPage === activityPageCount}
                          onClick={() => setActivityPage(currentActivityPage + 1)}
                          type="button"
                        >
                          পরের
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="dashboard-empty-state">
                  <span className="empty-state-icon"><BarChart3 size={24} /></span>
                  <strong>এখনো কোনো হিসাব যোগ হয়নি</strong>
                  <span>বিক্রয় ও ক্রয়ের তথ্য এন্ট্রি হলে এখানে কার্যক্রম দেখা যাবে।</span>
                </div>
              )}
            </article>

            <article className="dashboard-panel dashboard-shortcuts">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="panel-eyebrow">QUICK ACCESS</span>
                  <h2><ArrowUpRight size={19} /> দ্রুত কাজ</h2>
                </div>
                {user.role === "owner" ? (
                  <button className="user-action-button delete-audit-open-button" onClick={() => setShowDeleteAuditLog(true)} type="button">
                    <ClipboardList size={15} /> ডিলিট লগ
                  </button>
                ) : null}
              </div>
              <div className="quick-action-list">
                {user.role === "owner" || user.permissions?.includes("sales") ? <button type="button" onClick={() => setActiveTab("sales")}>
                  <span className="quick-action-icon quick-green"><ShoppingCart size={18} /></span>
                  <span><strong>নতুন বিক্রয়</strong><small>বিক্রয় বিভাগ খুলুন</small></span>
                  <ArrowRight size={17} />
                </button> : null}
                {user.role === "owner" || user.permissions?.includes("purchase") ? <button type="button" onClick={() => setActiveTab("purchase")}>
                  <span className="quick-action-icon quick-blue"><PackagePlus size={18} /></span>
                  <span><strong>নতুন ক্রয়</strong><small>ক্রয় ও স্টক বিভাগ খুলুন</small></span>
                  <ArrowRight size={17} />
                </button> : null}
                {user.role === "owner" || user.permissions?.includes("warranty") ? <button type="button" onClick={() => setActiveTab("warranty")}>
                  <span className="quick-action-icon quick-amber"><Wrench size={18} /></span>
                  <span><strong>ওয়ারেন্টি ক্লেইম</strong><small>সার্ভিস বিভাগ খুলুন</small></span>
                  <ArrowRight size={17} />
                </button> : null}
              </div>
              {user.role === "owner" || (user.role === "manager" && user.permissions?.includes("overview")) ? (
                <UserPresencePanel token={token} shopId={selectedShopId} />
              ) : null}
            </article>
          </section>
        ) : null}

        <footer className="dashboard-footer">
          <span>© {new Date().getFullYear()} মেসার্স মিতালী রেডিও ইলেকট্রিক · ফেনী</span>
          <a
            className="system-credit"
            href="https://a2technologiesbd.com/"
            rel="noopener noreferrer"
            target="_blank"
          >
            System By A2 Technologies
          </a>
        </footer>
      </div>
      <DashboardCalculator />
    </main>
  );
}

export default function App() {
  const [toast, setToast] = useState(initialToast);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);

  const showToast = useCallback((type, message) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const handleTokenRefresh = useCallback((previousToken, nextToken) => {
    setSession((current) => (
      current?.token === previousToken ? { ...current, token: nextToken } : current
    ));
    if (localStorage.getItem("mitali_token") === previousToken) {
      localStorage.setItem("mitali_token", nextToken);
    }
    if (sessionStorage.getItem("mitali_token") === previousToken) {
      sessionStorage.setItem("mitali_token", nextToken);
    }
  }, []);

  function dismissToast() {
    setToast(initialToast);
  }

  useLayoutEffect(() => {
    document.title = session
      ? "ড্যাশবোর্ড | মিতালী রেডিও ইলেকট্রিক"
      : "লগইন | মিতালী রেডিও ইলেকট্রিক";
  }, [session]);

  useEffect(() => {
    const savedToken = localStorage.getItem("mitali_token")
      || sessionStorage.getItem("mitali_token");
    if (!savedToken) {
      setSessionReady(true);
      return;
    }

    apiRequest("/auth/me.php", { token: savedToken })
      .then((response) => {
        setSession({ token: savedToken, user: response.data.user });
        showToast("success", response.message);
      })
      .catch((error) => {
        if (error.status === 401) {
          localStorage.removeItem("mitali_token");
          sessionStorage.removeItem("mitali_token");
        }
        showToast("error", error.message);
      })
      .finally(() => {
        setSessionReady(true);
      });
  }, []);

  async function handleLogin(username, password, remember) {
    setBusy(true);
    try {
      const response = await apiRequest("/auth/login.php", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (remember) {
        localStorage.setItem("mitali_token", response.data.token);
        sessionStorage.removeItem("mitali_token");
      } else {
        sessionStorage.setItem("mitali_token", response.data.token);
        localStorage.removeItem("mitali_token");
      }
      showToast("success", response.message);
      setSession(response.data);
    } catch (error) {
      showToast("error", error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest("/auth/logout.php", {
        method: "POST",
        token: session?.token,
        body: JSON.stringify({}),
      });
      showToast("success", "আপনি সফলভাবে লগআউট করেছেন।");
    } catch (error) {
      showToast("error", `লগআউটের উপস্থিতি আপডেট করা যায়নি। ${error.message}`);
    } finally {
      localStorage.removeItem("mitali_token");
      sessionStorage.removeItem("mitali_token");
      setSession(null);
    }
  }

  return (
    <>
      {!sessionReady ? (
        <div className="session-loading" role="status" aria-live="polite">
          <BrandMark small />
          <span className="session-loading-spinner" />
          <span>সেশন যাচাই করা হচ্ছে...</span>
        </div>
      ) : session ? (
        <WelcomePage
          user={session.user}
          token={session.token}
          onLogout={handleLogout}
          onTokenRefresh={handleTokenRefresh}
          showToast={showToast}
        />
      ) : (
        <LoginPage onLogin={handleLogin} busy={busy} showToast={showToast} />
      )}
      <Toast key={toast.id} toast={toast} onDismiss={dismissToast} />
    </>
  );
}
