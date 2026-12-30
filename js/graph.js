window.GraphService = (() => {

  const cfg = () => window.APP_CONFIG;

  const base = () => cfg().graph.baseUrl;

  function encodePath(path) {
    return String(path)
      .split("/")
      .filter(Boolean)
      .map(segment => encodeURIComponent(segment))
      .join("/");
  }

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

  async function resolveSite() {
    if (cfg().sharepoint.siteId) {
      return cfg().sharepoint.siteId;
    }

    const host = cfg().sharepoint.hostname;
    const sitePath = cfg().sharepoint.sitePath;

    if (!host || !sitePath) {
      throw new Error(
        "Completa la configuración del sitio SharePoint."
      );
    }

    const data = await request(
      `/sites/${host}:${sitePath}`
    );

    cfg().sharepoint.siteId = data.id;

    return data.id;
  }

  async function resolveDrive() {
    if (cfg().sharepoint.driveId) {
      return cfg().sharepoint.driveId;
    }

    const siteId = await resolveSite();

    const drives = await requestAllPages(
      `/sites/${siteId}/drives`
    );

    const drive = drives.find(
      item =>
        item.name?.toLowerCase() ===
        cfg().sharepoint.driveName.toLowerCase()
    );

    if (!drive) {
      throw new Error(
        `No se encontró la biblioteca "${cfg().sharepoint.driveName}". Verifica que exista y que tu cuenta tenga acceso.`
      );
    }

    cfg().sharepoint.driveId = drive.id;

    return drive.id;
  }

  async function resolveList(listName, configuredId = "") {
    if (configuredId) {
      return configuredId;
    }

    const siteId = await resolveSite();

    const lists = await requestAllPages(
      `/sites/${siteId}/lists?$select=id,displayName,name`
    );

    const target = lists.find(
      list =>
        list.displayName?.toLowerCase() ===
          listName.toLowerCase() ||
        list.name?.toLowerCase() ===
          listName.toLowerCase()
    );

    if (!target) {
      throw new Error(
        `No se encontró la lista "${listName}" en SharePoint. Debes crearla antes de registrar reportes.`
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

  async function getCurrentUser() {
    return request(
      "/me?$select=id,displayName,mail,userPrincipalName"
    );
  }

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

  async function createFolderIfMissing(folderPath) {
    const driveId = await resolveDrive();

    const segments = String(folderPath)
      .split("/")
      .filter(Boolean);

    let currentPath = "";

    for (const segment of segments) {
      currentPath = currentPath
        ? `${currentPath}/${segment}`
        : segment;

      const encoded = encodePath(currentPath);

      try {
        await request(
          `/drives/${driveId}/root:/${encoded}`
        );

      } catch (error) {
        if (!error.message.includes("(404)")) {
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
          // se comprueba que realmente exista.
          if (!createError.message.includes("(409)")) {
            throw createError;
          }

          await request(
            `/drives/${driveId}/root:/${encoded}`
          );
        }
      }
    }
  }

  async function uploadFile(file, relativeFolder, onProgress) {
    const driveId = await resolveDrive();

    const safeName = file.name.replace(
      /[\\/:*?"<>|#%{}~&]/g,
      "_"
    );

    const folder = [
      cfg().sharepoint.rootFolder,
      relativeFolder
    ].filter(Boolean).join("/");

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

    // 5 MiB equivale a un múltiplo de 320 KiB.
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
      // No se envía el token de Graph a esta petición.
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
          Observaciones: observation
        })
      }
    );
  }

  async function listDriveFiles(folderPath = "") {
    const driveId = await resolveDrive();

    const endpoint = folderPath
      ? `/drives/${driveId}/root:/${encodePath(folderPath)}:/children`
      : `/drives/${driveId}/root/children`;

    return requestAllPages(
      `${endpoint}?$top=200`
    );
  }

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