/* ==========================================================
   ALFERZA | GESTIÓN DE REPORTES
   Aplicación principal
   ========================================================== */

const $ = id => document.getElementById(id);

let reports = [];
let selectedFiles = [];
let currentUser = null;

const viewNames = {
  dashboard: "Panel principal",
  reports: "Reportes",
  upload: "Presentar reporte",
  review: "Revisión y aprobación",
  history: "Histórico",
  notifications: "Notificaciones",
  admin: "Administración"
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

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function normalizePeriod(value) {
  if (!value) return "";

  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}`;
}

function periodLabel(value) {
  if (!value) return "—";

  const normalized = normalizePeriod(value);

  if (!normalized) return "—";

  const [year, month] = normalized.split("-");

  return new Date(
    Number(year),
    Number(month) - 1,
    1
  ).toLocaleDateString("es-PE", {
    month: "long",
    year: "numeric"
  });
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function statusClass(status = "") {
  return `status-${String(status)
    .toLowerCase()
    .replaceAll(" ", "-")}`;
}

function fileIcon(name = "") {
  const ext = name.split(".").pop().toLowerCase();

  return ({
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
  })[ext] || "fa-file";
}

function currentPeriod() {
  const now = new Date();

  return `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;
}

/* ==========================================================
   NAVEGACIÓN
   ========================================================== */

function showView(name) {
  document.querySelectorAll(".view").forEach(view => {
    view.classList.remove("active");
  });

  const target = $(`view-${name}`);

  if (target) {
    target.classList.add("active");
  }

  document.querySelectorAll(
    ".nav-item[data-view]"
  ).forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === name
    );
  });

  if ($("breadcrumbCurrent")) {
    $("breadcrumbCurrent").textContent =
      viewNames[name] || name;
  }

  $("sidebar")?.classList.remove("open");

  if (
    name === "reports" ||
    name === "history" ||
    name === "review"
  ) {
    renderTables();
  }

  if (name === "dashboard") {
    renderDashboard();
  }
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

  $("menuToggle")?.addEventListener("click", () => {
    $("sidebar")?.classList.add("open");
  });

  $("sidebarClose")?.addEventListener("click", () => {
    $("sidebar")?.classList.remove("open");
  });

  $("globalPeriod")?.addEventListener(
    "change",
    renderDashboard
  );

  $("logoutBtn")?.addEventListener(
    "click",
    async () => {
      try {
        await AuthService.logout();
      } catch (error) {
        toast(error.message, "error");
      }
    }
  );
}

/* ==========================================================
   PANEL PRINCIPAL
   ========================================================== */

function getPeriodReports() {
  const period = $("globalPeriod")?.value || "";

  return reports.filter(report =>
    normalizePeriod(
      report.Periodo || report.Period
    ) === period
  );
}

function renderDashboard() {
  const period = $("globalPeriod")?.value || currentPeriod();

  const periodReports = getPeriodReports();

  const expected = APP_CONFIG.departments.length;

  const received = periodReports.filter(
    report => report.Estado !== "Pendiente"
  ).length;

  const pending = Math.max(
    expected - received,
    periodReports.filter(
      report => report.Estado === "Pendiente"
    ).length
  );

  const reviewing = periodReports.filter(
    report =>
      report.Estado === "En revisión" ||
      report.Estado === "Observado"
  ).length;

  const percentage = expected
    ? Math.round((received / expected) * 100)
    : 0;

  $("kpiExpected").textContent = expected;
  $("kpiReceived").textContent = received;
  $("kpiPending").textContent = pending;
  $("kpiReview").textContent = reviewing;

  $("kpiReceivedHint").textContent =
    `${periodReports.length} registros del periodo`;

  $("compliancePercent").textContent =
    `${percentage}%`;

  $("complianceCount").textContent =
    `${received} de ${expected} áreas con entrega`;

  $("complianceBar").style.width =
    `${percentage}%`;

  $("dashboardPeriodLabel").textContent =
    periodLabel(period);

  $("departmentProgress").innerHTML =
    APP_CONFIG.departments.map(area => {
      const item = periodReports.find(
        report =>
          report.Area === area &&
          report.Estado !== "Pendiente"
      );

      const done = item ? 1 : 0;

      return `
        <div>
          <div class="dept-row-head">
            <span>${escapeHtml(area)}</span>
            <span>${done ? "Presentado" : "Pendiente"}</span>
          </div>
          <div class="dept-track">
            <div class="dept-fill"
                 style="width:${done * 100}%"></div>
          </div>
        </div>
      `;
    }).join("");

  const recent = [...reports]
    .filter(report => report.FechaPresentacion)
    .sort((a, b) =>
      new Date(b.FechaPresentacion) -
      new Date(a.FechaPresentacion)
    )
    .slice(0, 4);

  $("recentActivity").innerHTML = recent.length
    ? recent.map(report => `
        <div class="activity-item">
          <div class="activity-icon">
            <i class="fa-regular fa-file-lines"></i>
          </div>
          <div class="activity-copy">
            <strong>
              ${escapeHtml(
                report.Titulo ||
                report.Title ||
                "Reporte"
              )}
            </strong>
            <span>
              ${escapeHtml(report.Area || "Área")}
              ·
              ${escapeHtml(report.Estado || "Presentado")}
            </span>
          </div>
          <div class="activity-time">
            ${formatDate(report.FechaPresentacion)}
          </div>
        </div>
      `).join("")
    : `
      <div class="empty-state compact">
        No hay movimientos recientes.
      </div>
    `;

  $("dashboardReports").innerHTML =
    periodReports.slice(0, 5)
      .map(report => reportRow(report, true))
      .join("") ||
    `
      <tr>
        <td colspan="6" class="table-empty">
          No hay reportes para este periodo.
        </td>
      </tr>
    `;
}

/* ==========================================================
   TABLAS
   ========================================================== */

function reportRow(report, compact = false) {
  const title =
    report.Titulo ||
    report.Title ||
    "Reporte sin título";

  const code =
    report.Codigo ||
    report.CodigoReporte ||
    report.id ||
    "—";

  return `
    <tr>
      <td>
        <div class="report-cell">
          <div class="file-type-icon">
            <i class="fa-regular fa-file-lines"></i>
          </div>
          <div>
            <strong>${escapeHtml(title)}</strong>
            <small>${escapeHtml(code)}</small>
          </div>
        </div>
      </td>

      <td>${escapeHtml(report.Area || "—")}</td>

      ${compact ? "" : `
        <td>${escapeHtml(report.Responsable || "—")}</td>
      `}

      <td>
        ${escapeHtml(
          periodLabel(
            normalizePeriod(
              report.Periodo || report.Period
            )
          )
        )}
      </td>

      <td>
        ${formatDate(
          report.FechaPresentacion ||
          report.createdDateTime
        )}
      </td>

      <td>
        <span class="status-pill ${
          statusClass(report.Estado || "Presentado")
        }">
          ${escapeHtml(report.Estado || "Presentado")}
        </span>
      </td>

      <td>
        <button
          class="row-action"
          data-detail="${escapeHtml(report.id)}"
          title="Ver detalle">
          <i class="fa-regular fa-eye"></i>
        </button>
      </td>
    </tr>
  `;
}

function renderTables() {
  const query =
    ($("reportSearch")?.value || "").toLowerCase();

  const area = $("areaFilter")?.value || "";
  const status = $("statusFilter")?.value || "";
  const year = $("yearFilter")?.value || "";

  const filtered = reports.filter(report => {
    const text = [
      report.Titulo,
      report.Title,
      report.Codigo,
      report.Responsable,
      report.Area
    ].join(" ").toLowerCase();

    const period = normalizePeriod(
      report.Periodo || report.Period
    );

    return (
      (!query || text.includes(query)) &&
      (!area || report.Area === area) &&
      (!status || report.Estado === status) &&
      (!year || period.startsWith(year))
    );
  });

  $("reportsTable").innerHTML =
    filtered.map(report => reportRow(report)).join("") ||
    `
      <tr>
        <td colspan="7" class="table-empty">
          No se encontraron reportes.
        </td>
      </tr>
    `;

  $("reportCount").textContent =
    `${filtered.length} reportes`;

  /* HISTÓRICO: muestra todos los reportes, ordenados por fecha */

  const historyQuery =
    ($("historySearch")?.value || "").toLowerCase();

  const historyArea = $("historyArea")?.value || "";
  const historyYear = $("historyYear")?.value || "";

  const historyFiltered = [...reports]
    .sort((a, b) =>
      new Date(b.FechaPresentacion || 0) -
      new Date(a.FechaPresentacion || 0)
    )
    .filter(report => {
      const text = [
        report.Titulo,
        report.Title,
        report.Area,
        report.Codigo,
        report.Responsable
      ].join(" ").toLowerCase();

      const period = normalizePeriod(
        report.Periodo || report.Period
      );

      return (
        (!historyQuery || text.includes(historyQuery)) &&
        (!historyArea || report.Area === historyArea) &&
        (!historyYear || period.startsWith(historyYear))
      );
    });

  $("historyTable").innerHTML =
    historyFiltered.map(
      report => reportRow(report)
    ).join("") ||
    `
      <tr>
        <td colspan="7" class="table-empty">
          No hay reportes que coincidan con los filtros.
        </td>
      </tr>
    `;

  const review = reports.filter(report =>
    report.Estado === "En revisión" ||
    report.Estado === "Observado" ||
    report.Estado === "Presentado"
  );

  $("reviewTable").innerHTML =
    review.map(report => reportRow(report)).join("") ||
    `
      <tr>
        <td colspan="7" class="table-empty">
          No hay reportes por revisar.
        </td>
      </tr>
    `;

  $("reviewBadge").textContent = review.length;
}

/* ==========================================================
   ÁREAS
   ========================================================== */

function populateAreas() {
  [
    "areaFilter",
    "historyArea",
    "uploadArea"
  ].forEach(id => {
    const element = $(id);

    if (!element) return;

    const firstOption = element.options[0]?.outerHTML || "";

    element.innerHTML =
      firstOption +
      APP_CONFIG.departments.map(department => `
        <option value="${escapeHtml(department)}">
          ${escapeHtml(department)}
        </option>
      `).join("");
  });

  $("adminAreas").innerHTML =
    APP_CONFIG.departments.map(department => `
      <div class="admin-area-item">
        <span class="area-dot"></span>
        ${escapeHtml(department)}
      </div>
    `).join("");
}

/* ==========================================================
   DETALLE DEL REPORTE Y DOCUMENTOS
   ========================================================== */

function parseReportFiles(report) {
  if (Array.isArray(report.Archivos)) {
    return report.Archivos;
  }

  if (!report.ArchivosJSON) {
    return [];
  }

  try {
    const files = JSON.parse(report.ArchivosJSON);

    return Array.isArray(files) ? files : [];
  } catch (error) {
    console.warn(
      "No se pudieron interpretar los archivos del reporte.",
      error
    );

    return [];
  }
}

function openDetail(id) {
  const report = reports.find(
    item => String(item.id) === String(id)
  );

  if (!report) return;

  $("detailTitle").textContent =
    report.Titulo ||
    report.Title ||
    "Reporte";

  $("detailSubtitle").textContent =
    `${report.Codigo || report.id || ""} · ${report.Area || ""}`;

  const fields = [
    ["Área", report.Area],
    ["Responsable", report.Responsable],
    [
      "Periodo",
      periodLabel(
        normalizePeriod(
          report.Periodo || report.Period
        )
      )
    ],
    [
      "Presentación",
      formatDate(
        report.FechaPresentacion ||
        report.createdDateTime
      )
    ],
    ["Estado", report.Estado]
  ];

  const files = parseReportFiles(report);

  const fileHtml = files.length
    ? files.map((file, index) => `
        <div class="selected-file">
          <i class="fa-solid ${fileIcon(file.name)}"></i>

          <span>${escapeHtml(file.name)}</span>

          <small>
            ${file.size
              ? `${(Number(file.size) / 1024 / 1024).toFixed(2)} MB`
              : ""}
          </small>

          <div class="file-actions">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-preview-report="${escapeHtml(report.id)}"
              data-preview-index="${index}">
              <i class="fa-regular fa-eye"></i>
              Ver
            </button>

            ${
              file.webUrl
                ? `
                  <a
                    class="btn btn-outline btn-sm"
                    href="${escapeHtml(file.webUrl)}"
                    target="_blank"
                    rel="noopener noreferrer">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    Abrir
                  </a>
                `
                : ""
            }
          </div>
        </div>
      `).join("")
    : `
      <div class="empty-state compact">
        Este reporte no tiene documentos adjuntos registrados.
      </div>
    `;

  $("detailBody").innerHTML = `
    <div class="detail-grid">
      ${fields.map(([label, value]) => `
        <div class="detail-field">
          <small>${escapeHtml(label)}</small>
          <strong>${escapeHtml(value || "—")}</strong>
        </div>
      `).join("")}
    </div>

    <div class="detail-description">
      ${escapeHtml(
        report.Descripcion ||
        report.DescripcionReporte ||
        "Sin descripción adicional."
      )}
    </div>

    <div class="detail-files">
      <h3>Documentos adjuntos</h3>
      ${fileHtml}
    </div>
  `;

  $("detailActions").innerHTML = `
    <button class="btn btn-outline" data-close-modal>
      Cerrar
    </button>

    ${
      report.Estado !== "Aprobado"
        ? `
          <button
            class="btn btn-primary"
            data-approve="${escapeHtml(report.id)}">
            <i class="fa-solid fa-check"></i>
            Aprobar
          </button>
        `
        : ""
    }
  `;

  $("detailModal").classList.remove("hidden");
}

/* ==========================================================
   VISTA PREVIA DEL DOCUMENTO
   ========================================================== */

let previewRequestId = 0;

function showPreviewFallback(file, message) {
  $("previewBody").innerHTML = `
    <div class="preview-fallback">
      <div class="preview-fallback-icon">
        <i class="fa-solid ${fileIcon(file.name)}"></i>
      </div>
      <h3>Vista previa no disponible</h3>
      <p>${escapeHtml(message)}</p>
      <small>Puedes abrir el documento original con el botón de la parte inferior.</small>
    </div>
  `;
}

async function openFilePreview(report, index) {
  const files = parseReportFiles(report);
  const file = files[index];

  if (!file) return;

  closeModals();

  const requestId = ++previewRequestId;

  $("previewTitle").textContent = file.name || "Documento";

  $("previewMeta").textContent =
    `${report.Codigo || report.id || ""} · ${report.Area || ""}`;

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
    </div>
  `;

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
      </iframe>
    `;

  } catch (error) {
    console.error("Error generando vista previa:", error);

    if (requestId !== previewRequestId) return;

    showPreviewFallback(
      file,
      error.message || "No se pudo generar la vista previa."
    );
  }
}

function closePreview() {
  previewRequestId++;

  $("previewBody").innerHTML = `
    <div class="empty-state">
      Selecciona un documento.
    </div>
  `;
}

function closeModals() {
  document.querySelectorAll(".modal").forEach(modal => {
    modal.classList.add("hidden");
  });

  closePreview();
}

/* ==========================================================
   ACCIONES DE TABLAS
   ========================================================== */

function bindTableActions() {
  document.addEventListener("click", async event => {
    const previewButton = event.target.closest(
      "[data-preview-index]"
    );

    if (previewButton) {
      const report = reports.find(
        item =>
          String(item.id) ===
          String(previewButton.dataset.previewReport)
      );

      if (report) {
        openFilePreview(
          report,
          Number(previewButton.dataset.previewIndex)
        );
      }

      return;
    }

    const detail = event.target.closest("[data-detail]");

    if (detail) {
      openDetail(detail.dataset.detail);
    }

    const approve = event.target.closest("[data-approve]");

    if (approve) {
      const id = approve.dataset.approve;

      const report = reports.find(
        item => String(item.id) === String(id)
      );

      if (!report) return;

      if (!confirm(
        "¿Confirmas que deseas aprobar este reporte?"
      )) {
        return;
      }

      try {
        approve.disabled = true;

        await GraphService.updateReportStatus(
          id,
          "Aprobado"
        );

        report.Estado = "Aprobado";

        toast(
          "Reporte aprobado correctamente.",
          "success"
        );

        closeModals();

        renderTables();
        renderDashboard();

      } catch (error) {
        toast(error.message, "error");

      } finally {
        approve.disabled = false;
      }
    }
  });

  [
    "reportSearch",
    "areaFilter",
    "statusFilter",
    "yearFilter",
    "historySearch",
    "historyArea",
    "historyYear"
  ].forEach(id => {
    $(id)?.addEventListener("input", renderTables);
    $(id)?.addEventListener("change", renderTables);
  });
}

/* ==========================================================
   CARGA DE ARCHIVOS
   ========================================================== */

function bindUpload() {
  const input = $("fileInput");
  const drop = $("dropzone");

  input.addEventListener("change", () => {
    selectedFiles = [
      ...selectedFiles,
      ...Array.from(input.files)
    ];

    input.value = "";

    renderSelectedFiles();
  });

  ["dragenter", "dragover"].forEach(eventName => {
    drop.addEventListener(eventName, event => {
      event.preventDefault();
      drop.classList.add("dragover");
    });
  });

  ["dragleave", "drop"].forEach(eventName => {
    drop.addEventListener(eventName, event => {
      event.preventDefault();
      drop.classList.remove("dragover");
    });
  });

  drop.addEventListener("drop", event => {
    selectedFiles = [
      ...selectedFiles,
      ...Array.from(event.dataTransfer.files)
    ];

    renderSelectedFiles();
  });

  $("selectedFiles").addEventListener("click", event => {
    const button = event.target.closest(
      "[data-remove-file]"
    );

    if (!button) return;

    selectedFiles.splice(
      Number(button.dataset.removeFile),
      1
    );

    renderSelectedFiles();
  });

  $("uploadForm").addEventListener(
    "submit",
    submitReport
  );
}

function renderSelectedFiles() {
  const max = APP_CONFIG.app.maxFilesPerSubmission;

  if (selectedFiles.length > max) {
    selectedFiles = selectedFiles.slice(0, max);

    toast(
      `Se permite un máximo de ${max} archivos.`,
      "error"
    );
  }

  $("selectedFiles").innerHTML =
    selectedFiles.map((file, index) => `
      <div class="selected-file">
        <i class="fa-solid ${fileIcon(file.name)}"></i>

        <span>${escapeHtml(file.name)}</span>

        <small>
          ${(file.size / 1024 / 1024).toFixed(2)} MB
        </small>

        <button
          type="button"
          data-remove-file="${index}"
          aria-label="Eliminar archivo">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `).join("");
}

/* ==========================================================
   REGISTRO DE REPORTES
   ========================================================== */

async function submitReport(event) {
  event.preventDefault();

  const area = $("uploadArea").value;
  const period = $("uploadPeriod").value;
  const title = $("uploadTitle").value.trim();
  const description = $("uploadDescription").value.trim();

  if (!area || !period || !title) {
    toast(
      "Completa los campos obligatorios.",
      "error"
    );

    return;
  }

  if (!selectedFiles.length) {
    toast(
      "Adjunta al menos un documento.",
      "error"
    );

    return;
  }

  const maxBytes =
    APP_CONFIG.app.maxFileSizeMB * 1024 * 1024;

  for (const file of selectedFiles) {
    const extension =
      "." + file.name.split(".").pop().toLowerCase();

    if (
      !APP_CONFIG.app.allowedExtensions.includes(extension)
    ) {
      toast(
        `Formato no permitido: ${file.name}`,
        "error"
      );

      return;
    }

    if (file.size > maxBytes) {
      toast(
        `${file.name} supera el límite de ${APP_CONFIG.app.maxFileSizeMB} MB.`,
        "error"
      );

      return;
    }
  }

  const button = $("submitReportBtn");

  button.disabled = true;

  button.innerHTML = `
    <i class="fa-solid fa-spinner fa-spin"></i>
    Registrando...
  `;

  $("uploadProgress").classList.remove("hidden");
  $("uploadProgressBar").style.width = "0%";

  try {
    const year = period.slice(0, 4);
    const month = period.slice(5, 7);

    const safeArea = area.replace(/[^\w-]/g, "_");

    const relativeFolder =
      `${year}/${month}/${safeArea}`;

    const completeFolder = [
      APP_CONFIG.sharepoint.rootFolder,
      relativeFolder
    ].join("/");

    $("uploadProgressText").textContent =
      "Preparando carpetas en SharePoint...";

    await GraphService.createFolderIfMissing(
      completeFolder
    );

    const uploadedFiles = [];

    for (
      let index = 0;
      index < selectedFiles.length;
      index++
    ) {
      const file = selectedFiles[index];

      $("uploadProgressText").textContent =
        `Cargando archivo ${index + 1} de ${selectedFiles.length}: ${file.name}`;

      const uploaded = await GraphService.uploadFile(
        file,
        relativeFolder,
        percentage => {
          const totalProgress =
            ((index + percentage / 100) /
            selectedFiles.length) * 100;

          $("uploadProgressBar").style.width =
            `${Math.round(totalProgress)}%`;
        }
      );

      uploadedFiles.push({
        name: uploaded.name || file.name,
        id: uploaded.id || "",
        webUrl: uploaded.webUrl || "",
        size: file.size
      });
    }

    $("uploadProgressText").textContent =
      "Guardando información del reporte...";

    const timestamp = Date.now();

    const record = {
      Title: title,

      Codigo:
        `RPT-${year}${month}-${String(timestamp).slice(-5)}`,

      Area: area,

      Periodo: period,

      Responsable:
        currentUser?.displayName ||
        currentUser?.name ||
        "Usuario",

      CorreoResponsable:
        currentUser?.mail ||
        currentUser?.userPrincipalName ||
        currentUser?.username ||
        "",

      FechaPresentacion: new Date().toISOString(),

      Estado: "Presentado",

      Descripcion: description,

      ArchivosJSON: JSON.stringify(uploadedFiles)
    };

    await GraphService.createReportRecord(record);

    $("uploadProgressBar").style.width = "100%";

    $("uploadProgressText").textContent =
      "Registro completado.";

    toast(
      "Reporte y documentos registrados correctamente en SharePoint.",
      "success"
    );

    $("uploadForm").reset();

    $("uploadPeriod").value =
      $("globalPeriod").value;

    selectedFiles = [];

    renderSelectedFiles();

    await loadReports();

    showView("reports");

  } catch (error) {
    console.error("Error registrando reporte:", error);

    toast(
      error.message || "No se pudo registrar el reporte.",
      "error"
    );

  } finally {
    button.disabled = false;

    button.innerHTML = `
      <i class="fa-solid fa-paper-plane"></i>
      Registrar reporte
    `;
  }
}

/* ==========================================================
   INICIALIZACIÓN
   ========================================================== */

async function initializeApp() {
  bindNavigation();
  bindTableActions();
  bindUpload();
  populateAreas();

  const period = currentPeriod();

  $("globalPeriod").value = period;
  $("uploadPeriod").value = period;

  $("tenantStatus").textContent =
    APP_CONFIG.auth.authority.includes("REEMPLAZAR")
      ? "No configurado"
      : "Configurado";

  $("siteStatus").textContent =
    APP_CONFIG.sharepoint.siteId ||
    APP_CONFIG.sharepoint.sitePath;

  $("driveStatus").textContent =
    APP_CONFIG.sharepoint.driveId ||
    APP_CONFIG.sharepoint.driveName;

  $("listStatus").textContent =
    APP_CONFIG.sharepoint.reportsListId ||
    APP_CONFIG.sharepoint.reportsListName;

  $("loginBtn").addEventListener(
    "click",
    async () => {
      $("loginError").textContent = "";

      try {
        await AuthService.login();
      } catch (error) {
        $("loginError").textContent = error.message;
      }
    }
  );

  try {
    const auth = await AuthService.initialize();

    if (!auth.configured) {
      $("loginError").textContent =
        "La configuración de Microsoft Entra ID está incompleta.";

      return;
    }

    if (!auth.account) {
      return;
    }

    currentUser = auth.account;

    await hydrateUserAndData();

  } catch (error) {
    console.error("Error inicializando la aplicación:", error);

    $("loginError").textContent =
      error.message || "No se pudo iniciar la aplicación.";
  }
}

async function hydrateUserAndData() {
  try {
    const user = await GraphService.getCurrentUser();

    currentUser = user;

    const email = (
      user.mail ||
      user.userPrincipalName ||
      ""
    ).toLowerCase();

    const allowedDomain =
      APP_CONFIG.app.allowedDomain.toLowerCase();

    if (!email.endsWith(`@${allowedDomain}`)) {
      $("loginError").textContent =
        "Tu cuenta no pertenece al dominio institucional autorizado.";

      await AuthService.logout();

      return;
    }

    $("loginScreen").classList.add("hidden");
    $("appShell").classList.remove("hidden");

    $("userName").textContent =
      user.displayName || "Usuario";

    $("userEmail").textContent = email;

    $("userAvatar").textContent =
      (user.displayName || "U")
        .split(" ")
        .map(part => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    await loadReports();

  } catch (error) {
    console.error("Error cargando usuario:", error);

    $("loginError").textContent =
      error.message ||
      "No se pudo validar tu cuenta institucional.";
  }
}

async function loadReports() {
  try {
    reports = await GraphService.listReports();

  } catch (error) {
    console.error("Error cargando reportes:", error);

    reports = [];

    toast(
      error.message || "No se pudieron cargar los reportes.",
      "error"
    );
  }

  renderDashboard();
  renderTables();
}

document.addEventListener(
  "DOMContentLoaded",
  initializeApp
);