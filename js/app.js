/* ==========================================================
   ALFERZA | GESTIÓN DE REPORTES
   Aplicación principal
   ========================================================== */

const $ = id => document.getElementById(id);

let reports = [];
let selectedFiles = [];
let currentUser = null;
let previewRequestId = 0;
let replaceKey = null;       // "Área|YYYY-MM" cuando el usuario elige reemplazar
let popupReportId = null;    // reporte al que lleva el popup al cerrarse
let pendingConfirm = null;   // resolver de la confirmación activa
let popupTimer = null;

const VIEW_NAMES = {
  dashboard: "Panel principal",
  reports: "Reportes",
  upload: "Presentar reporte",
  review: "Revisión y aprobación",
  history: "Histórico",
  notifications: "Notificaciones",
  admin: "Administración"
};

const FILE_ICONS = {
  pdf: "fa-file-pdf",
  doc: "fa-file-word",
  docx: "fa-file-word",
  xls: "fa-file-excel",
  xlsx: "fa-file-excel",
  ppt: "fa-file-powerpoint",
  pptx: "fa-file-powerpoint",
  png: "fa-file-image",
  jpg: "fa-file-image",
  jpeg: "fa-file-image",
  csv: "fa-file-csv"
};

/* ==========================================================
   ESTILOS (se inyectan desde aquí; no requiere styles.css)
   ========================================================== */

const APP_STYLES = `
#uploadForm { position: relative; }

/* Popup */
.alf-overlay {
  position: fixed; inset: 0; z-index: 1000;
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
  background: rgba(6, 18, 44, .55);
  backdrop-filter: blur(4px);
  opacity: 0; transition: opacity .22s ease;
}
.alf-overlay.is-open { opacity: 1; }
.alf-overlay.hidden { display: none; }

.alf-popup {
  position: relative; width: min(470px, 100%);
  background: #fff; border-radius: 20px;
  box-shadow: 0 30px 70px rgba(0, 32, 92, .32);
  overflow: hidden;
  transform: translateY(14px) scale(.98);
  transition: transform .26s ease;
}
.alf-overlay.is-open .alf-popup { transform: none; }
.alf-popup::before {
  content: ""; position: absolute; inset: 0 0 auto 0; height: 4px;
  background: linear-gradient(90deg, #0a84ff, #00205c);
}
.alf-popup.alf-approved::before,
.alf-popup.alf-success::before { background: linear-gradient(90deg, #22c55e, #15803d); }
.alf-popup.alf-error::before { background: linear-gradient(90deg, #f97316, #dc2626); }

.alf-x {
  position: absolute; top: 14px; right: 14px;
  width: 34px; height: 34px; border: 0; border-radius: 10px;
  background: #f1f5f9; color: #475569; cursor: pointer;
  display: grid; place-items: center;
}
.alf-x:hover { background: #e2e8f0; }

.alf-head { padding: 30px 28px 6px; text-align: center; }
.alf-icon {
  width: 64px; height: 64px; margin: 0 auto 14px;
  border-radius: 18px; display: grid; place-items: center;
  font-size: 26px; background: #e6efff; color: #0a84ff;
}
.alf-approved .alf-icon,
.alf-success .alf-icon { background: #dcfce7; color: #15803d; }
.alf-error .alf-icon { background: #ffedd5; color: #c2410c; }

.alf-kicker {
  display: block; font-size: 11px; font-weight: 700;
  letter-spacing: .1em; text-transform: uppercase; color: #0a84ff;
}
.alf-approved .alf-kicker,
.alf-success .alf-kicker { color: #15803d; }
.alf-error .alf-kicker { color: #c2410c; }

.alf-head h3 { margin: 6px 0 4px; color: #00205c; font-size: 19px; line-height: 1.3; }
.alf-sub { margin: 0; color: #64748b; font-size: 13px; text-transform: capitalize; }

.alf-body { padding: 16px 28px 4px; }
.alf-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.alf-list li {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 14px; border-radius: 12px;
  background: #f5f8fc; border: 1px solid #e6edf6;
}
.alf-li-icon {
  width: 34px; height: 34px; flex: none; border-radius: 10px;
  display: grid; place-items: center;
  background: #fff; color: #0a84ff; box-shadow: 0 1px 2px rgba(0,0,0,.06);
}
.alf-list small {
  display: block; font-size: 11px; color: #64748b;
  text-transform: uppercase; letter-spacing: .04em;
}
.alf-list strong { color: #00205c; font-size: 14px; }

.alf-note {
  margin: 14px 0 0; padding: 12px 14px; border-radius: 12px;
  background: #eef5ff; color: #334155; font-size: 13px; line-height: 1.5;
}
.alf-approved .alf-note,
.alf-success .alf-note { background: #f0fdf4; }
.alf-error .alf-note { background: #fff7ed; }

.alf-foot {
  display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;
  padding: 22px 28px 26px;
}

/* Candado sobre el formulario */
.alf-form-lock {
  position: absolute; inset: 0; z-index: 20;
  display: flex; align-items: center; justify-content: center;
  padding: 24px; border-radius: inherit;
  background: rgba(241, 245, 252, .86);
  backdrop-filter: blur(3px);
}
.alf-form-lock.hidden { display: none; }

.alf-lock-card {
  width: min(420px, 100%); text-align: center; padding: 26px;
  border-radius: 18px; background: #fff; border: 1px solid #e2e8f0;
  box-shadow: 0 18px 40px rgba(0, 32, 92, .14);
  animation: alfIn .3s ease-out;
}
.alf-lock-ring {
  width: 60px; height: 60px; margin: 0 auto 12px; border-radius: 50%;
  display: grid; place-items: center; font-size: 22px;
  background: #e6efff; color: #0a84ff;
  box-shadow: 0 0 0 8px rgba(10, 132, 255, .08);
}
.alf-lock-card.is-approved .alf-lock-ring {
  background: #dcfce7; color: #15803d;
  box-shadow: 0 0 0 8px rgba(34, 197, 94, .1);
}
.alf-lock-card h4 { margin: 0 0 6px; color: #00205c; font-size: 17px; }
.alf-lock-card p { margin: 0 0 18px; color: #475569; font-size: 13px; line-height: 1.5; }
.alf-lock-actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }

/* Banner de reemplazo */
.alf-banner {
  display: flex; align-items: center; gap: 12px;
  padding: 14px 16px; margin-bottom: 20px; border-radius: 14px;
  background: #ecfdf5; border: 1px solid #a7f3d0;
}
.alf-banner.hidden { display: none; }
.alf-banner > i { color: #047857; font-size: 18px; }
.alf-banner > div { flex: 1; }
.alf-banner strong { display: block; color: #064e3b; font-size: 14px; }
.alf-banner span { font-size: 13px; color: #475569; }

/* Tabla de envíos */
.alf-current td { background: #f5f9ff; }
.alf-pending td { color: #64748b; }
.alf-muted { color: #94a3b8; }
.alf-actions { white-space: nowrap; text-align: right; }
.alf-actions > * { margin-left: 6px; vertical-align: middle; }
.alf-flash td { animation: alfFlash 2.8s ease-out; }
.alf-pulse { animation: alfPulse 1s ease-in-out 3; }

@keyframes alfFlash { 0% { background: #dbeafe; } 100% { background: transparent; } }
@keyframes alfPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(10, 132, 255, .5); }
  50% { box-shadow: 0 0 0 8px rgba(10, 132, 255, 0); }
}
@keyframes alfIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
`;

function injectStyles() {
  if (document.getElementById("alfStyles")) return;

  const style = document.createElement("style");
  style.id = "alfStyles";
  style.textContent = APP_STYLES;
  document.head.appendChild(style);
}

/* ==========================================================
   UTILIDADES
   ========================================================== */

function toast(message, type = "info") {
  const container = $("toastContainer");

  if (!container) {
    console.log(message);
    return;
  }

  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;

  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

function normalizePeriod(value) {
  if (!value) return "";

  if (/^\d{4}-\d{2}$/.test(value)) return value;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function periodLabel(value) {
  const normalized = normalizePeriod(value);

  if (!normalized) return "—";

  const [year, month] = normalized.split("-");

  return new Date(Number(year), Number(month) - 1, 1)
    .toLocaleDateString("es-PE", { month: "long", year: "numeric" });
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

const statusClass = (status = "") =>
  `status-${String(status).toLowerCase().replaceAll(" ", "-")}`;

const fileIcon = (name = "") =>
  FILE_ICONS[name.split(".").pop().toLowerCase()] || "fa-file";

const fileSizeMB = size =>
  `${(Number(size) / 1024 / 1024).toFixed(2)} MB`;

const currentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const selectedPeriodValue = () => $("globalPeriod")?.value || currentPeriod();

const reportPeriod = report => normalizePeriod(report.Periodo || report.Period);
const reportTitle = report => report.Titulo || report.Title || "Reporte sin título";
const reportCode = report => report.Codigo || report.CodigoReporte || report.id || "—";
const findReport = id => reports.find(report => String(report.id) === String(id));

function findPeriodReport(area, period) {
  const normalized = normalizePeriod(period);

  if (!area || !normalized) return null;

  return reports.find(report =>
    report.Area === area && reportPeriod(report) === normalized
  ) || null;
}

const matchesText = (values, query) =>
  !query || values.join(" ").toLowerCase().includes(query);

const emptyRow = (colspan, message) =>
  `<tr><td colspan="${colspan}" class="table-empty">${message}</td></tr>`;

function parseReportFiles(report) {
  if (Array.isArray(report.Archivos)) return report.Archivos;

  try {
    const files = JSON.parse(report.ArchivosJSON || "[]");
    return Array.isArray(files) ? files : [];
  } catch (error) {
    console.warn("No se pudieron interpretar los archivos del reporte.", error);
    return [];
  }
}

/* ==========================================================
   NAVEGACIÓN
   ========================================================== */

function showView(name) {
  document.querySelectorAll(".view").forEach(view =>
    view.classList.toggle("active", view.id === `view-${name}`)
  );

  document.querySelectorAll(".nav-item[data-view]").forEach(button =>
    button.classList.toggle("active", button.dataset.view === name)
  );

  $("breadcrumbCurrent").textContent = VIEW_NAMES[name] || name;
  $("sidebar")?.classList.remove("open");

  if (name === "dashboard") renderDashboard();
  if (["reports", "history", "review"].includes(name)) renderTables();
  if (name === "upload") refreshUploadState();
}

function bindNavigation() {
  document.addEventListener("click", event => {
    const nav = event.target.closest("[data-view]");

    if (nav) {
      event.preventDefault();
      showView(nav.dataset.view);
    }

    if (event.target.closest("[data-close-modal]")) {
      closeModals();
    }
  });

  $("menuToggle")?.addEventListener("click", () =>
    $("sidebar")?.classList.add("open")
  );

  $("sidebarClose")?.addEventListener("click", () =>
    $("sidebar")?.classList.remove("open")
  );

  $("globalPeriod")?.addEventListener("change", renderDashboard);

  $("logoutBtn")?.addEventListener("click", async () => {
    try {
      await AuthService.logout();
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

/* ==========================================================
   PANEL PRINCIPAL
   ========================================================== */

function renderDashboard() {
  const period = selectedPeriodValue();
  const periodReports = reports.filter(report => reportPeriod(report) === period);

  const expected = APP_CONFIG.departments.length;
  const received = periodReports.filter(r => r.Estado !== "Pendiente").length;
  const pending = Math.max(
    expected - received,
    periodReports.filter(r => r.Estado === "Pendiente").length
  );
  const reviewing = periodReports.filter(r =>
    ["En revisión", "Observado"].includes(r.Estado)
  ).length;
  const percentage = expected ? Math.round((received / expected) * 100) : 0;

  $("kpiExpected").textContent = expected;
  $("kpiReceived").textContent = received;
  $("kpiPending").textContent = pending;
  $("kpiReview").textContent = reviewing;
  $("kpiReceivedHint").textContent = `${periodReports.length} registros del periodo`;
  $("compliancePercent").textContent = `${percentage}%`;
  $("complianceCount").textContent = `${received} de ${expected} áreas con entrega`;
  $("complianceBar").style.width = `${percentage}%`;
  $("dashboardPeriodLabel").textContent = periodLabel(period);

  $("departmentProgress").innerHTML = APP_CONFIG.departments.map(area => {
    const done = periodReports.some(r => r.Area === area && r.Estado !== "Pendiente");

    return `
      <div>
        <div class="dept-row-head">
          <span>${escapeHtml(area)}</span>
          <span>${done ? "Presentado" : "Pendiente"}</span>
        </div>
        <div class="dept-track">
          <div class="dept-fill" style="width:${done ? 100 : 0}%"></div>
        </div>
      </div>`;
  }).join("");

  const recent = [...reports]
    .filter(r => r.FechaPresentacion)
    .sort((a, b) => new Date(b.FechaPresentacion) - new Date(a.FechaPresentacion))
    .slice(0, 4);

  $("recentActivity").innerHTML = recent.length
    ? recent.map(report => `
        <div class="activity-item">
          <div class="activity-icon"><i class="fa-regular fa-file-lines"></i></div>
          <div class="activity-copy">
            <strong>${escapeHtml(reportTitle(report))}</strong>
            <span>${escapeHtml(report.Area || "Área")} · ${escapeHtml(report.Estado || "Presentado")}</span>
          </div>
          <div class="activity-time">${formatDate(report.FechaPresentacion)}</div>
        </div>`).join("")
    : `<div class="empty-state compact">No hay movimientos recientes.</div>`;

  $("dashboardReports").innerHTML =
    periodReports.slice(0, 5).map(report => reportRow(report, true)).join("") ||
    emptyRow(6, "No hay reportes para este periodo.");
}

/* ==========================================================
   TABLAS
   ========================================================== */

function reportRow(report, compact = false) {
  return `
    <tr>
      <td>
        <div class="report-cell">
          <div class="file-type-icon"><i class="fa-regular fa-file-lines"></i></div>
          <div>
            <strong>${escapeHtml(reportTitle(report))}</strong>
            <small>${escapeHtml(reportCode(report))}</small>
          </div>
        </div>
      </td>
      <td>${escapeHtml(report.Area || "—")}</td>
      ${compact ? "" : `<td>${escapeHtml(report.Responsable || "—")}</td>`}
      <td>${escapeHtml(periodLabel(reportPeriod(report)))}</td>
      <td>${formatDate(report.FechaPresentacion || report.createdDateTime)}</td>
      <td>
        <span class="status-pill ${statusClass(report.Estado || "Presentado")}">
          ${escapeHtml(report.Estado || "Presentado")}
        </span>
      </td>
      <td>
        <button class="row-action" data-detail="${escapeHtml(report.id)}" title="Ver detalle">
          <i class="fa-regular fa-eye"></i>
        </button>
      </td>
    </tr>`;
}

function renderTables() {
  /* REPORTES */
  const query = ($("reportSearch").value || "").toLowerCase();
  const area = $("areaFilter").value;
  const status = $("statusFilter").value;
  const year = $("yearFilter").value;

  const filtered = reports.filter(r =>
    matchesText([r.Titulo, r.Title, r.Codigo, r.Responsable, r.Area], query) &&
    (!area || r.Area === area) &&
    (!status || r.Estado === status) &&
    (!year || reportPeriod(r).startsWith(year))
  );

  $("reportsTable").innerHTML =
    filtered.map(r => reportRow(r)).join("") ||
    emptyRow(7, "No se encontraron reportes.");

  $("reportCount").textContent = `${filtered.length} reportes`;

  /* HISTÓRICO */
  const historyQuery = ($("historySearch").value || "").toLowerCase();
  const historyArea = $("historyArea").value;
  const historyYear = $("historyYear").value;

  const history = [...reports]
    .sort((a, b) =>
      new Date(b.FechaPresentacion || 0) - new Date(a.FechaPresentacion || 0)
    )
    .filter(r =>
      matchesText([r.Titulo, r.Title, r.Area, r.Codigo, r.Responsable], historyQuery) &&
      (!historyArea || r.Area === historyArea) &&
      (!historyYear || reportPeriod(r).startsWith(historyYear))
    );

  $("historyTable").innerHTML =
    history.map(r => reportRow(r)).join("") ||
    emptyRow(7, "No hay reportes que coincidan con los filtros.");

  /* REVISIÓN */
  const review = reports.filter(r =>
    ["En revisión", "Observado", "Presentado"].includes(r.Estado)
  );

  $("reviewTable").innerHTML =
    review.map(r => reportRow(r)).join("") ||
    emptyRow(7, "No hay reportes por revisar.");

  $("reviewBadge").textContent = review.length;
}

/* ==========================================================
   ÁREAS
   ========================================================== */

function populateAreas() {
  const options = APP_CONFIG.departments.map(department => `
    <option value="${escapeHtml(department)}">${escapeHtml(department)}</option>
  `).join("");

  ["areaFilter", "historyArea", "uploadArea"].forEach(id => {
    const element = $(id);
    if (!element) return;

    const placeholder = element.options[0]?.outerHTML || "";
    element.innerHTML = placeholder + options;
  });

  $("adminAreas").innerHTML = APP_CONFIG.departments.map(department => `
    <div class="admin-area-item">
      <span class="area-dot"></span>
      ${escapeHtml(department)}
    </div>`).join("");
}

/* ==========================================================
   POPUPS
   ========================================================== */

function openPopup({
  variant = "info",
  icon = "fa-circle-info",
  kicker = "",
  title = "",
  subtitle = "",
  items = [],
  note = "",
  actions = "",
  reportId = null
}) {
  clearTimeout(popupTimer);

  popupReportId = reportId;

  const overlay = $("alfOverlay");
  const popup = $("alfPopup");

  popup.className = `alf-popup alf-${variant}`;

  popup.innerHTML = `
    <button type="button" class="alf-x" data-popup-close aria-label="Cerrar">
      <i class="fa-solid fa-xmark"></i>
    </button>

    <div class="alf-head">
      <div class="alf-icon"><i class="fa-solid ${icon}"></i></div>
      <span class="alf-kicker">${escapeHtml(kicker)}</span>
      <h3>${escapeHtml(title)}</h3>
      ${subtitle ? `<p class="alf-sub">${escapeHtml(subtitle)}</p>` : ""}
    </div>

    ${items.length || note ? `
      <div class="alf-body">
        ${items.length ? `
          <ul class="alf-list">
            ${items.map(([itemIcon, label, value]) => `
              <li>
                <span class="alf-li-icon"><i class="fa-solid ${itemIcon}"></i></span>
                <div>
                  <small>${escapeHtml(label)}</small>
                  <strong>${escapeHtml(value)}</strong>
                </div>
              </li>`).join("")}
          </ul>` : ""}
        ${note ? `<p class="alf-note">${escapeHtml(note)}</p>` : ""}
      </div>` : ""}

    <div class="alf-foot">${actions}</div>`;

  overlay.classList.remove("hidden");
  requestAnimationFrame(() => overlay.classList.add("is-open"));
}

/* Cierra el popup. Si tiene reporte asociado, lleva a la tabla. */
function closePopup(redirect = true) {
  settleConfirm(false);

  const overlay = $("alfOverlay");

  if (!overlay || overlay.classList.contains("hidden")) return;

  const reportId = popupReportId;

  popupReportId = null;
  overlay.classList.remove("is-open");

  popupTimer = setTimeout(() => overlay.classList.add("hidden"), 220);

  if (redirect && reportId) {
    setTimeout(() => revealReport(reportId), 260);
  }
}

function settleConfirm(value) {
  if (!pendingConfirm) return;

  const resolve = pendingConfirm;
  pendingConfirm = null;
  resolve(value);
}

function askConfirm({
  variant = "info",
  icon = "fa-circle-question",
  kicker = "Confirmación",
  title,
  subtitle = "",
  note = "",
  confirmText = "Confirmar"
}) {
  return new Promise(resolve => {
    settleConfirm(false);
    pendingConfirm = resolve;

    openPopup({
      variant,
      icon,
      kicker,
      title,
      subtitle,
      note,
      actions: `
        <button type="button" class="btn btn-outline" data-popup-close>Cancelar</button>
        <button type="button" class="btn btn-primary" data-confirm-yes>${escapeHtml(confirmText)}</button>`
    });
  });
}

function showLockedPopup(state) {
  const { existing, area, period, approved } = state;

  openPopup({
    variant: approved ? "approved" : "locked",
    icon: approved ? "fa-circle-check" : "fa-lock",
    kicker: approved ? "Reporte aprobado" : "Periodo ya presentado",
    title: approved
      ? `El reporte de ${area} ya fue aprobado`
      : `Ya existe un reporte de ${area}`,
    subtitle: periodLabel(period),
    items: [
      ["fa-user", "Presentado por", existing.Responsable || "—"],
      ["fa-calendar-day", "Fecha de envío", formatDate(existing.FechaPresentacion)],
      ["fa-paperclip", "Archivos", `${parseReportFiles(existing).length} archivo(s)`]
    ],
    note: approved
      ? "Los reportes aprobados no pueden reemplazarse."
      : "Solo puede existir un reporte por área y mes. Para actualizarlo, usa el botón Reemplazar en la tabla.",
    reportId: existing.id,
    actions: `
      <button type="button" class="btn btn-primary" data-popup-close>
        <i class="fa-solid fa-arrow-down"></i> Ver en la tabla
      </button>
      ${approved ? "" : `
        <button type="button" class="btn btn-outline" data-popup-clear>Elegir otra área</button>`}`
  });
}

function showSuccessPopup({ reportId, area, period, fileCount, replaced }) {
  openPopup({
    variant: "success",
    icon: "fa-circle-check",
    kicker: replaced ? "Reemplazo completado" : "Envío completado",
    title: replaced
      ? "Reporte reemplazado correctamente"
      : "Reporte registrado correctamente",
    subtitle: `${area} · ${periodLabel(period)}`,
    items: [
      ["fa-paperclip", "Archivos cargados", String(fileCount)],
      ["fa-calendar-day", "Fecha de envío", formatDate(new Date())]
    ],
    note: "El reporte ya aparece en la tabla del periodo.",
    reportId,
    actions: `
      <button type="button" class="btn btn-primary" data-popup-close>
        <i class="fa-solid fa-arrow-down"></i> Ver en la tabla
      </button>`
  });
}

function showErrorPopup(message) {
  openPopup({
    variant: "error",
    icon: "fa-triangle-exclamation",
    kicker: "No se pudo completar",
    title: "Ocurrió un problema",
    note: message,
    actions: `
      <button type="button" class="btn btn-primary" data-popup-close>Entendido</button>`
  });
}

/* ==========================================================
   ESTADO DEL FORMULARIO (un reporte por área y mes)
   ========================================================== */

function getFormState() {
  const area = $("uploadArea").value;
  const period = normalizePeriod($("uploadPeriod").value);
  const existing = findPeriodReport(area, period);
  const approved = existing?.Estado === "Aprobado";
  const replacing = Boolean(existing) && !approved && replaceKey === `${area}|${period}`;

  return {
    area,
    period,
    existing,
    approved,
    replacing,
    locked: Boolean(existing) && !replacing
  };
}

function renderFormLock(state) {
  const lock = $("formLock");

  if (!state.locked) {
    lock.classList.add("hidden");
    lock.innerHTML = "";
    return;
  }

  const approved = state.approved;

  lock.innerHTML = `
    <div class="alf-lock-card ${approved ? "is-approved" : ""}">
      <div class="alf-lock-ring">
        <i class="fa-solid ${approved ? "fa-circle-check" : "fa-lock"}"></i>
      </div>
      <h4>${approved ? "Reporte aprobado" : "Periodo ya presentado"}</h4>
      <p>
        ${approved
          ? `El reporte de ${escapeHtml(state.area)} fue aprobado y no puede modificarse.`
          : `${escapeHtml(state.area)} ya presentó un reporte en ${escapeHtml(periodLabel(state.period))}.`}
      </p>
      <div class="alf-lock-actions">
        <button type="button" class="btn btn-primary btn-sm" data-go-row="${escapeHtml(state.existing.id)}">
          <i class="fa-solid fa-arrow-down"></i> Ver en la tabla
        </button>
        <button type="button" class="btn btn-outline btn-sm" data-clear-form>
          Elegir otra área
        </button>
      </div>
    </div>`;

  lock.classList.remove("hidden");
}

function renderReplaceBanner(state) {
  const banner = $("replaceBanner");

  if (!state.replacing) {
    banner.classList.add("hidden");
    banner.innerHTML = "";
    return;
  }

  banner.innerHTML = `
    <i class="fa-solid fa-rotate"></i>
    <div>
      <strong>Reemplazando el reporte de ${escapeHtml(state.area)}</strong>
      <span>${escapeHtml(periodLabel(state.period))} · Los archivos anteriores se enviarán a la papelera al guardar.</span>
    </div>
    <button type="button" class="btn btn-outline btn-sm" data-clear-form>Cancelar</button>`;

  banner.classList.remove("hidden");
}

function setSubmitting(button, loading = false) {
  const state = getFormState();

  button.disabled = loading || state.locked;

  if (loading) {
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Registrando...`;
    return;
  }

  button.innerHTML = state.replacing
    ? `<i class="fa-solid fa-rotate"></i> Reemplazar reporte`
    : `<i class="fa-solid fa-paper-plane"></i> Registrar reporte`;
}

/* Recalcula formulario y tabla. Con reveal = true muestra el popup si el periodo ya está presentado. */
function refreshUploadState({ reveal = false } = {}) {
  const state = getFormState();

  renderPeriodSummary(state);
  renderFormLock(state);
  renderReplaceBanner(state);
  setSubmitting($("submitReportBtn"));

  if (reveal && state.locked) {
    showLockedPopup(state);
  }
}

/* ==========================================================
   TABLA DEL PERIODO
   ========================================================== */

const actionButtons = report => `
  <button type="button" class="row-action" data-detail="${escapeHtml(report.id)}" title="Ver detalle">
    <i class="fa-regular fa-eye"></i>
  </button>
  ${report.Estado === "Aprobado" ? "" : `
    <button type="button" class="btn btn-outline btn-sm" data-replace-id="${escapeHtml(report.id)}">
      <i class="fa-solid fa-rotate"></i> Reemplazar
    </button>`}`;

function renderPeriodSummary(state = getFormState()) {
  const container = $("periodSummary");
  if (!container) return;

  const period = state.period || currentPeriod();

  container.innerHTML = state.area
    ? areaHistoryHtml(state.area, period, state)
    : allAreasHtml(period);
}

function areaHistoryHtml(area, period, state) {
  const history = reports
    .filter(r => r.Area === area)
    .sort((a, b) => reportPeriod(b).localeCompare(reportPeriod(a)));

  const pendingRow = state.existing ? "" : `
    <tr class="alf-pending">
      <td><strong>${escapeHtml(periodLabel(period))}</strong></td>
      <td colspan="5" class="alf-muted">Aún no hay reporte para este mes</td>
      <td class="alf-actions">
        <button type="button" class="btn btn-primary btn-sm" data-focus-form>
          <i class="fa-solid fa-plus"></i> Presentar
        </button>
      </td>
    </tr>`;

  const rows = history.map(report => `
    <tr data-row-id="${escapeHtml(report.id)}"
        class="${reportPeriod(report) === period ? "alf-current" : ""}">
      <td>${escapeHtml(periodLabel(reportPeriod(report)))}</td>
      <td>
        <strong>${escapeHtml(reportTitle(report))}</strong>
        <small>${escapeHtml(reportCode(report))}</small>
      </td>
      <td>
        <span class="status-pill ${statusClass(report.Estado)}">
          ${escapeHtml(report.Estado || "Presentado")}
        </span>
      </td>
      <td>${escapeHtml(report.Responsable || "—")}</td>
      <td>${formatDate(report.FechaPresentacion)}</td>
      <td>${parseReportFiles(report).length}</td>
      <td class="alf-actions">${actionButtons(report)}</td>
    </tr>`).join("");

  return `
    <div class="panel-heading">
      <div>
        <h2>Envíos de ${escapeHtml(area)}</h2>
        <p>Un reporte por mes · historial del área</p>
      </div>
      <button type="button" class="text-btn" data-clear-area>Ver todas las áreas</button>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>PERIODO</th>
            <th>REPORTE</th>
            <th>ESTADO</th>
            <th>RESPONSABLE</th>
            <th>FECHA</th>
            <th>ARCHIVOS</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${pendingRow}${rows}</tbody>
      </table>
    </div>`;
}

function allAreasHtml(period) {
  const presented = APP_CONFIG.departments.filter(area =>
    findPeriodReport(area, period)
  ).length;

  const rows = APP_CONFIG.departments.map(area => {
    const report = findPeriodReport(area, period);

    if (!report) {
      return `
        <tr class="alf-pending">
          <td><strong>${escapeHtml(area)}</strong></td>
          <td><span class="status-pill status-pendiente">Pendiente</span></td>
          <td colspan="3" class="alf-muted">Sin reporte presentado</td>
          <td class="alf-actions">
            <button type="button" class="btn btn-primary btn-sm" data-pick-area="${escapeHtml(area)}">
              <i class="fa-solid fa-plus"></i> Presentar
            </button>
          </td>
        </tr>`;
    }

    return `
      <tr data-row-id="${escapeHtml(report.id)}">
        <td><strong>${escapeHtml(area)}</strong></td>
        <td>
          <span class="status-pill ${statusClass(report.Estado)}">
            ${escapeHtml(report.Estado || "Presentado")}
          </span>
        </td>
        <td>${escapeHtml(report.Responsable || "—")}</td>
        <td>${formatDate(report.FechaPresentacion)}</td>
        <td>${parseReportFiles(report).length}</td>
        <td class="alf-actions">${actionButtons(report)}</td>
      </tr>`;
  }).join("");

  return `
    <div class="panel-heading">
      <div>
        <h2>Reportes de ${escapeHtml(periodLabel(period))}</h2>
        <p>Un reporte por área · selecciona un área para ver su historial</p>
      </div>
      <span class="subtle-tag">${presented} de ${APP_CONFIG.departments.length} áreas</span>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>ÁREA</th>
            <th>ESTADO</th>
            <th>RESPONSABLE</th>
            <th>FECHA</th>
            <th>ARCHIVOS</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

/* ==========================================================
   NAVEGACIÓN HACIA LA TABLA Y EL FORMULARIO
   ========================================================== */

function revealReport(id) {
  const row = document.querySelector(`[data-row-id="${CSS.escape(String(id))}"]`);
  const target = row || $("periodSummary");

  target?.scrollIntoView({ behavior: "smooth", block: "center" });

  if (!row) return;

  row.classList.remove("alf-flash");
  void row.offsetWidth;
  row.classList.add("alf-flash");

  const button = row.querySelector("[data-replace-id]");
  button?.classList.add("alf-pulse");

  setTimeout(() => {
    row.classList.remove("alf-flash");
    button?.classList.remove("alf-pulse");
  }, 2800);
}

function scrollToForm() {
  $("uploadForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function pickArea(area) {
  replaceKey = null;
  $("uploadArea").value = area;
  refreshUploadState();
  scrollToForm();
}

function startReplace(id) {
  const report = findReport(id);

  if (!report) return;

  if (report.Estado === "Aprobado") {
    showLockedPopup({
      area: report.Area,
      period: reportPeriod(report),
      existing: report,
      approved: true
    });
    return;
  }

  const period = reportPeriod(report);

  replaceKey = `${report.Area}|${period}`;

  $("uploadArea").value = report.Area;
  $("uploadPeriod").value = period;
  $("uploadTitle").value = reportTitle(report);
  $("uploadDescription").value = report.Descripcion || "";

  selectedFiles = [];
  renderSelectedFiles();
  refreshUploadState();
  scrollToForm();
}

function clearArea() {
  replaceKey = null;
  $("uploadArea").value = "";
  refreshUploadState();
}

function clearForm() {
  replaceKey = null;
  $("uploadArea").value = "";
  $("uploadTitle").value = "";
  $("uploadDescription").value = "";

  selectedFiles = [];
  renderSelectedFiles();
  refreshUploadState();
}

/* ==========================================================
   DETALLE DEL REPORTE
   ========================================================== */

function openDetail(id) {
  const report = findReport(id);
  if (!report) return;

  const files = parseReportFiles(report);

  $("detailTitle").textContent = reportTitle(report);
  $("detailSubtitle").textContent = `${reportCode(report)} · ${report.Area || ""}`;

  const fields = [
    ["Área", report.Area],
    ["Responsable", report.Responsable],
    ["Periodo", periodLabel(reportPeriod(report))],
    ["Presentación", formatDate(report.FechaPresentacion || report.createdDateTime)],
    ["Estado", report.Estado]
  ];

  const filesHtml = files.length
    ? files.map((file, index) => `
        <div class="selected-file">
          <i class="fa-solid ${fileIcon(file.name)}"></i>
          <span>${escapeHtml(file.name)}</span>
          <small>${file.size ? fileSizeMB(file.size) : ""}</small>
          <div class="file-actions">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-preview-report="${escapeHtml(report.id)}"
              data-preview-index="${index}">
              <i class="fa-regular fa-eye"></i> Ver
            </button>
            ${file.webUrl ? `
              <a class="btn btn-outline btn-sm"
                 href="${escapeHtml(file.webUrl)}"
                 target="_blank"
                 rel="noopener noreferrer">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> Abrir
              </a>` : ""}
          </div>
        </div>`).join("")
    : `<div class="empty-state compact">Este reporte no tiene documentos adjuntos registrados.</div>`;

  $("detailBody").innerHTML = `
    <div class="detail-grid">
      ${fields.map(([label, value]) => `
        <div class="detail-field">
          <small>${escapeHtml(label)}</small>
          <strong>${escapeHtml(value || "—")}</strong>
        </div>`).join("")}
    </div>

    <div class="detail-description">
      ${escapeHtml(report.Descripcion || "Sin descripción adicional.")}
    </div>

    <div class="detail-files">
      <h3>Documentos adjuntos</h3>
      ${filesHtml}
    </div>`;

  $("detailActions").innerHTML = `
    <button class="btn btn-outline" data-close-modal>Cerrar</button>
    ${report.Estado !== "Aprobado" ? `
      <button class="btn btn-primary" data-approve="${escapeHtml(report.id)}">
        <i class="fa-solid fa-check"></i> Aprobar
      </button>` : ""}`;

  $("detailModal").classList.remove("hidden");
}

/* ==========================================================
   VISTA PREVIA DEL DOCUMENTO
   ========================================================== */

function showPreviewFallback(file, message) {
  $("previewBody").innerHTML = `
    <div class="preview-fallback">
      <div class="preview-fallback-icon">
        <i class="fa-solid ${fileIcon(file.name)}"></i>
      </div>
      <h3>Vista previa no disponible</h3>
      <p>${escapeHtml(message)}</p>
      <small>Puedes abrir el documento original con el botón de la parte inferior.</small>
    </div>`;
}

async function openFilePreview(report, index) {
  const file = parseReportFiles(report)[index];
  if (!file) return;

  closeModals();

  const requestId = ++previewRequestId;

  $("previewTitle").textContent = file.name || "Documento";
  $("previewMeta").textContent = `${reportCode(report)} · ${report.Area || ""}`;

  const originalLink = $("openOriginalLink");

  if (file.webUrl) {
    originalLink.href = file.webUrl;
    originalLink.classList.remove("disabled");
  } else {
    originalLink.removeAttribute("href");
    originalLink.classList.add("disabled");
  }

  $("previewBody").innerHTML = `
    <div class="preview-loading">
      <i class="fa-solid fa-spinner fa-spin"></i>
      <span>Cargando vista previa...</span>
    </div>`;

  $("previewModal").classList.remove("hidden");

  if (!file.id) {
    showPreviewFallback(
      file,
      "Este registro no tiene el identificador del archivo. Los archivos nuevos sí permiten vista previa."
    );
    return;
  }

  try {
    const previewUrl = await GraphService.getFilePreviewUrl(file.id);

    if (requestId !== previewRequestId) return;

    $("previewBody").innerHTML = `
      <iframe
        src="${escapeHtml(previewUrl)}"
        title="${escapeHtml(file.name)}"
        allow="fullscreen">
      </iframe>`;

  } catch (error) {
    console.error("Error generando vista previa:", error);

    if (requestId === previewRequestId) {
      showPreviewFallback(file, error.message || "No se pudo generar la vista previa.");
    }
  }
}

function closePreview() {
  previewRequestId++;

  $("previewBody").innerHTML = `
    <div class="empty-state">Selecciona un documento.</div>`;
}

function closeModals() {
  document.querySelectorAll(".modal").forEach(modal =>
    modal.classList.add("hidden")
  );

  closePreview();
}

/* ==========================================================
   APROBACIÓN
   ========================================================== */

async function approveReport(button) {
  const report = findReport(button.dataset.approve);

  if (!report) return;

  const confirmed = await askConfirm({
    variant: "approved",
    icon: "fa-circle-check",
    kicker: "Confirmar aprobación",
    title: "Aprobar este reporte",
    subtitle: `${reportCode(report)} · ${report.Area || ""}`,
    note: "Una vez aprobado, el reporte no podrá reemplazarse.",
    confirmText: "Sí, aprobar"
  });

  if (!confirmed) return;

  button.disabled = true;

  try {
    await GraphService.updateReportStatus(report.id, "Aprobado");

    report.Estado = "Aprobado";

    closeModals();
    renderDashboard();
    renderTables();
    refreshUploadState();

    openPopup({
      variant: "approved",
      icon: "fa-circle-check",
      kicker: "Aprobación completada",
      title: "Reporte aprobado",
      subtitle: `${report.Area || ""} · ${periodLabel(reportPeriod(report))}`,
      note: "El reporte quedó aprobado y bloqueado para reemplazo.",
      actions: `<button type="button" class="btn btn-primary" data-popup-close>Entendido</button>`
    });

  } catch (error) {
    showErrorPopup(error.message || "No se pudo aprobar el reporte.");

  } finally {
    button.disabled = false;
  }
}

/* ==========================================================
   DELEGACIÓN DE EVENTOS
   ========================================================== */

function bindTableActions() {
  const actions = [
    ["[data-replace-id]", el => startReplace(el.dataset.replaceId)],
    ["[data-pick-area]", el => pickArea(el.dataset.pickArea)],
    ["[data-go-row]", el => revealReport(el.dataset.goRow)],
    ["[data-focus-form]", () => scrollToForm()],
    ["[data-clear-area]", () => clearArea()],
    ["[data-clear-form]", () => clearForm()],
    ["[data-popup-clear]", () => { closePopup(false); clearArea(); }],
    ["[data-popup-close]", () => closePopup(true)],
    ["[data-confirm-yes]", () => { settleConfirm(true); closePopup(false); }],
    ["[data-preview-index]", el => {
      const report = findReport(el.dataset.previewReport);
      if (report) openFilePreview(report, Number(el.dataset.previewIndex));
    }],
    ["[data-detail]", el => openDetail(el.dataset.detail)],
    ["[data-approve]", el => approveReport(el)]
  ];

  document.addEventListener("click", event => {
    for (const [selector, handler] of actions) {
      const el = event.target.closest(selector);

      if (el) {
        handler(el);
        return;
      }
    }
  });

  [
    "reportSearch", "areaFilter", "statusFilter", "yearFilter",
    "historySearch", "historyArea", "historyYear"
  ].forEach(id => {
    $(id)?.addEventListener("input", renderTables);
    $(id)?.addEventListener("change", renderTables);
  });
}

/* ==========================================================
   CARGA DE ARCHIVOS
   ========================================================== */

function renderSelectedFiles() {
  const max = APP_CONFIG.app.maxFilesPerSubmission;

  if (selectedFiles.length > max) {
    selectedFiles = selectedFiles.slice(0, max);
    toast(`Se permite un máximo de ${max} archivos.`, "error");
  }

  $("selectedFiles").innerHTML = selectedFiles.map((file, index) => `
    <div class="selected-file">
      <i class="fa-solid ${fileIcon(file.name)}"></i>
      <span>${escapeHtml(file.name)}</span>
      <small>${fileSizeMB(file.size)}</small>
      <button type="button" data-remove-file="${index}" aria-label="Eliminar archivo">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>`).join("");
}

function bindUpload() {
  const input = $("fileInput");
  const drop = $("dropzone");

  const addFiles = files => {
    selectedFiles = [...selectedFiles, ...Array.from(files)];
    renderSelectedFiles();
  };

  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });

  ["dragenter", "dragover"].forEach(eventName =>
    drop.addEventListener(eventName, event => {
      event.preventDefault();
      drop.classList.add("dragover");
    })
  );

  ["dragleave", "drop"].forEach(eventName =>
    drop.addEventListener(eventName, event => {
      event.preventDefault();
      drop.classList.remove("dragover");
    })
  );

  drop.addEventListener("drop", event => addFiles(event.dataTransfer.files));

  $("selectedFiles").addEventListener("click", event => {
    const button = event.target.closest("[data-remove-file]");

    if (!button) return;

    selectedFiles.splice(Number(button.dataset.removeFile), 1);
    renderSelectedFiles();
  });

  $("uploadArea").addEventListener("change", () => {
    replaceKey = null;
    refreshUploadState({ reveal: true });
  });

  $("uploadPeriod").addEventListener("change", () => {
    replaceKey = null;
    refreshUploadState({ reveal: true });
  });

  $("uploadForm").addEventListener("submit", submitReport);
}

function validateFiles() {
  const maxBytes = APP_CONFIG.app.maxFileSizeMB * 1024 * 1024;

  for (const file of selectedFiles) {
    const extension = "." + file.name.split(".").pop().toLowerCase();

    if (!APP_CONFIG.app.allowedExtensions.includes(extension)) {
      toast(`Formato no permitido: ${file.name}`, "error");
      return false;
    }

    if (file.size > maxBytes) {
      toast(`${file.name} supera el límite de ${APP_CONFIG.app.maxFileSizeMB} MB.`, "error");
      return false;
    }
  }

  return true;
}

const setProgress = percentage =>
  ($("uploadProgressBar").style.width = `${Math.round(percentage)}%`);

const setProgressText = text =>
  ($("uploadProgressText").textContent = text);

/* Elimina de SharePoint los archivos del reporte anterior que no se reutilizaron. */
async function removeOldFiles(report, newFiles) {
  const keep = new Set(newFiles.map(file => file.id).filter(Boolean));

  const oldFiles = parseReportFiles(report)
    .filter(file => file.id && !keep.has(file.id));

  const failed = [];

  for (const file of oldFiles) {
    try {
      await GraphService.deleteDriveItem(file.id);
    } catch (error) {
      console.warn(`No se pudo eliminar el archivo anterior ${file.name}.`, error);
      failed.push(file.name);
    }
  }

  if (failed.length) {
    toast(
      `No se pudieron eliminar ${failed.length} archivo(s) anterior(es): ${failed.join(", ")}.`,
      "error"
    );
  }
}

function resetForm(period) {
  replaceKey = null;

  $("uploadForm").reset();
  $("uploadPeriod").value = period || selectedPeriodValue();
  $("uploadProgress").classList.add("hidden");

  selectedFiles = [];
  renderSelectedFiles();
}

/* ==========================================================
   REGISTRO Y REEMPLAZO DE REPORTES
   ========================================================== */

async function submitReport(event) {
  event.preventDefault();

  const state = getFormState();
  const title = $("uploadTitle").value.trim();
  const description = $("uploadDescription").value.trim();

  if (!state.area || !state.period || !title) {
    return toast("Completa los campos obligatorios.", "error");
  }

  if (state.locked) {
    return showLockedPopup(state);
  }

  if (!selectedFiles.length) {
    return toast("Adjunta al menos un documento.", "error");
  }

  if (!validateFiles()) return;

  if (state.replacing) {
    const confirmed = await askConfirm({
      variant: "info",
      icon: "fa-rotate",
      kicker: "Confirmar reemplazo",
      title: `Reemplazar el reporte de ${state.area}`,
      subtitle: periodLabel(state.period),
      note: "Los archivos anteriores se enviarán a la papelera de SharePoint.",
      confirmText: "Sí, reemplazar"
    });

    if (!confirmed) return;
  }

  const button = $("submitReportBtn");

  setSubmitting(button, true);
  $("uploadProgress").classList.remove("hidden");
  setProgress(0);

  try {
    const [year, month] = state.period.split("-");
    const relativeFolder = `${year}/${month}/${state.area.replace(/[^\w-]/g, "_")}`;
    const folder = [APP_CONFIG.sharepoint.rootFolder, relativeFolder].join("/");

    setProgressText("Preparando carpetas en SharePoint...");
    await GraphService.createFolderIfMissing(folder);

    const uploadedFiles = [];

    for (let index = 0; index < selectedFiles.length; index++) {
      const file = selectedFiles[index];

      setProgressText(`Cargando archivo ${index + 1} de ${selectedFiles.length}: ${file.name}`);

      const uploaded = await GraphService.uploadFile(
        file,
        relativeFolder,
        percentage =>
          setProgress(((index + percentage / 100) / selectedFiles.length) * 100)
      );

      uploadedFiles.push({
        name: uploaded.name || file.name,
        id: uploaded.id || "",
        webUrl: uploaded.webUrl || "",
        size: file.size
      });
    }

    setProgressText("Guardando información del reporte...");

    const fields = {
      Title: title,
      Area: state.area,
      Periodo: state.period,
      Responsable: currentUser?.displayName || "Usuario",
      CorreoResponsable: currentUser?.mail || currentUser?.userPrincipalName || "",
      FechaPresentacion: new Date().toISOString(),
      Estado: "Presentado",
      Descripcion: description,
      ArchivosJSON: JSON.stringify(uploadedFiles)
    };

    let reportId = state.existing?.id || null;

    if (state.existing) {
      await GraphService.updateReportRecord(state.existing.id, fields);
      await removeOldFiles(state.existing, uploadedFiles);
    } else {
      const created = await GraphService.createReportRecord({
        ...fields,
        Codigo: `RPT-${year}${month}-${String(Date.now()).slice(-5)}`
      });

      reportId = created?.id || null;
    }

    setProgress(100);
    setProgressText("Registro completado.");

    resetForm(state.period);
    await loadReports();

    showSuccessPopup({
      reportId,
      area: state.area,
      period: state.period,
      fileCount: uploadedFiles.length,
      replaced: Boolean(state.existing)
    });

  } catch (error) {
    console.error("Error registrando reporte:", error);
    showErrorPopup(error.message || "No se pudo registrar el reporte.");

  } finally {
    setSubmitting(button);
  }
}

/* ==========================================================
   CONSTRUCCIÓN DE ELEMENTOS DEL FORMULARIO Y POPUP
   ========================================================== */

function buildUploadExtras() {
  injectStyles();

  const form = $("uploadForm");

  const banner = document.createElement("div");
  banner.id = "replaceBanner";
  banner.className = "alf-banner hidden";
  form.insertBefore(banner, form.firstElementChild);

  const lock = document.createElement("div");
  lock.id = "formLock";
  lock.className = "alf-form-lock hidden";
  form.appendChild(lock);

  const summary = document.createElement("article");
  summary.id = "periodSummary";
  summary.className = "panel period-summary";
  $("view-upload").appendChild(summary);

  const overlay = document.createElement("div");
  overlay.id = "alfOverlay";
  overlay.className = "alf-overlay hidden";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.innerHTML = `<div class="alf-popup" id="alfPopup"></div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay) closePopup(true);
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    if (!$("alfOverlay").classList.contains("hidden")) {
      closePopup(true);
    } else {
      closeModals();
    }
  });
}

/* ==========================================================
   INICIALIZACIÓN Y SESIÓN
   ========================================================== */

async function initializeApp() {
  bindNavigation();
  bindTableActions();
  bindUpload();
  populateAreas();
  buildUploadExtras();

  const period = currentPeriod();
  const sp = APP_CONFIG.sharepoint;

  $("globalPeriod").value = period;
  $("uploadPeriod").value = period;

  $("tenantStatus").textContent =
    APP_CONFIG.auth.authority.includes("REEMPLAZAR") ? "No configurado" : "Configurado";
  $("siteStatus").textContent = sp.siteId || sp.sitePath;
  $("driveStatus").textContent = sp.driveId || sp.driveName;
  $("listStatus").textContent = sp.reportsListId || sp.reportsListName;

  $("loginBtn").addEventListener("click", async () => {
    $("loginError").textContent = "";

    try {
      await AuthService.login();
    } catch (error) {
      $("loginError").textContent = error.message;
    }
  });

  try {
    const auth = await AuthService.initialize();

    if (!auth.configured) {
      $("loginError").textContent =
        "La configuración de Microsoft Entra ID está incompleta.";
      return;
    }

    if (auth.account) {
      currentUser = auth.account;
      await hydrateUserAndData();
    }

  } catch (error) {
    console.error("Error inicializando la aplicación:", error);
    $("loginError").textContent = error.message || "No se pudo iniciar la aplicación.";
  }
}

async function hydrateUserAndData() {
  try {
    const user = await GraphService.getCurrentUser();
    currentUser = user;

    const email = (user.mail || user.userPrincipalName || "").toLowerCase();

    if (!email.endsWith(`@${APP_CONFIG.app.allowedDomain.toLowerCase()}`)) {
      $("loginError").textContent =
        "Tu cuenta no pertenece al dominio institucional autorizado.";
      await AuthService.logout();
      return;
    }

    $("loginScreen").classList.add("hidden");
    $("appShell").classList.remove("hidden");

    $("userName").textContent = user.displayName || "Usuario";
    $("userEmail").textContent = email;
    $("userAvatar").textContent = (user.displayName || "U")
      .split(" ")
      .filter(Boolean)
      .map(part => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    await loadReports();

  } catch (error) {
    console.error("Error cargando usuario:", error);
    $("loginError").textContent =
      error.message || "No se pudo validar tu cuenta institucional.";
  }
}

async function loadReports() {
  try {
    reports = await GraphService.listReports();
  } catch (error) {
    console.error("Error cargando reportes:", error);
    reports = [];
    toast(error.message || "No se pudieron cargar los reportes.", "error");
  }

  renderDashboard();
  renderTables();
  refreshUploadState();
}

document.addEventListener("DOMContentLoaded", initializeApp);