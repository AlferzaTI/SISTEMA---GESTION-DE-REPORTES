/* ==========================================================
   ALFERZA | GESTIÓN DE REPORTES
   Aplicación principal
   ========================================================== */

const $ = id => document.getElementById(id);

let reports = [];
let selectedFiles = [];
let currentUser = null;
let previewRequestId = 0;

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

/* Un reporte por área y periodo: busca el ya presentado, si existe. */
function findPeriodReport(area, period) {
  const normalized = normalizePeriod(period);

  if (!area || !normalized) return null;

  return reports.find(report =>
    report.Area === area && reportPeriod(report) === normalized
  ) || null;
}

const currentExisting = () =>
  findPeriodReport($("uploadArea").value, $("uploadPeriod").value);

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
  if (name === "upload") renderPeriodSummary();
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

  /* HISTÓRICO: todos los reportes, del más reciente al más antiguo */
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
   ÁREAS Y FORMULARIO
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

/* Crea el aviso del formulario y la tabla por área, debajo del formulario. */
function buildUploadExtras() {
  const form = $("uploadForm");

  const notice = document.createElement("div");
  notice.id = "existingNotice";
  notice.className = "existing-notice hidden";
  form.insertBefore(notice, form.firstElementChild);

  const summary = document.createElement("article");
  summary.id = "periodSummary";
  summary.className = "panel period-summary";
  $("view-upload").appendChild(summary);
}

/* Muestra el aviso si el área y periodo ya tienen reporte. */
function refreshUploadState(prefill = false) {
  const area = $("uploadArea").value;
  const period = $("uploadPeriod").value;
  const existing = findPeriodReport(area, period);
  const notice = $("existingNotice");
  const button = $("submitReportBtn");

  if (!existing) {
    notice.classList.add("hidden");
    notice.innerHTML = "";
  } else {
    const locked = existing.Estado === "Aprobado";
    const files = parseReportFiles(existing);

    notice.className = `existing-notice${locked ? " locked" : ""}`;
    notice.innerHTML = `
      <i class="fa-solid ${locked ? "fa-lock" : "fa-circle-info"}"></i>
      <div>
        <strong>${
          locked
            ? `El reporte de ${escapeHtml(area)} ya fue aprobado`
            : `Ya existe un reporte de ${escapeHtml(area)} para este periodo`
        }</strong>
        <span>
          Presentado por ${escapeHtml(existing.Responsable || "—")}
          el ${formatDate(existing.FechaPresentacion)} ·
          ${files.length} archivo(s).
          ${locked
            ? "No puede reemplazarse."
            : "Si lo envías, reemplazará el anterior y sus archivos."}
        </span>
      </div>`;

    if (prefill) {
      $("uploadTitle").value = reportTitle(existing);
      $("uploadDescription").value = existing.Descripcion || "";
    }
  }

  setSubmitting(button, false);
}

/* Tabla con un reporte por área del periodo seleccionado. */
function renderPeriodSummary() {
  const container = $("periodSummary");
  if (!container) return;

  const period = $("uploadPeriod").value;

  const presented = APP_CONFIG.departments.filter(area =>
    findPeriodReport(area, period)
  ).length;

  const rows = APP_CONFIG.departments.map(area => {
    const report = findPeriodReport(area, period);

    if (!report) {
      return `
        <tr>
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

    const locked = report.Estado === "Aprobado";

    return `
      <tr>
        <td><strong>${escapeHtml(area)}</strong></td>
        <td>
          <span class="status-pill ${statusClass(report.Estado)}">
            ${escapeHtml(report.Estado || "Presentado")}
          </span>
        </td>
        <td>${escapeHtml(report.Responsable || "—")}</td>
        <td>${formatDate(report.FechaPresentacion)}</td>
        <td>${parseReportFiles(report).length}</td>
        <td class="actions">
          <button type="button" class="row-action" data-detail="${escapeHtml(report.id)}" title="Ver detalle">
            <i class="fa-regular fa-eye"></i>
          </button>
          ${locked ? "" : `
            <button type="button" class="btn btn-outline btn-sm" data-pick-area="${escapeHtml(area)}">
              <i class="fa-solid fa-rotate"></i> Reemplazar
            </button>`}
        </td>
      </tr>`;
  }).join("");

  container.innerHTML = `
    <div class="panel-heading">
      <div>
        <h2>Reportes del periodo</h2>
        <p>${escapeHtml(periodLabel(period))} · un reporte por área</p>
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
   ACCIONES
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
    renderPeriodSummary();
    refreshUploadState(false);

  } catch (error) {
    toast(error.message, "error");

  } finally {
    button.disabled = false;
  }
}

function bindTableActions() {
  document.addEventListener("click", async event => {
    const pickButton = event.target.closest("[data-pick-area]");

    if (pickButton) {
      $("uploadArea").value = pickButton.dataset.pickArea;
      refreshUploadState(true);
      $("uploadForm").scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const previewButton = event.target.closest("[data-preview-index]");

    if (previewButton) {
      const report = findReport(previewButton.dataset.previewReport);

      if (report) {
        openFilePreview(report, Number(previewButton.dataset.previewIndex));
      }
      return;
    }

    const detailButton = event.target.closest("[data-detail]");

    if (detailButton) {
      openDetail(detailButton.dataset.detail);
      return;
    }

    const approveButton = event.target.closest("[data-approve]");

    if (approveButton) {
      await approveReport(approveButton);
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

  $("uploadArea").addEventListener("change", () => refreshUploadState(true));

  $("uploadPeriod").addEventListener("change", () => {
    refreshUploadState(true);
    renderPeriodSummary();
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

/* El botón cambia según el estado: registrar, reemplazar o bloqueado. */
function setSubmitting(button, loading) {
  const existing = currentExisting();
  const locked = existing?.Estado === "Aprobado";

  button.disabled = loading || locked;

  if (loading) {
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Registrando...`;
    return;
  }

  button.innerHTML = existing
    ? `<i class="fa-solid fa-rotate"></i> Reemplazar reporte`
    : `<i class="fa-solid fa-paper-plane"></i> Registrar reporte`;
}

/* Elimina los archivos del reporte anterior que ya no se usan. */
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

  const area = $("uploadArea").value;
  const period = $("uploadPeriod").value;
  const title = $("uploadTitle").value.trim();
  const description = $("uploadDescription").value.trim();
  const existing = findPeriodReport(area, period);

  if (!area || !period || !title) {
    return toast("Completa los campos obligatorios.", "error");
  }

  if (existing?.Estado === "Aprobado") {
    return toast("Este reporte ya fue aprobado y no puede reemplazarse.", "error");
  }

  if (!selectedFiles.length) {
    return toast("Adjunta al menos un documento.", "error");
  }

  if (!validateFiles()) return;

  if (existing && !confirm(
    `Ya existe un reporte de ${area} para ${periodLabel(period)}.\n\n` +
    "¿Deseas reemplazarlo? Los archivos anteriores se moverán a la papelera de SharePoint."
  )) {
    return;
  }

  const button = $("submitReportBtn");

  setSubmitting(button, true);
  $("uploadProgress").classList.remove("hidden");
  setProgress(0);

  try {
    const [year, month] = period.split("-");
    const relativeFolder = `${year}/${month}/${area.replace(/[^\w-]/g, "_")}`;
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
      Area: area,
      Periodo: period,
      Responsable: currentUser?.displayName || "Usuario",
      CorreoResponsable: currentUser?.mail || currentUser?.userPrincipalName || "",
      FechaPresentacion: new Date().toISOString(),
      Estado: "Presentado",
      Descripcion: description,
      ArchivosJSON: JSON.stringify(uploadedFiles)
    };

    if (existing) {
      await GraphService.updateReportRecord(existing.id, fields);
    } else {
      await GraphService.createReportRecord({
        ...fields,
        Codigo: `RPT-${year}${month}-${String(Date.now()).slice(-5)}`
      });
    }

    if (existing) {
      await removeOldFiles(existing, uploadedFiles);
    }

    setProgress(100);
    setProgressText("Registro completado.");

    toast(
      existing
        ? "Reporte reemplazado correctamente."
        : "Reporte registrado correctamente.",
      "success"
    );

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
  renderPeriodSummary();
  refreshUploadState(false);
}

document.addEventListener("DOMContentLoaded", initializeApp);