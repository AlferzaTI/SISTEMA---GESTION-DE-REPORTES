
window.GraphService = (() => {

  const cfg = () => window.APP_CONFIG;

  const base = () => cfg().graph.baseUrl;

  // =========================================================
  // UTILIDADES
  // =========================================================

  function encodePath(path) {
    return String(path || "")
      .split("/")
      .filter(Boolean)
      .map(segment => encodeURIComponent(segment))
      .join("/");
  }

  function normalizeName(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\\/g, "/")
      .replace(/\/+$/, "")
      .trim()
      .toLowerCase();
  }

  function getErrorMessage(error) {
    return error?.message || String(error);
  }

  // =========================================================
  // PETICIONES A MICROSOFT GRAPH
  // =========================================================

  async function request(path, options = {}, scopes = cfg().graph.scopes) {

    const token = await AuthService.getToken(scopes);

    if (!token) {
      throw new Error(
        "Microsoft requiere autenticación adicional. Vuelve a intentarlo."
      );
    }

    const headers = new Headers(options.headers || {});

    headers.set("Authorization", `Bearer ${token}`);

    if (
      options.body &&
      !(options.body instanceof Blob) &&
      !(options.body instanceof ArrayBuffer) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }

    const url = path.startsWith("https://")
      ? path
      : `${base()}${path}`;

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {

      let detail = "";

      try {
        const data = await response.json();
        detail = data.error?.message || JSON.stringify(data);
      } catch {
        detail = response.statusText;
      }

      throw new Error(
        `Microsoft Graph (${response.status}): ${detail}`
      );
    }

    if (response.status === 204) {
      return null;
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      return response.json();
    }

    return response;
  }

  async function requestAllPages(path) {

    let nextUrl = path;
    const results = [];

    while (nextUrl) {

      const data = await request(nextUrl);

      results.push(...(data.value || []));

      nextUrl = data["@odata.nextLink"] || null;
    }

    return results;
  }

  // =========================================================
  // RESOLVER SITIO SHAREPOINT
  // =========================================================

  async function resolveSite() {

    if (cfg().sharepoint.siteId) {
      return cfg().sharepoint.siteId;
    }

    const host = cfg().sharepoint.hostname;
    const sitePath = cfg().sharepoint.sitePath;

    if (!host || !sitePath) {
      throw new Error(
        "Completa hostname y sitePath en config.js."
      );
    }

    const data = await request(
      `/sites/${host}:${sitePath}`
    );

    if (!data.id) {
      throw new Error(
        "Microsoft Graph no devolvió el identificador del sitio TI."
      );
    }

    cfg().sharepoint.siteId = data.id;

    console.log("Sitio SharePoint identificado:", data);

    return data.id;
  }

  // =========================================================
  // RESOLVER BIBLIOTECA DOCUMENTOS COMPARTIDOS
  // =========================================================

  async function resolveDrive() {

    if (cfg().sharepoint.driveId) {
      return cfg().sharepoint.driveId;
    }

    const siteId = await resolveSite();

    const drives = await requestAllPages(
      `/sites/${siteId}/drives?$select=id,name,webUrl,driveType`
    );

    if (!drives.length) {
      throw new Error(
        "Microsoft Graph no devolvió bibliotecas para el sitio TI. " +
        "Comprueba los permisos de SharePoint y el acceso de tu cuenta."
      );
    }

    const configuredName =
      cfg().sharepoint.driveName || "Documentos compartidos";

    const aliases = [
      configuredName,
      "Documentos compartidos",
      "Shared Documents",
      "Documents"
    ].map(normalizeName);

    // También se comprueba la URL real de la biblioteca.
    const expectedFolder = normalizeName(configuredName);

    let drive = drives.find(item => {

      const driveName = normalizeName(item.name);

      const url = decodeURIComponent(
        String(item.webUrl || "")
      );

      const urlParts = normalizeName(url)
        .split("/")
        .filter(Boolean);

      const urlLastPart = urlParts[urlParts.length - 1] || "";

      return (
        aliases.includes(driveName) ||
        urlLastPart === expectedFolder
      );
    });

    // Si no hay coincidencia, se comprueba si alguna URL
    // contiene exactamente el nombre configurado.
    if (!drive) {

      drive = drives.find(item => {

        const url = normalizeName(
          decodeURIComponent(item.webUrl || "")
        );

        return url.includes(`/${expectedFolder}`);
      });
    }

    if (!drive) {

      const available = drives.map(item => ({
        nombre: item.name,
        tipo: item.driveType,
        url: item.webUrl,
        id: item.id
      }));

      console.error(
        "Bibliotecas disponibles en SharePoint:",
        available
      );

      throw new Error(
        `No se encontró la biblioteca "${configuredName}". ` +
        `Bibliotecas detectadas: ${
          drives.map(d => d.name).join(", ")
        }. Revisa el nombre en config.js.`
      );
    }

    if (drive.driveType !== "documentLibrary") {
      throw new Error(
        `La biblioteca "${drive.name}" no es una biblioteca de documentos.`
      );
    }

    cfg().sharepoint.driveId = drive.id;

    console.log("Biblioteca SharePoint identificada:", {
      nombre: drive.name,
      id: drive.id,
      url: drive.webUrl
    });

    return drive.id;
  }

  // =========================================================
  // RESOLVER LISTAS SHAREPOINT
  // =========================================================

  async function resolveList(listName, configuredId = "") {

    if (configuredId) {
      return configuredId;
    }

    const siteId = await resolveSite();

    const lists = await requestAllPages(
      `/sites/${siteId}/lists?$select=id,displayName,name`
    );

    const target = lists.find(list => {

      return (
        normalizeName(list.displayName) === normalizeName(listName) ||
        normalizeName(list.name) === normalizeName(listName)
      );

    });

    if (!target) {

      console.error(
        "Listas disponibles:",
        lists.map(list => ({
          displayName: list.displayName,
          name: list.name,
          id: list.id
        }))
      );

      throw new Error(
        `No se encontró la lista "${listName}" en SharePoint. ` +
        "Debes crearla o verificar su nombre."
      );
    }

    return target.id;
  }

  async function resolveReportsList() {

    const id = await resolveList(
      cfg().sharepoint.reportsListName,
      cfg().sharepoint.reportsListId
    );

    cfg().sharepoint.reportsListId = id;

    return id;
  }

  // =========================================================
  // USUARIO ACTUAL
  // =========================================================

  async function getCurrentUser() {

    return request(
      "/me?$select=id,displayName,mail,userPrincipalName"
    );
  }

  // =========================================================
  // REPORTES
  // =========================================================

  async function listReports() {

    if (cfg().demoMode) {
      return window.DemoData?.reports || [];
    }

    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    const items = await requestAllPages(
      `/sites/${siteId}/lists/${listId}/items?expand=fields&$top=200`
    );

    return items
      .map(item => ({
        id: item.id,
        ...item.fields,
        createdDateTime: item.createdDateTime,
        lastModifiedDateTime: item.lastModifiedDateTime
      }))
      .sort((a, b) => {

        return new Date(b.createdDateTime || 0) -
          new Date(a.createdDateTime || 0);

      });
  }

  async function createReportRecord(fields) {

    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    return request(
      `/sites/${siteId}/lists/${listId}/items`,
      {
        method: "POST",
        body: JSON.stringify({ fields })
      }
    );
  }

  // =========================================================
  // CREAR CARPETAS AUTOMÁTICAMENTE
  // =========================================================

  async function createFolderIfMissing(folderPath) {

    const driveId = await resolveDrive();

    const segments = String(folderPath || "")
      .split("/")
      .filter(Boolean);

    let currentPath = "";

    for (const segment of segments) {

      currentPath = currentPath
        ? `${currentPath}/${segment}`
        : segment;

      const encoded = encodePath(currentPath);

      try {

        // Comprobar si la carpeta ya existe.
        await request(
          `/drives/${driveId}/root:/${encoded}`
        );

      } catch (error) {

        if (!getErrorMessage(error).includes("(404)")) {
          throw error;
        }

        const parentPath = currentPath.includes("/")
          ? currentPath.substring(
              0,
              currentPath.lastIndexOf("/")
            )
          : "";

        const endpoint = parentPath
          ? `/drives/${driveId}/root:/${encodePath(parentPath)}:/children`
          : `/drives/${driveId}/root/children`;

        try {

          await request(endpoint, {
            method: "POST",
            body: JSON.stringify({
              name: segment,
              folder: {},
              "@microsoft.graph.conflictBehavior": "fail"
            })
          });

        } catch (createError) {

          // Si otra operación creó la carpeta simultáneamente,
          // comprobar que realmente exista.
          if (!getErrorMessage(createError).includes("(409)")) {
            throw createError;
          }

          await request(
            `/drives/${driveId}/root:/${encoded}`
          );
        }
      }
    }
  }

  // =========================================================
  // SUBIR ARCHIVOS A SHAREPOINT
  // =========================================================

  async function uploadFile(file, relativeFolder = "", onProgress) {

    if (!file || !(file instanceof Blob)) {
      throw new Error("El archivo seleccionado no es válido.");
    }

    const driveId = await resolveDrive();

    const safeName = file.name.replace(
      /[\\/:*?"<>|#%{}~&]/g,
      "_"
    );

    const folder = [
      cfg().sharepoint.rootFolder,
      relativeFolder
    ].filter(Boolean).join("/");

    // Asegurar que la carpeta raíz y sus subcarpetas existan.
    await createFolderIfMissing(folder);

    const encodedFolder = encodePath(folder);
    const encodedName = encodeURIComponent(safeName);

    const endpoint =
      `/drives/${driveId}/root:/${encodedFolder}/${encodedName}:/createUploadSession`;

    const session = await request(endpoint, {
      method: "POST",
      body: JSON.stringify({
        item: {
          "@microsoft.graph.conflictBehavior": "rename",
          name: safeName
        }
      })
    });

    const uploadUrl = session.uploadUrl;

    if (!uploadUrl) {
      throw new Error(
        "Microsoft Graph no devolvió la URL de carga del archivo."
      );
    }

    // 5 MiB es múltiplo de 320 KiB.
    const chunkSize = 5 * 1024 * 1024;

    let start = 0;
    let uploadedItem = null;

    while (start < file.size) {

      const end = Math.min(
        start + chunkSize,
        file.size
      );

      const chunk = file.slice(start, end);

      // La URL de carga ya está autorizada por Microsoft.
      // No enviar el token Graph a esta petición.
      const response = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Range":
            `bytes ${start}-${end - 1}/${file.size}`
        },
        body: chunk
      });

      if (!response.ok && response.status !== 202) {

        let message = response.statusText;

        try {
          const data = await response.json();
          message = data.error?.message || message;
        } catch {}

        throw new Error(
          `Error cargando "${file.name}": ${message}`
        );
      }

      if (
        response.status === 200 ||
        response.status === 201
      ) {
        uploadedItem = await response.json();
      }

      start = end;

      if (typeof onProgress === "function") {

        onProgress(
          Math.round((start / file.size) * 100)
        );

      }
    }

    return uploadedItem || {
      name: safeName,
      size: file.size
    };
  }

  // =========================================================
  // VISTA PREVIA
  // =========================================================

  async function getPreview(itemId) {

    const driveId = await resolveDrive();

    return request(
      `/drives/${driveId}/items/${itemId}/preview`,
      {
        method: "POST",
        body: JSON.stringify({})
      }
    );
  }

  // =========================================================
  // ACTUALIZAR ESTADO DE REPORTE
  // =========================================================

  async function updateReportStatus(
    itemId,
    status,
    observation = ""
  ) {

    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    return request(
      `/sites/${siteId}/lists/${listId}/items/${itemId}/fields`,
      {
        method: "PATCH",
        body: JSON.stringify({
          Estado: status,
          Descripcion: observation
        })
      }
    );
  }

  // =========================================================
  // LISTAR ARCHIVOS DE SHAREPOINT
  // =========================================================

  async function listDriveFiles(folderPath = "") {

    const driveId = await resolveDrive();

    const fullPath = [
      cfg().sharepoint.rootFolder,
      folderPath
    ].filter(Boolean).join("/");

    const endpoint = fullPath
      ? `/drives/${driveId}/root:/${encodePath(fullPath)}:/children`
      : `/drives/${driveId}/root/children`;

    return requestAllPages(
      `${endpoint}?$top=200`
    );
  }


  async function getFilePreviewUrl(itemId) {
  const driveId = APP_CONFIG.sharepoint.driveId;

  if (!driveId || !itemId) {
    throw new Error(
      "Falta el identificador del documento en SharePoint."
    );
  }

  const preview = await request(
    `/drives/${driveId}/items/${itemId}/preview`,
    {
      method: "POST",
      body: JSON.stringify({})
    }
  );

  if (!preview?.getUrl) {
    throw new Error(
      "SharePoint no devolvió una vista previa para este archivo."
    );
  }

  return preview.getUrl;
}

  // =========================================================
  // EXPORTAR FUNCIONES
  // =========================================================

  return {

    request,
    requestAllPages,

    resolveSite,
    resolveDrive,

    resolveList,
    resolveReportsList,

    getCurrentUser,

    listReports,
    createReportRecord,

    createFolderIfMissing,
    uploadFile,

    getPreview,
    updateReportStatus,

    listDriveFiles

  };

})();
