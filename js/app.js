/* ==========================================================
   ALFERZA | GESTIÓN DE REPORTES
   Aplicación principal
   ========================================================== */

const $ = id => document.getElementById(id);

let reports = [];
let selectedFiles = [];
let currentUser = null;
let previewRequestId = 0;
let replaceKey = null; // "Área|YYYY-MM" cuando el usuario eligió reemplazar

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
   ESTADO DEL FORMULARIO (un reporte por área y mes)
   ========================================================== */

function getFormState() {
  const area = $("uploadArea").value;
  const period = normalizePeriod($("uploadPeriod").value);
  const existing = findPeriodReport(area, period);

  if (!existing) {
    return { area, period, existing: null, approved: false, replacing: false, locked: false };
  }

  const approved = existing.Estado === "Aprobado";
  const replacing = !approved && replaceKey === `${area}|${period}`;

  return {
    area,
    period,
    existing,
    approved,
    replacing,
    locked: !replacing
  };
}

/* Tarjeta de aviso. Se usa en el candado del formulario y en la tabla. */
function lockCard(state, actions = "", variant = "") {
  const { area, period, existing, approved } = state;

  return `
    <div class="lock-card ${variant} ${approved ? "is-approved" : ""}">

      <div class="lock-icon">
        <i class="fa-solid ${approved ? "fa-circle-check" : "fa-lock"}"></i>
      </div>

      <div class="lock-body">
        <span class="lock-kicker">
          ${approved ? "Reporte aprobado" : "Reporte ya presentado"}
        </span>

        <h3>
          ${approved
            ? `El reporte de ${escapeHtml(area)} ya fue aprobado`
            : `Ya existe un reporte de ${escapeHtml(area)} para este periodo`}
        </h3>

        <p class="lock-period">${escapeHtml(periodLabel(period))}</p>

        <div class="lock-meta">
          <span>
            <i class="fa-regular fa-user"></i>
            Presentado por ${escapeHtml(existing.Responsable || "—")}
          </span>
          <span>
            <i class="fa-regular fa-calendar"></i>
            ${escapeHtml(formatDate(existing.FechaPresentacion))}
          </span>
          <span>
            <i class="fa-regular fa-file"></i>
            ${parseReportFiles(existing).length} archivo(s)
          </span>
        </div>

        <p class="lock-text">
          ${approved
            ? "No puede reemplazarse porque ya fue aprobado."
            : "Si lo envías, reemplazará el anterior y sus archivos."}
        </p>
      </div>

      ${actions ? `<div class="lock-actions">${actions}</div>` : ""}
    </div>`;
}

const replaceButton = report => report.Estado === "Aprobado" ? "" : `
  <button type="button" class="btn btn-outline btn-sm" data-replace-id="${escapeHtml(report.id)}">
    <i class="fa-solid fa-rotate"></i> Reemplazar
  </button>`;

const actionButtons = report => `
  <button type="button" class="row-action" data-detail="${escapeHtml(report.id)}" title="Ver detalle">
    <i class="fa-regular fa-eye"></i>
  </button>
  ${replaceButton(report)}`;

/* Candado sobre todo el formulario, con acceso a la tabla. */
function renderFormLock(state) {
  const lock = $("formLock");

  if (!state.locked) {
    lock.classList.add("hidden");
    lock.innerHTML = "";
    return;
  }

  lock.innerHTML = lockCard(state, `
    <button type="button" class="btn btn-primary" data-go-summary="${escapeHtml(state.existing.id)}">
      <i class="fa-solid fa-arrow-down"></i> Ir a la tabla
    </button>
    <button type="button" class="btn btn-outline" data-clear-form>
      Elegir otra área
    </button>`);

  lock.classList.remove("hidden");
}

/* Banner que aparece cuando se está reemplazando un reporte. */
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
      <span>${escapeHtml(periodLabel(state.period))}. Al enviar, los archivos anteriores se eliminarán.</span>
    </div>
    <button type="button" class="btn btn-outline btn-sm" data-clear-form>Cancelar</button>`;

  banner.classList.remove("hidden");
}

/* Activa o desactiva el botón de envío según el estado. */
function setSubmitting(button, loading) {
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

/* Recalcula formulario y tabla. Con reveal = true baja a la tabla si está bloqueado. */
function refreshUploadState({ reveal = false } = {}) {
  const state = getFormState();

  renderPeriodSummary();
  renderFormLock(state);
  renderReplaceBanner(state);
  setSubmitting($("submitReportBtn"), false);

  if (reveal && state.locked) {
    revealReport(state.existing.id);
  }
}

/* ==========================================================
   TABLA DEL PERIODO (todas las áreas o historial de un área)
   ========================================================== */

function renderPeriodSummary() {
  const container = $("periodSummary");
  if (!container) return;

  const state = getFormState();
  const period = state.period || currentPeriod();

  container.innerHTML = state.area
    ? areaHistoryHtml(state.area, period, state)
    : allAreasHtml(period);
}

function summaryCallout(state) {
  return `
    <div id="summaryCallout" class="summary-callout">
      ${lockCard(state, actionButtons(state.existing), "inline")}
    </div>`;
}

function areaHistoryHtml(area, period, state) {
  const history = reports
    .filter(r => r.Area === area)
    .sort((a, b) => reportPeriod(b).localeCompare(reportPeriod(a)));

  const pendingRow = state.existing ? "" : `
    <tr class="is-pending">
      <td><strong>${escapeHtml(periodLabel(period))}</strong></td>
      <td colspan="5" class="muted">Aún no hay reporte para este mes</td>
      <td class="actions">
        <button type="button" class="btn btn-primary btn-sm" data-focus-form>
          <i class="fa-solid fa-plus"></i> Presentar
        </button>
      </td>
    </tr>`;

  const rows = history.map(report => `
    <tr data-row-id="${escapeHtml(report.id)}"
        class="${reportPeriod(report) === period ? "is-current" : ""}">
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
      <td class="actions">${actionButtons(report)}</td>
    </tr>`).join("");

  return `
    <div class="panel-heading">
      <div>
        <h2>Envíos de ${escapeHtml(area)}</h2>
        <p>Un reporte por mes · historial del área</p>
      </div>
      <button type="button" class="text-btn" data-clear-area>Ver todas las áreas</button>
    </div>

    ${state.locked ? summaryCallout(state) : ""}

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
        <tr class="is-pending">
          <td><strong>${escapeHtml(area)}</strong></td>
          <td><span class="status-pill status-pendiente">Pendiente</span></td>
          <td colspan="3" class="muted">Sin reporte presentado</td>
          <td class="actions">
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
        <td class="actions">${actionButtons(report)}</td>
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
  const target = $("summaryCallout") || row || $("periodSummary");

  target?.scrollIntoView({ behavior: "smooth", block: "center" });

  if (row) {
    row.classList.add("row-flash");
    setTimeout(() => row.classList.remove("row-flash"), 2600);
  }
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
    toast("Este reporte ya fue aprobado y no puede reemplazarse.", "error");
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

  if (!confirm("¿Confirmas que deseas aprobar este reporte?")) return;

  button.disabled = true;

  try {
    await GraphService.updateReportStatus(report.id, "Aprobado");

    report.Estado = "Aprobado";

    toast("Reporte aprobado correctamente.", "success");

    closeModals();
    renderDashboard();
    renderTables();
    refreshUploadState();

  } catch (error) {
    toast(error.message, "error");

  } finally {
    button.disabled = false;
  }
}

/* ==========================================================
   DELEGACIÓN DE EVENTOS
   ========================================================== */

function bindTableActions() {
  document.addEventListener("click", async event => {
    const target = event.target;

    const actions = [
      ["[data-replace-id]", el => startReplace(el.dataset.replaceId)],
      ["[data-pick-area]", el => pickArea(el.dataset.pickArea)],
      ["[data-go-summary]", el => revealReport(el.dataset.goSummary)],
      ["[data-clear-form]", () => clearForm()],
      ["[data-clear-area]", () => clearArea()],
      ["[data-focus-form]", () => scrollToForm()],
      ["[data-preview-index]", el => {
        const report = findReport(el.dataset.previewReport);
        if (report) openFilePreview(report, Number(el.dataset.previewIndex));
      }],
      ["[data-detail]", el => openDetail(el.dataset.detail)],
      ["[data-approve]", el => approveReport(el)]
    ];

    for (const [selector, handler] of actions) {
      const el = target.closest(selector);

      if (el) {
        await handler(el);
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

/* Elimina de SharePoint los archivos del reporte anterior. */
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

  if (state.approved) {
    return toast("Este reporte ya fue aprobado y no puede reemplazarse.", "error");
  }

  if (state.locked) {
    return toast("Este periodo ya tiene un reporte. Usa Reemplazar en la tabla.", "error");
  }

  if (!selectedFiles.length) {
    return toast("Adjunta al menos un documento.", "error");
  }

  if (!validateFiles()) return;

  if (state.replacing && !confirm(
    `Vas a reemplazar el reporte de ${state.area} para ${periodLabel(state.period)}.\n\n` +
    "Los archivos anteriores se eliminarán de SharePoint. ¿Continuar?"
  )) {
    return;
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

    if (state.existing) {
      await GraphService.updateReportRecord(state.existing.id, fields);
      await removeOldFiles(state.existing, uploadedFiles);
    } else {
      await GraphService.createReportRecord({
        ...fields,
        Codigo: `RPT-${year}${month}-${String(Date.now()).slice(-5)}`
      });
    }

    setProgress(100);
    setProgressText("Registro completado.");

    toast(
      state.existing
        ? "Reporte reemplazado correctamente."
        : "Reporte registrado correctamente.",
      "success"
    );

    replaceKey = null;

    $("uploadForm").reset();
    $("uploadPeriod").value = selectedPeriodValue();

    selectedFiles = [];
    renderSelectedFiles();

    await loadReports();

  } catch (error) {
    console.error("Error registrando reporte:", error);
    toast(error.message || "No se pudo registrar el reporte.", "error");

  } finally {
    setSubmitting(button, false);
  }
}

/* ==========================================================
   CONSTRUCCIÓN DE ELEMENTOS DEL FORMULARIO
   ========================================================== */

function buildUploadExtras() {
  const form = $("uploadForm");

  const banner = document.createElement("div");
  banner.id = "replaceBanner";
  banner.className = "replace-banner hidden";
  form.insertBefore(banner, form.firstElementChild);

  const lock = document.createElement("div");
  lock.id = "formLock";
  lock.className = "form-lock hidden";
  form.appendChild(lock);

  const summary = document.createElement("article");
  summary.id = "periodSummary";
  summary.className = "panel period-summary";
  $("view-upload").appendChild(summary);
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