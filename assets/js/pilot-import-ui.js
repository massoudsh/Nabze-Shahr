import { formatNumber } from "./format.js";
import { ZONES } from "./pilot-model.js";
import { IMPORT_FIELDS, MAX_IMPORT_BYTES, parsePilotImport, previewPilotImport } from "./pilot-import.js";

const messages = {
  columns: "ساختار ردیف با ستون‌ها سازگار نیست.",
  zone: "کد محدوده ناشناخته یا خالی است.",
  values: "زمان یا تعداد مسافر خالی یا نامعتبر است.",
  duplicate: "برای این محدوده یک ردیف معتبر قبلاً پذیرفته شده است.",
};

export function initPilotImport(get, apply) {
  const fileInput = get("pilotFile");
  const selects = { zone: get("pilotMapZone"), minutes: get("pilotMapMinutes"), riders: get("pilotMapRiders") };
  const status = get("pilotImportStatus");
  const applyButton = get("pilotApply");
  const reset = get("pilotReset");
  let dataset, preview, readId = 0;

  function updatePreview() {
    const mapping = Object.fromEntries(IMPORT_FIELDS.map((field) => [field, selects[field].value]));
    preview = dataset ? previewPilotImport(dataset, mapping) : null;
    const accepted = Object.entries(preview?.baselines ?? {});
    applyButton.disabled = accepted.length === 0;
    get("pilotImportTable").hidden = !accepted.length;
    get("pilotRejected").hidden = !preview?.rejected.length;
    const rows = get("pilotImportRows");
    rows.replaceChildren();
    for (const [zone, baseline] of accepted) {
      const row = rows.insertRow();
      [ZONES[zone].name, formatNumber(baseline.minutes), formatNumber(baseline.riders)]
        .forEach((value) => { row.insertCell().textContent = value; });
    }
    const errors = get("pilotErrors");
    errors.replaceChildren(...(preview?.rejected ?? []).map(({ row, reason }) => {
      const item = document.createElement("li");
      item.textContent = `ردیف داده‌ی ${formatNumber(row)}: ${messages[reason]}`;
      return item;
    }));
    if (dataset) status.textContent = preview
      ? `${formatNumber(accepted.length)} ردیف معتبر · ${formatNumber(preview.rejected.length)} ردشده. پیش‌نمایش هنوز اعمال نشده است.`
      : "برای هر فیلد یک ستون متفاوت انتخاب کنید؛ نگاشت ناقص یا تکراری است.";
  }

  fileInput.addEventListener("change", async () => {
    const current = ++readId;
    dataset = null;
    get("pilotMapping").hidden = true;
    updatePreview();
    const file = fileInput.files[0];
    if (!file) { status.textContent = "هنوز فایلی انتخاب نشده است."; return; }
    if (file.size > MAX_IMPORT_BYTES) { status.textContent = "حجم فایل بیش از حد مجاز است."; return; }
    status.textContent = "در حال خواندن فایل در همین مرورگر…";
    try {
      const text = await file.text();
      if (current !== readId) return;
      dataset = parsePilotImport(file.name, text);
      for (const field of IMPORT_FIELDS) {
        const select = selects[field];
        select.replaceChildren(new Option("انتخاب ستون", ""));
        for (const header of dataset.headers) select.add(new Option(header, header));
        select.value = dataset.headers.includes(field) ? field : "";
      }
      get("pilotMapping").hidden = false;
      updatePreview();
    } catch {
      if (current === readId) status.textContent = "فایل قابل خواندن نیست یا ساختار پشتیبانی‌شده ندارد. از یکی از الگوها استفاده کنید.";
    }
  });
  Object.values(selects).forEach((select) => select.addEventListener("change", updatePreview));
  applyButton.addEventListener("click", () => {
    if (!preview || !Object.keys(preview.baselines).length) return;
    apply(preview.baselines);
    reset.disabled = false;
    status.textContent = "ردیف‌های معتبر به کارگاه اعمال شدند؛ محدوده‌های دیگر از داده‌ی نمونه استفاده می‌کنند.";
  });
  reset.addEventListener("click", () => {
    apply({});
    reset.disabled = true;
    status.textContent = "همه‌ی محدوده‌ها به داده‌ی نمونه برگشتند.";
  });
}
