window.GraphService = (() => {

  const cfg = () => window.APP_CONFIG;
  const base = () => cfg().graph.baseUrl;
  const CHUNK_SIZE = 5 * 1024 * 1024; // múltiplo de 320 KiB, requerido por Graph

  /* ---------- Utilidades ---------- */

  const encodePath = path =>
    String(path || "")
      .split("/")
      .filter(Boolean)
      .map(encodeURIComponent)
      .join("/");

  const normalizeName = value =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\\/g, "/")
      .replace(/\/+$/, "")
      .trim()
      .toLowerCase();

  const errorText = error => error?.message || String(error);

  /* ---------- Peticiones a Microsoft Graph ---------- */

  async function request(path, options = {}, scopes = cfg().graph.scopes) {
    const token = await AuthService.getToken(scopes);

    if (!token) {
      throw new Error("Microsoft requiere autenticación adicional. Vuelve a intentarlo.");
    }

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);

    const isBinary =
      options.body instanceof Blob ||
      options.body instanceof ArrayBuffer;

    if (options.body && !isBinary && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const url = path.startsWith("https://") ? path : `${base()}${path}`;

    const response = await fetch(url, { ...options, headers });

    if (!response.ok) {
      let detail = response.statusText;

      try {
        const data = await response.json();
        detail = data.error?.message || JSON.stringify(data);
      } catch {}

      throw new Error(`Microsoft Graph (${response.status}): ${detail}`);
    }

    if (response.status === 204) return null;

    const isJson = (response.headers.get("content-type") || "")
      .includes("application/json");

    return isJson ? response.json() : response;
  }

  async function requestAllPages(path) {
    const results = [];
    let next = path;

    while (next) {
      const data = await request(next);
      results.push(...(data.value || []));
      next = data["@odata.nextLink"] || null;
    }

    return results;
  }

  /* ---------- Sitio, biblioteca y listas ---------- */

  async function resolveSite() {
    const sp = cfg().sharepoint;

    if (sp.siteId) return sp.siteId;

    if (!sp.hostname || !sp.sitePath) {
      throw new Error("Completa hostname y sitePath en config.js.");
    }

    const data = await request(`/sites/${sp.hostname}:${sp.sitePath}`);

    if (!data.id) {
      throw new Error("Microsoft Graph no devolvió el identificador del sitio TI.");
    }

    sp.siteId = data.id;
    return data.id;
  }

  async function resolveDrive() {
    const sp = cfg().sharepoint;

    if (sp.driveId) return sp.driveId;

    const siteId = await resolveSite();

    const drives = await requestAllPages(
      `/sites/${siteId}/drives?$select=id,name,webUrl,driveType`
    );

    if (!drives.length) {
      throw new Error(
        "Microsoft Graph no devolvió bibliotecas para el sitio TI. Revisa los permisos de SharePoint."
      );
    }

    const configuredName = sp.driveName || "Documentos compartidos";
    const expected = normalizeName(configuredName);

    const aliases = [
      configuredName,
      "Documentos compartidos",
      "Shared Documents",
      "Documents"
    ].map(normalizeName);

    const decodedUrl = item =>
      normalizeName(decodeURIComponent(item.webUrl || ""));

    const drive =
      drives.find(item => {
        const lastPart = decodedUrl(item).split("/").filter(Boolean).pop() || "";
        return aliases.includes(normalizeName(item.name)) || lastPart === expected;
      }) ||
      drives.find(item => decodedUrl(item).includes(`/${expected}`));

    if (!drive) {
      throw new Error(
        `No se encontró la biblioteca "${configuredName}". ` +
        `Bibliotecas detectadas: ${drives.map(d => d.name).join(", ")}. Revisa el nombre en config.js.`
      );
    }

    if (drive.driveType !== "documentLibrary") {
      throw new Error(`La biblioteca "${drive.name}" no es una biblioteca de documentos.`);
    }

    sp.driveId = drive.id;
    return drive.id;
  }

  async function resolveList(listName, configuredId = "") {
    if (configuredId) return configuredId;

    const siteId = await resolveSite();

    const lists = await requestAllPages(
      `/sites/${siteId}/lists?$select=id,displayName,name`
    );

    const target = lists.find(list =>
      normalizeName(list.displayName) === normalizeName(listName) ||
      normalizeName(list.name) === normalizeName(listName)
    );

    if (!target) {
      throw new Error(
        `No se encontró la lista "${listName}" en SharePoint. Debes crearla o verificar su nombre.`
      );
    }

    return target.id;
  }

  async function resolveReportsList() {
    const sp = cfg().sharepoint;

    sp.reportsListId = await resolveList(sp.reportsListName, sp.reportsListId);
    return sp.reportsListId;
  }

  /* ---------- Usuario ---------- */

  function getCurrentUser() {
    return request("/me?$select=id,displayName,mail,userPrincipalName");
  }

  /* ---------- Reportes (lista RegistroReportes) ---------- */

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
        ...item.fields,
        id: item.id,
        createdDateTime: item.createdDateTime,
        lastModifiedDateTime: item.lastModifiedDateTime
      }))
      .sort((a, b) =>
        new Date(b.createdDateTime || 0) - new Date(a.createdDateTime || 0)
      );
  }

  async function createReportRecord(fields) {
    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    return request(`/sites/${siteId}/lists/${listId}/items`, {
      method: "POST",
      body: JSON.stringify({ fields })
    });
  }

  /* Solo cambia Estado. Si se pasa una observación, también actualiza Descripcion. */
  async function updateReportStatus(itemId, status, observation) {
    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    const fields = { Estado: status };

    if (observation !== undefined) {
      fields.Descripcion = observation;
    }

    return request(`/sites/${siteId}/lists/${listId}/items/${itemId}/fields`, {
      method: "PATCH",
      body: JSON.stringify(fields)
    });
  }

  /* ---------- Carpetas y archivos ---------- */

  async function createFolderIfMissing(folderPath) {
    const driveId = await resolveDrive();

    let current = "";

    for (const segment of String(folderPath || "").split("/").filter(Boolean)) {
      const parent = current;
      current = current ? `${current}/${segment}` : segment;

      try {
        await request(`/drives/${driveId}/root:/${encodePath(current)}`);
      } catch (error) {
        if (!errorText(error).includes("(404)")) throw error;

        const endpoint = parent
          ? `/drives/${driveId}/root:/${encodePath(parent)}:/children`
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
          // 409: otra operación ya creó la carpeta.
          if (!errorText(createError).includes("(409)")) throw createError;
        }
      }
    }
  }

  async function uploadFile(file, relativeFolder = "", onProgress) {
    if (!(file instanceof Blob)) {
      throw new Error("El archivo seleccionado no es válido.");
    }

    const driveId = await resolveDrive();

    const safeName = file.name.replace(/[\\/:*?"<>|#%{}~&]/g, "_");
    const folder = [cfg().sharepoint.rootFolder, relativeFolder].filter(Boolean).join("/");

    const endpoint =
      `/drives/${driveId}/root:/${encodePath(folder)}/${encodeURIComponent(safeName)}:/createUploadSession`;

    const session = await request(endpoint, {
      method: "POST",
      body: JSON.stringify({
        item: {
          "@microsoft.graph.conflictBehavior": "rename",
          name: safeName
        }
      })
    });

    if (!session?.uploadUrl) {
      throw new Error("Microsoft Graph no devolvió la URL de carga del archivo.");
    }

    let start = 0;
    let uploadedItem = null;

    while (start < file.size) {
      const end = Math.min(start + CHUNK_SIZE, file.size);

      // La URL de carga ya está autorizada: no se envía el token.
      const response = await fetch(session.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Range": `bytes ${start}-${end - 1}/${file.size}`
        },
        body: file.slice(start, end)
      });

      if (!response.ok && response.status !== 202) {
        let message = response.statusText;

        try {
          message = (await response.json()).error?.message || message;
        } catch {}

        throw new Error(`Error cargando "${file.name}": ${message}`);
      }

      if (response.status === 200 || response.status === 201) {
        uploadedItem = await response.json();
      }

      start = end;
      onProgress?.(Math.round((start / file.size) * 100));
    }

    return uploadedItem || { name: safeName, size: file.size };
  }

  async function listDriveFiles(folderPath = "") {
    const driveId = await resolveDrive();

    const fullPath = [cfg().sharepoint.rootFolder, folderPath].filter(Boolean).join("/");

    const endpoint = fullPath
      ? `/drives/${driveId}/root:/${encodePath(fullPath)}:/children`
      : `/drives/${driveId}/root/children`;

    return requestAllPages(`${endpoint}?$top=200`);
  }

  /* Vista previa temporal de Microsoft. La URL no se guarda. */
  async function getFilePreviewUrl(itemId) {
    if (!itemId) {
      throw new Error("Este documento no tiene identificador en SharePoint.");
    }

    const driveId = await resolveDrive();

    const preview = await request(
      `/drives/${driveId}/items/${itemId}/preview`,
      {
        method: "POST",
        body: JSON.stringify({})
      }
    );

    if (!preview?.getUrl) {
      throw new Error("SharePoint no devolvió una vista previa para este archivo.");
    }

    return preview.getUrl;
  }

    /* Actualiza los campos de un registro existente (reemplazo de reporte). */
  async function updateReportRecord(itemId, fields) {
    const siteId = await resolveSite();
    const listId = await resolveReportsList();

    return request(`/sites/${siteId}/lists/${listId}/items/${itemId}/fields`, {
      method: "PATCH",
      body: JSON.stringify(fields)
    });
  }

  /* Elimina un archivo de SharePoint (queda en la papelera de la biblioteca). */
  async function deleteDriveItem(itemId) {
    if (!itemId) return null;

    const driveId = await resolveDrive();

    return request(`/drives/${driveId}/items/${itemId}`, {
      method: "DELETE"
    });
  }

  /* ---------- API pública ---------- */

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
    updateReportStatus,
    createFolderIfMissing,
    uploadFile,
    listDriveFiles,
    getFilePreviewUrl
  };

})();