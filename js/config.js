window.APP_CONFIG = {
  app: {
    name: "ALFERZA | Gestión de Reportes",
    version: "1.1.0",
    allowedDomain: "alferza.pe",
    maxFileSizeMB: 100,
    maxFilesPerSubmission: 10,
    allowedExtensions: [
      ".pdf", ".doc", ".docx",
      ".xls", ".xlsx",
      ".ppt", ".pptx",
      ".png", ".jpg", ".jpeg",
      ".csv"
    ]
  },

  auth: {
      clientId: "1bad989a-2105-4e2a-b2e7-0d8a60e845d3",
      authority: "https://login.microsoftonline.com/dbab984f-4bb1-4b60-9dff-da59f54acdf1",

      redirectUri: window.location.origin + window.location.pathname,

      postLogoutRedirectUri: window.location.origin + window.location.pathname
  },
  graph: {
    baseUrl: "https://graph.microsoft.com/v1.0",
    scopes: [
      "User.Read",
      "User.ReadBasic.All",
      "Sites.ReadWrite.All"
    ]
  },

  sharepoint: {
    hostname: "alferzaholding.sharepoint.com",
    sitePath: "/sites/TI",

    siteId: "",
    driveId: "",
    driveName: "Documentos compartidos",

    rootFolder: "SISTEMA ALFERZA - GESTION DE REPORTES",

    reportsListId: "",
    reportsListName: "RegistroReportes",

    scheduleListId: "",
    scheduleListName: "ProgramacionReportes",

    reviewsListId: "",
    reviewsListName: "RevisionesReportes"
  },

  powerbi: {
    enabled: false,
    reportId: "",
    groupId: "",
    embedUrl: "",
    scopes: [
      "https://analysis.windows.net/powerbi/api/Report.Read.All"
    ]
  },

  departments: [
    "TI",
    "Contabilidad",
    "Finanzas",
    "Marketing"
  ],

  demoMode: false
};