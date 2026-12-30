/* Interfaz, navegación, presentación de reportes y visor. */
const $ = (id) => document.getElementById(id);
const DemoData = {
  reports: [
    { id:"D-001", Codigo:"RPT-2026-001", Titulo:"Informe mensual de actividades de TI", Area:"TI", Responsable:"Soporte TI", Periodo:"2026-12", FechaPresentacion:"2026-12-29", Estado:"Presentado", Descripcion:"Resumen de soporte, infraestructura y proyectos.", Archivos:[] },
    { id:"D-002", Codigo:"RPT-2026-002", Titulo:"Informe de gestión contable", Area:"Contabilidad", Responsable:"Contabilidad", Periodo:"2026-12", FechaPresentacion:"2026-12-28", Estado:"En revisión", Descripcion:"Cierre y actividades contables del periodo.", Archivos:[] },
    { id:"D-003", Codigo:"RPT-2026-003", Titulo:"Informe financiero mensual", Area:"Finanzas", Responsable:"Finanzas", Periodo:"2026-12", FechaPresentacion:"", Estado:"Pendiente", Descripcion:"", Archivos:[] },
    { id:"D-004", Codigo:"RPT-2026-004", Titulo:"Reporte de campañas y resultados", Area:"Marketing", Responsable:"Marketing", Periodo:"2026-12", FechaPresentacion:"2026-12-27", Estado:"Aprobado", Descripcion:"Resultados de campañas y alcance.", Archivos:[] },
    { id:"D-005", Codigo:"RPT-2026-005", Titulo:"Seguimiento de proyectos tecnológicos", Area:"TI", Responsable:"Soporte TI", Periodo:"2026-11", FechaPresentacion:"2026-11-30", Estado:"Aprobado", Descripcion:"Seguimiento mensual de proyectos.", Archivos:[] }
  ]
};
let reports = [];
let selectedFiles = [];
let currentUser = null;
const viewNames = {dashboard:"Panel principal",reports:"Reportes",upload:"Presentar reporte",calendar:"Calendario de entregas",review:"Revisión y aprobación",history:"Histórico",indicators:"Indicadores",notifications:"Notificaciones",admin:"Administración"};

function toast(message, type="info") {
  const el = document.createElement("div"); el.className = `toast ${type}`; el.textContent = message;
  $("toastContainer").appendChild(el); setTimeout(() => el.remove(), 4200);
}
function escapeHtml(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function formatDate(value) { if (!value) return "—"; const d = new Date(value.length === 7 ? `${value}-01T12:00:00` : value); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("es-PE",{day:"2-digit",month:"short",year:"numeric"}); }
function periodLabel(value) { if (!value) return "—"; const [y,m] = value.split("-"); return new Date(Number(y),Number(m)-1,1).toLocaleDateString("es-PE",{month:"long",year:"numeric"}); }
function statusClass(status="") { return `status-${status.toLowerCase().replaceAll(" ","-")}`; }
function fileIcon(name="") { const ext=name.split(".").pop().toLowerCase(); return ({pdf:"fa-file-pdf",doc:"fa-file-word",docx:"fa-file-word",xls:"fa-file-excel",xlsx:"fa-file-excel",ppt:"fa-file-powerpoint",pptx:"fa-file-powerpoint",png:"fa-file-image",jpg:"fa-file-image",jpeg:"fa-file-image",csv:"fa-file-csv"})[ext] || "fa-file"; }
function showView(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = $(`view-${name}`); if (target) target.classList.add("active");
  document.querySelectorAll(".nav-item[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view===name));
  $("breadcrumbCurrent").textContent = viewNames[name] || name;
  $("sidebar").classList.remove("open");
  if (name==="reports" || name==="history" || name==="review") renderTables();
  if (name==="dashboard") renderDashboard();
}
function bindNavigation() {
  document.addEventListener("click", e => {
    const nav = e.target.closest("[data-view]");
    if (nav) { e.preventDefault(); showView(nav.dataset.view); }
    if (e.target.closest("[data-close-modal]")) closeModals();
  });
  $("menuToggle").addEventListener("click", ()=>$("sidebar").classList.add("open"));
  $("sidebarClose").addEventListener("click", ()=>$("sidebar").classList.remove("open"));
  $("globalPeriod").addEventListener("change", renderDashboard);
  $("logoutBtn").addEventListener("click", async()=>{ try { await AuthService.logout(); } catch(e){toast(e.message,"error");} });
}
function getPeriodReports() { const p=$("globalPeriod").value; return reports.filter(r => normalizePeriod(r.Periodo || r.Period)===p); }
function normalizePeriod(p) { if (!p) return ""; if (/^\d{4}-\d{2}$/.test(p)) return p; const d=new Date(p); return Number.isNaN(d.getTime())?"":`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; }
function renderDashboard() {
  const period = $("globalPeriod").value; const periodReports=getPeriodReports();
  const expected = APP_CONFIG.departments.length; const received=periodReports.filter(r=>r.Estado!=="Pendiente").length;
  const pending=Math.max(expected-received,periodReports.filter(r=>r.Estado==="Pendiente").length);
  const reviewing=periodReports.filter(r=>r.Estado==="En revisión"||r.Estado==="Observado").length;
  const pct=expected?Math.round(received/expected*100):0;
  $("kpiExpected").textContent=expected; $("kpiReceived").textContent=received; $("kpiPending").textContent=pending; $("kpiReview").textContent=reviewing;
  $("kpiReceivedHint").textContent=`${periodReports.length} registros del periodo`;
  $("compliancePercent").textContent=`${pct}%`; $("complianceCount").textContent=`${received} de ${expected} áreas con entrega`;
  $("complianceBar").style.width=`${pct}%`; $("dashboardPeriodLabel").textContent=periodLabel(period);
  $("departmentProgress").innerHTML=APP_CONFIG.departments.map(area=>{
    const item=periodReports.find(r=>r.Area===area && r.Estado!=="Pendiente"); const done=item?1:0;
    return `<div><div class="dept-row-head"><span>${escapeHtml(area)}</span><span>${done? "Presentado":"Pendiente"}</span></div><div class="dept-track"><div class="dept-fill" style="width:${done*100}%"></div></div></div>`;
  }).join("");
  const recent=[...reports].filter(r=>r.FechaPresentacion).sort((a,b)=>new Date(b.FechaPresentacion)-new Date(a.FechaPresentacion)).slice(0,4);
  $("recentActivity").innerHTML=recent.length?recent.map(r=>`<div class="activity-item"><div class="activity-icon"><i class="fa-regular fa-file-lines"></i></div><div class="activity-copy"><strong>${escapeHtml(r.Titulo||r.Title||"Reporte")}</strong><span>${escapeHtml(r.Area||"Área")} · ${escapeHtml(r.Estado||"Presentado")}</span></div><div class="activity-time">${formatDate(r.FechaPresentacion)}</div></div>`).join(""):`<div class="empty-state compact">No hay movimientos recientes.</div>`;
  $("dashboardReports").innerHTML=periodReports.slice(0,5).map(r=>reportRow(r,true)).join("") || `<tr><td colspan="6" class="table-empty">No hay reportes para este periodo.</td></tr>`;
}
function reportRow(r, compact=false) {
  const title=r.Titulo||r.Title||"Reporte sin título"; const code=r.Codigo||r.CodigoReporte||r.id||"—";
  return `<tr><td><div class="report-cell"><div class="file-type-icon"><i class="fa-regular fa-file-lines"></i></div><div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(code)}</small></div></div></td><td>${escapeHtml(r.Area||"—")}</td>${compact?"":`<td>${escapeHtml(r.Responsable||"—")}</td>`}<td>${escapeHtml(periodLabel(normalizePeriod(r.Periodo||r.Period)))}</td><td>${formatDate(r.FechaPresentacion||r.createdDateTime)}</td><td><span class="status-pill ${statusClass(r.Estado||"Presentado")}">${escapeHtml(r.Estado||"Presentado")}</span></td><td><button class="row-action" data-detail="${escapeHtml(r.id)}" title="Ver detalle"><i class="fa-regular fa-eye"></i></button></td></tr>`;
}
function renderTables() {
  const q=($("reportSearch")?.value||"").toLowerCase(), area=$("areaFilter")?.value||"", status=$("statusFilter")?.value||"", year=$("yearFilter")?.value||"";
  const filtered=reports.filter(r=>{
    const text=[r.Titulo,r.Title,r.Codigo,r.Responsable,r.Area].join(" ").toLowerCase();
    const p=normalizePeriod(r.Periodo||r.Period);
    return (!q||text.includes(q))&&(!area||r.Area===area)&&(!status||r.Estado===status)&&(!year||p.startsWith(year));
  });
  $("reportsTable").innerHTML=filtered.map(r=>reportRow(r)).join("")||`<tr><td colspan="7" class="table-empty">No se encontraron reportes.</td></tr>`;
  $("reportCount").textContent=`${filtered.length} reportes`;
  const history=reports.filter(r=>normalizePeriod(r.Periodo||r.Period).slice(0,4)!==$("globalPeriod").value.slice(0,4) || normalizePeriod(r.Periodo||r.Period)!== $("globalPeriod").value);
  const hq=($("historySearch")?.value||"").toLowerCase(), ha=$("historyArea")?.value||"", hy=$("historyYear")?.value||"";
  const hf=history.filter(r=>(!hq||[r.Titulo,r.Title,r.Area,r.Codigo].join(" ").toLowerCase().includes(hq))&&(!ha||r.Area===ha)&&(!hy||normalizePeriod(r.Periodo||r.Period).startsWith(hy)));
  $("historyTable").innerHTML=hf.map(r=>reportRow(r,true)).join("")||`<tr><td colspan="6" class="table-empty">No hay reportes históricos para los filtros seleccionados.</td></tr>`;
  const review=reports.filter(r=>r.Estado==="En revisión"||r.Estado==="Observado"||r.Estado==="Presentado");
  $("reviewTable").innerHTML=review.map(r=>reportRow(r)).join("")||`<tr><td colspan="6" class="table-empty">No hay reportes por revisar.</td></tr>`;
  $("reviewBadge").textContent=review.length;
}
function populateAreas() {
  ["areaFilter","historyArea","uploadArea"].forEach(id=>{
    const el=$(id); if (!el) return;
    const first=el.options[0].outerHTML;
    el.innerHTML=first+APP_CONFIG.departments.map(d=>`<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  });
  $("adminAreas").innerHTML=APP_CONFIG.departments.map(d=>`<div class="admin-area-item"><span class="area-dot"></span>${escapeHtml(d)}</div>`).join("");
}
function openDetail(id) {
  const r=reports.find(x=>String(x.id)===String(id)); if(!r)return;
  $("detailTitle").textContent=r.Titulo||r.Title||"Reporte"; $("detailSubtitle").textContent=`${r.Codigo||r.id||""} · ${r.Area||""}`;
  const fields=[["Área",r.Area],["Responsable",r.Responsable],["Periodo",periodLabel(normalizePeriod(r.Periodo||r.Period))],["Presentación",formatDate(r.FechaPresentacion||r.createdDateTime)],["Estado",r.Estado]];
  $("detailBody").innerHTML=`<div class="detail-grid">${fields.map(([k,v])=>`<div class="detail-field"><small>${k}</small><strong>${escapeHtml(v||"—")}</strong></div>`).join("")}</div><div class="detail-description">${escapeHtml(r.Descripcion||r.DescripcionReporte||"Sin descripción adicional.")}</div><div class="detail-files"><h3>Documentos adjuntos</h3><div class="empty-state compact">La vinculación de archivos se mostrará aquí al completar el esquema de metadatos de SharePoint.</div></div>`;
  $("detailActions").innerHTML=`<button class="btn btn-outline" data-close-modal>Cerrar</button>${r.Estado!=="Aprobado"?`<button class="btn btn-primary" data-approve="${escapeHtml(r.id)}"><i class="fa-solid fa-check"></i> Aprobar</button>`:""}`;
  $("detailModal").classList.remove("hidden");
}
function closeModals(){document.querySelectorAll(".modal").forEach(m=>m.classList.add("hidden"));}
function bindTableActions(){
  document.addEventListener("click",async e=>{
    const detail=e.target.closest("[data-detail]"); if(detail)openDetail(detail.dataset.detail);
    const approve=e.target.closest("[data-approve]"); if(approve){
      const id=approve.dataset.approve; const r=reports.find(x=>String(x.id)===String(id));
      if(APP_CONFIG.demoMode){r.Estado="Aprobado";toast("Reporte aprobado (modo demostración).","success");}
      else {try{await GraphService.updateReportStatus(id,"Aprobado");r.Estado="Aprobado";toast("Reporte aprobado.","success");}catch(err){toast(err.message,"error");}}
      closeModals();renderTables();renderDashboard();
    }
  });
  ["reportSearch","areaFilter","statusFilter","yearFilter","historySearch","historyArea","historyYear"].forEach(id=>$(id)?.addEventListener("input",renderTables));
}
function bindUpload(){
  const input=$("fileInput"), drop=$("dropzone");
  input.addEventListener("change",()=>{selectedFiles=[...selectedFiles,...input.files];input.value="";renderSelectedFiles();});
  ["dragenter","dragover"].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add("dragover");}));
  ["dragleave","drop"].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove("dragover");}));
  drop.addEventListener("drop",e=>{selectedFiles=[...selectedFiles,...e.dataTransfer.files];renderSelectedFiles();});
  $("selectedFiles").addEventListener("click",e=>{const b=e.target.closest("[data-remove-file]");if(b){selectedFiles.splice(Number(b.dataset.removeFile),1);renderSelectedFiles();}});
  $("uploadForm").addEventListener("submit",submitReport);
}
function renderSelectedFiles(){
  const max=APP_CONFIG.app.maxFilesPerSubmission;
  if(selectedFiles.length>max){selectedFiles=selectedFiles.slice(0,max);toast(`Se permite un máximo de ${max} archivos.`,"error");}
  $("selectedFiles").innerHTML=selectedFiles.map((f,i)=>`<div class="selected-file"><i class="fa-solid ${fileIcon(f.name)}"></i><span>${escapeHtml(f.name)}</span><small>${(f.size/1024/1024).toFixed(2)} MB</small><button type="button" data-remove-file="${i}"><i class="fa-solid fa-xmark"></i></button></div>`).join("");
}
async function submitReport(e){
  e.preventDefault();
  const area=$("uploadArea").value, period=$("uploadPeriod").value, title=$("uploadTitle").value.trim();
  if(!area||!period||!title){toast("Completa los campos obligatorios.","error");return;}
  if(!selectedFiles.length){toast("Adjunta al menos un documento.","error");return;}
  const maxBytes=APP_CONFIG.app.maxFileSizeMB*1024*1024;
  for(const f of selectedFiles){
    const ext="."+f.name.split(".").pop().toLowerCase();
    if(!APP_CONFIG.app.allowedExtensions.includes(ext)){toast(`Formato no permitido: ${f.name}`,"error");return;}
    if(f.size>maxBytes){toast(`${f.name} supera el límite de ${APP_CONFIG.app.maxFileSizeMB} MB.`,"error");return;}
  }
  const btn=$("submitReportBtn");btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Registrando...';
  $("uploadProgress").classList.remove("hidden");
  try{
    if(APP_CONFIG.demoMode){
      const newR={id:"DEMO-"+Date.now(),Codigo:"RPT-DEMO-"+Date.now(),Titulo:title,Area:area,Responsable:currentUser?.displayName||"Usuario de demostración",Periodo:period,FechaPresentacion:new Date().toISOString(),Estado:"Presentado",Descripcion:$("uploadDescription").value,Archivos:selectedFiles.map(f=>({name:f.name,size:f.size}))};
      reports.unshift(newR);toast("Reporte registrado en modo demostración. Configura SharePoint para guardar documentos reales.","success");
    } else {
      const year=period.slice(0,4), month=period.slice(5,7);
      const folder=`${year}/${month}/${area.replace(/[^\w-]/g,"_")}`;
      await GraphService.createFolderIfMissing(`${APP_CONFIG.sharepoint.rootFolder}/${folder}`);
      const uploaded=[];
      for(let i=0;i<selectedFiles.length;i++){
        const f=selectedFiles[i];
        $("uploadProgressText").textContent=`Cargando ${i+1} de ${selectedFiles.length}: ${f.name}`;
        const item=await GraphService.uploadFile(f,folder,p=>{$("uploadProgressBar").style.width=p+"%";});
        uploaded.push({name:f.name,id:item.id,webUrl:item.webUrl,size:f.size});
      }
      const record={
        Title:title,
        Codigo:`RPT-${year}${month}-${Date.now().toString().slice(-5)}`,
        Area:area,
        Periodo:period,
        Responsable:currentUser?.displayName||"",
        CorreoResponsable:currentUser?.mail||currentUser?.userPrincipalName||"",
        FechaPresentacion:new Date().toISOString(),
        Estado:"Presentado",
        Descripcion:$("uploadDescription").value,
        ArchivosJSON:JSON.stringify(uploaded)
      };
      await GraphService.createReportRecord(record);
      toast("Reporte y documentos registrados en SharePoint.","success");
    }
    $("uploadForm").reset();$("uploadPeriod").value=$("globalPeriod").value;selectedFiles=[];renderSelectedFiles();$("uploadProgress").classList.add("hidden");
    await loadReports();showView("reports");
  }catch(err){toast(err.message||"No se pudo registrar el reporte.","error");}
  finally{btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Registrar reporte';}
}
async function loadPowerBI(){
  const p=APP_CONFIG.powerbi;
  if(!p.enabled||!p.embedUrl){toast("Configura powerbi.enabled y powerbi.embedUrl en js/config.js.","error");return;}
  // El embedUrl por sí solo no concede acceso. El usuario debe tener permisos/licencia
  // y la política del tenant debe permitir la inserción. Para embed seguro con token,
  // implementar adquisición de token Power BI y powerbi-client según el escenario.
  const host=$("powerBiContainer");
  host.innerHTML=`<iframe class="powerbi-frame" title="Informe Power BI" src="${escapeHtml(p.embedUrl)}" allowfullscreen></iframe>`;
  toast("Se solicitó la carga del informe. Si no aparece, verifica permisos y configuración de inserción.","info");
}
async function initializeApp(){
  bindNavigation();bindTableActions();bindUpload();populateAreas();
  $("loadPowerBiBtn").addEventListener("click",loadPowerBI);
  $("tenantStatus").textContent=APP_CONFIG.auth.authority.includes("REEMPLAZAR")?"No configurado":"Configurado";
  $("siteStatus").textContent=APP_CONFIG.sharepoint.siteId||APP_CONFIG.sharepoint.sitePath;
  $("driveStatus").textContent=APP_CONFIG.sharepoint.driveId||"Se resolverá desde Graph";
  $("listStatus").textContent=APP_CONFIG.sharepoint.reportsListId||APP_CONFIG.sharepoint.reportsListName;
  $("globalPeriod").value="2026-12";$("uploadPeriod").value="2026-12";
  try{
    const auth=await AuthService.initialize();
    if(auth.account){
      currentUser=auth.account;
      if(!APP_CONFIG.app.allowedDomain||auth.account.username.toLowerCase().endsWith("@"+APP_CONFIG.app.allowedDomain.toLowerCase())){
        $("loginScreen").classList.add("hidden");$("appShell").classList.remove("hidden");
        $("userName").textContent=auth.account.name||"Usuario";$("userEmail").textContent=auth.account.username;
        $("userAvatar").textContent=(auth.account.name||"U").split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase();
        await hydrateUserAndData();
      }else{$("loginError").textContent="Tu cuenta no pertenece al dominio autorizado.";await AuthService.logout();}
    } else if(!auth.configured){
      $("loginError").textContent="Plantilla en modo de configuración. Completa js/config.js y registra la URL de la aplicación en Entra ID.";
      // Se habilita el modo de demostración con datos ficticios para revisar la interfaz.
      $("loginBtn").textContent="Entrar al modo de demostración";
      $("loginBtn").addEventListener("click",()=>{
        currentUser={name:"Usuario de demostración",username:"demo@alferza.pe",displayName:"Usuario de demostración"};
        $("loginScreen").classList.add("hidden");$("appShell").classList.remove("hidden");
        $("userName").textContent=currentUser.displayName;$("userEmail").textContent=currentUser.username;$("userAvatar").textContent="UD";
        loadReports();
      },{once:true});
    } else {
      $("loginBtn").addEventListener("click",()=>AuthService.login().catch(e=>$("loginError").textContent=e.message),{once:true});
    }
  }catch(err){$("loginError").textContent=err.message;console.error(err);}
}
async function hydrateUserAndData(){
  try{const me=await GraphService.getCurrentUser();currentUser=me;}catch(e){console.warn("No se pudo consultar /me",e);}
  await loadReports();
}
async function loadReports(){
  try{reports=await GraphService.listReports();}catch(err){toast(err.message,"error");reports=[];}
  renderDashboard();renderTables();
}
document.addEventListener("DOMContentLoaded",initializeApp);
