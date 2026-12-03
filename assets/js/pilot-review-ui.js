import { formatJalali, formatNumber, formatToman } from "./format.js";
import { ZONES } from "./pilot-model.js";
import { allowedReviewActions, changeReview, MAX_VERSIONS, readVersions, reviewStatus, saveVersion } from "./pilot-review.js";

const KEY = "nabzshahr.pilot.versions.v1";
const labels = { draft: "پیش‌نویس", submitted: "در بازبینی", approved: "تأیید آزمایشی", returned: "بازگشت برای اصلاح" };
const decimal = (n) => formatNumber(n, { maximumFractionDigits: Number.isInteger(n) ? 0 : 1 });

export function initPilotReview(get, currentScenario) {
  const select = get("pilotVersions");
  const note = get("pilotReviewNote");
  const save = get("pilotSave");
  const clear = get("pilotClear");
  const status = get("pilotReviewStatus");
  const buttons = [...get("pilotReviewDetails").querySelectorAll("[data-pilot-review]")];
  let versions = [], storage, selected = 0;
  try {
    const stored = readVersions(window.localStorage.getItem(KEY));
    storage = window.localStorage;
    if (stored) versions = stored;
    else status.textContent = "نسخه‌های قبلی قابل خواندن نیستند. می‌توانید آن‌ها را با دکمه‌ی پاک کردن حذف کنید.";
    save.disabled = !stored;
  } catch {
    status.textContent = "ذخیره‌سازی در دسترس نیست؛ نسخه‌ها فقط تا بستن یا تازه‌سازی صفحه باقی می‌مانند.";
  }
  let unreadable = save.disabled;
  selected = versions.length;

  function render() {
    const version = versions[selected - 1];
    get("pilotReviewDetails").hidden = !version;
    save.disabled = unreadable || versions.length >= MAX_VERSIONS;
    clear.disabled = !versions.length && !unreadable;
    select.replaceChildren(...versions.map((entry) => new Option(
      `نسخه‌ی ${formatNumber(entry.number)} · ${labels[reviewStatus(entry)]}`, String(entry.number), false, entry.number === selected)));
    if (!version) return;

    const s = version.scenario;
    get("pilotSnapshot").textContent = `${formatJalali(version.at)} · محدوده‌ی ${ZONES[s.zone].name} · ${formatNumber(s.trips)} سرویس اضافه · زمان سفر: ${decimal(s.minutes)} ← ${decimal(s.proposed)} دقیقه · هزینه‌ی افزوده: ${formatToman(s.cost)} · ${s.imported ? "خط پایه‌ی محلی" : "خط پایه‌ی ساختگی"}`;
    const previous = versions[selected - 2]?.scenario;
    const fields = [
      ["محدوده", (item) => ZONES[item.zone].name],
      ["سرویس اضافه", (item) => formatNumber(item.trips)],
      ["زمان پایه (دقیقه)", (item) => decimal(item.minutes)],
      ["مسافر پایه", (item) => formatNumber(item.riders)],
      ["منبع خط پایه", (item) => item.imported ? "محلی" : "ساختگی"],
      ["زمان پیشنهادی (دقیقه)", (item) => decimal(item.proposed)],
      ["هزینه‌ی افزوده", (item) => formatToman(item.cost)],
    ];
    const diff = previous ? fields.flatMap(([label, value]) => value(previous) === value(s) ? [] : [`${label}: ${value(previous)} ← ${value(s)}`]) : [];
    get("pilotVersionDiff").textContent = previous
      ? `نسبت به نسخه‌ی قبل: ${diff.join("؛ ") || "بدون تغییر در ورودی‌ها و نتایج"}`
      : "این نخستین نسخه است.";
    for (const button of buttons) {
      button.disabled = version.events.length >= 24 || !allowedReviewActions(version).includes(button.dataset.pilotReview);
    }
    const history = get("pilotReviewHistory");
    history.replaceChildren(...[{ status: "draft", at: version.at, note: "" }, ...version.events].map((event) => {
      const item = document.createElement("li");
      const actor = ["approved", "returned"].includes(event.status) ? "بازبین نمونه" : "برنامه‌ریز نمونه";
      item.textContent = `${formatJalali(event.at)} · ${actor} · ${labels[event.status]}${event.note ? `: ${event.note}` : ""}`;
      return item;
    }));
  }

  function persist(next, message) {
    versions = next;
    let persisted = false;
    try {
      if (storage) {
        if (next.length) storage.setItem(KEY, JSON.stringify(next));
        else storage.removeItem(KEY);
        persisted = true;
      }
    } catch { /* The session remains usable when storage is denied or full. */ }
    status.textContent = persisted ? message : `${message} ذخیره‌سازی پایدار انجام نشد.`;
    render();
  }

  save.addEventListener("click", () => {
    const next = saveVersion(versions, currentScenario(), new Date().toISOString());
    if (!next) return;
    selected = next.length;
    note.value = "";
    persist(next, `نسخه‌ی ${formatNumber(selected)} ثبت شد.${selected === MAX_VERSIONS ? " ظرفیت نسخه‌های محلی تکمیل شده است." : ""}`);
    if (save.disabled) select.focus();
  });
  clear.addEventListener("click", () => {
    if (!window.confirm("همه‌ی نسخه‌ها و یادداشت‌های آزمایشی پاک شوند؟")) return;
    unreadable = false;
    selected = 0;
    note.value = "";
    persist([], "نسخه‌های این جلسه پاک شدند.");
    save.focus();
  });
  select.addEventListener("change", () => {
    selected = Number(select.value);
    note.value = "";
    render();
  });
  buttons.forEach((button) => button.addEventListener("click", () => {
    const action = button.dataset.pilotReview;
    if (action !== "submitted" && !note.value.trim()) {
      status.textContent = "برای این اقدام، دلیل را در یادداشت بازبینی بنویسید.";
      note.focus();
      return;
    }
    const next = changeReview(versions, selected, action, note.value, new Date().toISOString());
    if (!next) return;
    note.value = "";
    persist(next, `وضعیت نسخه‌ی ${formatNumber(selected)}: ${labels[action]}.`);
    if (button.disabled) select.focus();
  }));
  if (versions.length) status.textContent = `${formatNumber(versions.length)} نسخه‌ی محلی بازیابی شد.${versions.length === MAX_VERSIONS ? " ظرفیت نسخه‌های محلی تکمیل شده است." : ""}`;
  render();
}
