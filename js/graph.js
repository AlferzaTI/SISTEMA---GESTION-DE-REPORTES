/* Capa de acceso a Microsoft Graph y SharePoint. Solo permisos delegados. */
window.GraphService = (() => {
  const cfg = () => APP_CONFIG;
  const base = () => cfg().graph.baseUrl;

  async function request(path, options = {}, scopes = cfg().graph.scopes) {
    const token = await AuthService.getToken(scopes);
    if (!token) throw new Error("Se requiere autenticación adicional. Vuelve a intentar.");
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !(options.body instanceof Blob) && !(options.body instanceof ArrayBuffer) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(path.startsWith("https://") ? path : `${base()}${path}`, { ...options, headers });
    if (!response.ok) {
      let detail = "";
      try { const data = await response.json(); detail = data.error?.message || JSON.stringify(data); } catch {}
      throw new Error(`Microsoft Graph (${response.status}): ${detail || response.statusText}`);
    }
    if (response.status === 204) return null;
    const type = response.headers.get("content-type") || "";
    return type.includes("application/json") ? response.json() : response;
  }

  async function resolveSite() {
    if (cfg().sharepoint.siteId) return cfg().sharepoint.siteId;
    const host = cfg().sharepoint.hostname;
    const path = cfg().sharepoint.sitePath;
    if (!host || host.includes("REEMPLAZAR") || !path || path.includes("REEMPLAZAR")) {
      throw new Error("Completa hostname y sitePath de SharePoint en js/config.js.");
    }
    const data = await request(`/sites/${host}:${path}`);
    cfg().sharepoint.siteId = data.id;
    return data.id;
  }

  async function resolveDrive() {
    if (cfg().sharepoint.driveId) return cfg().sharepoint.driveId;
    const siteId = await resolveSite();
    const data = await request(`/sites/${siteId}/drive`);
    cfg().sharepoint.driveId = data.id;
    return data.id;
  }

  async function getCurrentUser() { return request("/me?$select=id,displayName,mail,userPrincipalName"); }

  async function listReports() {
    if (cfg().demoMode) return DemoData.reports;
    const siteId = await resolveSite();
    const listId = cfg().sharepoint.reportsListId;
    if (!listId) throw new Error("Configura reportsListId en js/config.js.");
    const data = await request(`/sites/${siteId}/lists/${listId}/items?expand=fields&$top=200&$orderby=createdDateTime desc`);
    return (data.value || []).map(item => ({ id: item.id, ...item.fields, createdDateTime: item.createdDateTime }));
  }

  async function createReportRecord(fields) {
    const siteId = await resolveSite();
    const listId = cfg().sharepoint.reportsListId;
    if (!listId) throw new Error("Configura la lista de SharePoint (reportsListId).");
    return request(`/sites/${siteId}/lists/${listId}/items`, {
      method: "POST",
      body: JSON.stringify({ fields })
    });
  }

  async function uploadFile(file, relativeFolder, onProgress) {
    const driveId = await resolveDrive();
    const safeName = file.name.replace(/[\\/:*?"<>|#%{}~&]/g, "_");
    const folder = [cfg().sharepoint.rootFolder, relativeFolder].filter(Boolean).join("/");
    const path = `/drives/${driveId}/root:/${encodeURIComponent(folder).replace(/%2F/g, "/")}/${encodeURIComponent(safeName)}`;
    // Graph simple PUT supports files up to 250 MB; upload session is preferred for resumable transfer.
    const session = await request(`/drives/${driveId}/root:/${encodeURIComponent(folder).replace(/%2F/g, "/")}/${encodeURIComponent(safeName)}:/createUploadSession`, {
      method: "POST",
      body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename", name: safeName } })
    });
    const uploadUrl = session.uploadUrl;
    const chunkSize = 5 * 1024 * 1024; // múltiplo de 320 KiB
    let start = 0;
    let uploadedItem = null;
    while (start < file.size) {
      const end = Math.min(start + chunkSize, file.size);
      const chunk = file.slice(start, end);
      const response = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(chunk.size),
          "Content-Range": `bytes ${start}-${end - 1}/${file.size}`
        },
        body: chunk
      });
      if (!response.ok && response.status !== 202) {
        let msg = response.statusText;
        try { const e = await response.json(); msg = e.error?.message || msg; } catch {}
        throw new Error(`Error cargando ${file.name}: ${msg}`);
      }
      if (response.status === 200 || response.status === 201) uploadedItem = await response.json();
      start = end;
      if (onProgress) onProgress(Math.round((start / file.size) * 100));
    }
    return uploadedItem || { name: safeName, size: file.size };
  }

  async function createFolderIfMissing(folderPath) {
    const driveId = await resolveDrive();
    const segments = folderPath.split("/").filter(Boolean);
    let current = "";
    for (const segment of segments) {
      current = current ? `${current}/${segment}` : segment;
      try {
        await request(`/drives/${driveId}/root:/${current}`);
      } catch (e) {
        if (!String(e.message).includes("(404)")) throw e;
        const parent = current.includes("/") ? current.substring(0, current.lastIndexOf("/")) : "";
        const parentPath = parent ? `/drives/${driveId}/root:/${parent}:/children` : `/drives/${driveId}/root/children`;
        await request(parentPath, { method: "POST", body: JSON.stringify({ name: segment, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }) });
      }
    }
  }

  async function getPreview(itemId) {
    const driveId = await resolveDrive();
    return request(`/drives/${driveId}/items/${itemId}/preview`, { method: "POST", body: JSON.stringify({}) });
  }

  async function updateReportStatus(itemId, status, observation = "") {
    const siteId = await resolveSite();
    const listId = cfg().sharepoint.reportsListId;
    return request(`/sites/${siteId}/lists/${listId}/items/${itemId}/fields`, {
      method: "PATCH",
      body: JSON.stringify({ Estado: status, Observaciones: observation })
    });
  }

  async function listDriveFiles(folderPath = "") {
    const driveId = await resolveDrive();
    const endpoint = folderPath
      ? `/drives/${driveId}/root:/${folderPath}:/children`
      : `/drives/${driveId}/root/children`;
    return request(`${endpoint}?$top=200`);
  }

  return { request, resolveSite, resolveDrive, getCurrentUser, listReports, createReportRecord, uploadFile, createFolderIfMissing, getPreview, updateReportStatus, listDriveFiles };
})();
