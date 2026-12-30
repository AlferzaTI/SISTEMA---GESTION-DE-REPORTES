/*
 * CONFIGURACIÓN DE ALFERZA | GESTIÓN DE REPORTES
 * Completa estos valores desde Microsoft Entra ID y SharePoint.
 * No coloques client secrets, contraseñas ni certificados en este archivo.
 */
window.APP_CONFIG = {
  app: {
    name: "ALFERZA | Gestión de Reportes",
    version: "1.0.0",
    allowedDomain: "alferza.pe", // Cambia si corresponde. Usa "" para no validar dominio.
    maxFileSizeMB: 100,
    maxFilesPerSubmission: 10,
    allowedExtensions: [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".png", ".jpg", ".jpeg", ".csv"]
  },
  auth: {
    clientId: "REEMPLAZAR_POR_CLIENT_ID",
    authority: "https://login.microsoftonline.com/REEMPLAZAR_POR_TENANT_ID",
    redirectUri: window.location.origin + window.location.pathname,
    postLogoutRedirectUri: window.location.origin + window.location.pathname
  },
  graph: {
    baseUrl: "https://graph.microsoft.com/v1.0",
    scopes: ["User.Read", "Sites.ReadWrite.All", "Files.ReadWrite.All"]
  },
  sharepoint: {
    // Ejemplo hostname: alferza.sharepoint.com
    hostname: "REEMPLAZAR_POR_TENANT.sharepoint.com",
    // Ruta del sitio, por ejemplo: /sites/GestionReportes
    sitePath: "/sites/REEMPLAZAR_POR_NOMBRE_DEL_SITIO",
    // Se recomienda obtener los IDs desde Graph y fijarlos aquí.
    siteId: "",
    driveId: "",
    // Carpeta dentro de la biblioteca documental:
    rootFolder: "ReportesInstitucionales",
    // Lista de SharePoint que almacena los metadatos de cada entrega:
    reportsListId: "",
    reportsListName: "Reportes",
    // Listas opcionales para etapas posteriores:
    scheduleListName: "ProgramacionReportes",
    reviewsListName: "RevisionesReportes"
  },
  powerbi: {
    enabled: false,
    // Para escenario "user owns data": configura el recurso/informe y valida permisos del usuario.
    reportId: "",
    groupId: "",
    embedUrl: "",
    // Scope delegado de Power BI. Requiere consentimiento y permisos adecuados.
    scopes: ["https://analysis.windows.net/powerbi/api/Report.Read.All"]
  },
  // Catálogo de ejemplo. Sustituir por una lista de SharePoint cuando se implemente administración.
  departments: ["TI", "Contabilidad", "Finanzas", "Marketing"],
  demoMode: true
};
