import { formatJalali, formatNumber, formatToman } from "./format.js";
import { calculatePilot, MODEL_VERSION, TRIP_COST, ZONES } from "./pilot-model.js";

const app = document.getElementById("pilotApp");
const get = (id) => document.getElementById(id);
const set = (id, value) => { get(id).textContent = value; };
const decimal = (n) => formatNumber(n, { maximumFractionDigits: Number.isInteger(n) ? 0 : 1 });

if (app) {
  const zones = [...app.querySelectorAll("[data-pilot-zone]")];
  const trips = get("pilotTrips");
  let zone = "center";

  function render(announce = false) {
    const result = calculatePilot(zone, Number(trips.value));
    const name = ZONES[zone].name;
    zones.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.pilotZone === zone));
    });
    trips.setAttribute("aria-valuetext", `${formatNumber(result.trips)} سرویس اضافه`);
    set("pilotTripCount", formatNumber(result.trips));
    set("pilotTableCaption", `مقایسه‌ی وضعیت پایه و پیشنهادی · محدوده‌ی ${name}`);
    set("pilotBriefContext", `${formatJalali(new Date())} · محدوده‌ی ${name} · ${formatNumber(result.trips)} سرویس اضافه · داده‌ی ساختگی`);
    set("pilotBaseTime", decimal(result.minutes));
    set("pilotProposedTime", decimal(result.proposed));
    set("pilotTimeChange", decimal(result.change));
    set("pilotProposedCost", formatNumber(result.cost));
    set("pilotCostChange", `${result.cost ? "+" : ""}${formatNumber(result.cost)}`);
    set("pilotMethod", `مدل آموزشی نسخه‌ی ${formatNumber(MODEL_VERSION)}: برای هر سرویس، ${decimal(result.saving)} دقیقه از زمان پایه کم می‌شود (کف ۵ دقیقه) و ${formatToman(TRIP_COST)} به هزینه اضافه می‌شود. تقاضای ثبت‌شده در خط پایه: ${formatNumber(result.riders)} مسافر در اوج؛ این مقدار ورودی محاسبه نیست.`);
    if (announce) set("pilotImpactStatus", `محدوده‌ی ${name}، زمان پیشنهادی ${decimal(result.proposed)} دقیقه و هزینه‌ی افزوده ${formatToman(result.cost)}.`);
  }

  zones.forEach((button) => button.addEventListener("click", () => {
    zone = button.dataset.pilotZone;
    render(true);
  }));
  trips.addEventListener("input", () => render());
  trips.addEventListener("change", () => render(true));
  get("pilotPrint").addEventListener("click", () => {
    render();
    document.body.classList.add("pilot-printing");
    try {
      window.print();
    } catch {
      document.body.classList.remove("pilot-printing");
      set("pilotImpactStatus", "چاپ در این محیط در دسترس نیست.");
    }
  });
  window.addEventListener("afterprint", () => document.body.classList.remove("pilot-printing"));
  render();
  app.hidden = false;
  get("pilotLoading").hidden = true;
}
