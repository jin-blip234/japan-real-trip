onst DATA_URL = "./data/events.json";

const $ = (sel) => document.querySelector(sel);

const prefSelect = $("#prefSelect");
const calendarGrid = $("#calendarGrid");
const monthTitle = $("#monthTitle");
const monthList = $("#monthList");
const listSub = $("#listSub");

const modalBackdrop = $("#modalBackdrop");
const modalClose = $("#modalClose");
const modalTitle = $("#modalTitle");
const modalSub = $("#modalSub");
const modalBody = $("#modalBody");

const prevMonthBtn = $("#prevMonth");
const nextMonthBtn = $("#nextMonth");
const seasonCta = $("#seasonCta");

let EVENTS = [];
let currentMonth = new Date();
currentMonth.setDate(1);

function fmtYMD(d){
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}

function parseYMD(s){
  const [y,m,d] = s.split("-").map(Number);
  return new Date(y, m-1, d);
}

function inRange(dateYmd, startYmd, endYmd){
  const t = parseYMD(dateYmd).getTime();
  return t >= parseYMD(startYmd).getTime() && t <= parseYMD(endYmd).getTime();
}

function uniq(arr){ return [...new Set(arr)]; }

function safeText(v, fallback="—"){
  if (v === null || v === undefined) return fallback;
  const s = String(v).trim();
  return s ? s : fallback;
}

function validateEvents(events){
  const required = [
    "event_id","event_slug","event_name_spanish","prefecture",
    "start_date","end_date","google_maps_link",
    "image_url","license_type","reliability_source_urls","last_verified_date"
  ];
  const slugs = new Set();
  const ids = new Set();
  const issues = [];

  events.forEach((e, idx) => {
    required.forEach((k) => {
      if (!(k in e)) issues.push(`Missing "${k}" at index ${idx}`);
    });
    if (ids.has(e.event_id)) issues.push(`Duplicate event_id: ${e.event_id}`);
    ids.add(e.event_id);
    if (slugs.has(e.event_slug)) issues.push(`Duplicate event_slug: ${e.event_slug}`);
    slugs.add(e.event_slug);

    ["start_date","end_date","last_verified_date"].forEach((k)=>{
      if (e[k] && !/^\d{4}-\d{2}-\d{2}$/.test(e[k])) issues.push(`Bad date format ${k}: ${e[k]} (${e.event_id})`);
    });

    if (Array.isArray(e.reliability_source_urls) && e.reliability_source_urls.length === 0){
      issues.push(`Empty reliability_source_urls (${e.event_id})`);
    }
  });

  if (issues.length){
    console.warn("[events.json validation]", issues);
  }
}

async function loadEvents(){
  try{
    const res = await fetch(DATA_URL, { cache: "no-store" });
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    EVENTS = Array.isArray(json) ? json : (json.events || []);
    validateEvents(EVENTS);
  }catch(err){
    console.error(err);
    calendarGrid.innerHTML = `<div class="muted" style="grid-column:1/-1;padding:10px">
      No se pudo cargar events.json. Si abres el archivo directamente, usa un servidor o un hosting.
    </div>`;
  }
}

function buildPrefOptions(){
  const prefs = uniq(EVENTS.map(e => e.prefecture)).sort((a,b)=>a.localeCompare(b,"ja"));
  for (const p of prefs){
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    prefSelect.appendChild(opt);
  }
}

function getSelectedPref(){
  const v = prefSelect.value;
  return v === "ALL" ? null : v;
}

function filterEventsForMonth(year, monthIndex, pref){
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  const startYmd = fmtYMD(start);
  const endYmd = fmtYMD(end);

  return EVENTS.filter(e => {
    if (pref && e.prefecture !== pref) return false;
    const s = e.start_date;
    const ed = e.end_date;
    const overlaps = !(parseYMD(ed).getTime() < parseYMD(startYmd).getTime() ||
                       parseYMD(s).getTime() > parseYMD(endYmd).getTime());
    return overlaps;
  });
}

function eventsOnDate(ymd, pref){
  return EVENTS.filter(e => {
    if (pref && e.prefecture !== pref) return false;
    return inRange(ymd, e.start_date, e.end_date);
  });
}

function renderCalendar(){
  const y = currentMonth.getFullYear();
  const m = currentMonth.getMonth();

  const monthName = currentMonth.toLocaleDateString("es-ES", { year:"numeric", month:"long" });
  monthTitle.textContent = monthName;

  const pref = getSelectedPref();

  calendarGrid.innerHTML = "";
  ["L","M","X","J","V","S","D"].forEach((d)=>{
    const el = document.createElement("div");
    el.className = "dow";
    el.textContent = d;
    calendarGrid.appendChild(el);
  });

  const firstDay = new Date(y, m, 1);
  const jsDow = firstDay.getDay();
  const offset = (jsDow + 6) % 7;

  const daysInMonth = new Date(y, m+1, 0).getDate();

  for (let i=0;i<offset;i++){
    const blank = document.createElement("div");
    blank.className = "day";
    blank.setAttribute("aria-disabled","true");
    blank.innerHTML = `<div class="day-num"></div>`;
    calendarGrid.appendChild(blank);
  }

  for (let day=1; day<=daysInMonth; day++){
    const d = new Date(y, m, day);
    const ymd = fmtYMD(d);

    const todaysEvents = eventsOnDate(ymd, pref);
    const el = document.createElement("div");
    el.className = "day";
    el.dataset.ymd = ymd;

    const badges = [];
    if (todaysEvents.length){
      const tags = uniq(todaysEvents.flatMap(e => Array.isArray(e.tags) ? e.tags : [])).slice(0,2);
      for (const t of tags){
        badges.push(`<span class="badge">${escapeHtml(t)}</span>`);
      }
    }

    el.innerHTML = `
      <div class="day-num">${day}</div>
      <div class="badges">${badges.join("")}</div>
      <div class="count">
        ${todaysEvents.length ? `<span class="dot"></span><span>${todaysEvents.length}</span>` : `<span class="muted">—</span>`}
      </div>
    `;

    if (todaysEvents.length){
      el.addEventListener("click", () => openModalForDate(ymd, todaysEvents));
    }else{
      el.setAttribute("aria-disabled","true");
    }

    calendarGrid.appendChild(el);
  }

  renderMonthList();
  listSub.textContent = pref ? `${pref} · ${monthName}` : `Todas las áreas · ${monthName}`;
}

function renderMonthList(){
  const y = currentMonth.getFullYear();
  const m = currentMonth.getMonth();
  const pref = getSelectedPref();

  const daysInMonth = new Date(y, m+1, 0).getDate();
  const groups = [];
  for (let day=1; day<=daysInMonth; day++){
    const ymd = fmtYMD(new Date(y, m, day));
    const list = eventsOnDate(ymd, pref);
    if (list.length) groups.push({ ymd, list });
  }

  if (!groups.length){
    monthList.innerHTML = `<div class="muted">No hay eventos en este mes para el filtro actual.</div>`;
    return;
  }

  monthList.innerHTML = groups.map(g=>{
    const d = parseYMD(g.ymd);
    const label = d.toLocaleDateString("es-ES",{ weekday:"long", day:"2-digit", month:"short" });
    return `
      <div class="day-group">
        <div class="small">${label}</div>
        ${g.list.map(e => `
          <div class="event-row">
            <div>
              <div><strong>${escapeHtml(e.event_name_spanish)}</strong></div>
              <div class="small">${escapeHtml(e.prefecture)} · ${escapeHtml(minInfoLine(e))}</div>
            </div>
            <a href="${escapeAttr(e.detail_page)}?slug=${encodeURIComponent(e.event_slug)}">Detalles</a>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}

function minInfoLine(e){
  const crowd = safeText(e.crowd_level,"—");
  const time = safeText(e.approx_time_required,"—");
  const first = e.first_time_visitor_ok ? "OK para primera vez" : "Mejor con experiencia";
  return `Multitud: ${crowd} · Tiempo: ${time} · ${first}`;
}

function openModalForDate(ymd, list){
  const d = parseYMD(ymd);
  const dateLabel = d.toLocaleDateString("es-ES", { weekday:"long", year:"numeric", month:"long", day:"2-digit" });

  modalTitle.textContent = dateLabel;
  modalSub.textContent = `${list.length} evento(s)`;

  modalBody.innerHTML = list.map(e => `
    <div class="quick-card">
      <img src="${escapeAttr(e.image_url)}" alt="" loading="lazy" />
      <div>
        <div class="quick-title">${escapeHtml(e.event_name_spanish)}</div>
        <div class="quick-meta">
          <div><strong>Área:</strong> ${escapeHtml(e.prefecture)}</div>
          <div><strong>Acceso:</strong> ${escapeHtml(safeText(e.access))}</div>
          <div><strong>Periodo:</strong> ${fmtPeriod(e)}</div>
        </div>
        <div class="quick-actions">
          <a class="btn" href="${escapeAttr(e.detail_page)}?slug=${encodeURIComponent(e.event_slug)}">Ver detalles</a>
          <a class="btn btn-ghost" target="_blank" rel="noreferrer" href="${escapeAttr(e.google_maps_link)}">Maps</a>
        </div>
      </div>
    </div>
  `).join("");

  modalBackdrop.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal(){
  modalBackdrop.hidden = true;
  document.body.style.overflow = "";
}

function fmtPeriod(e){
  const approx = e.is_date_estimate ? "≈ " : "";
  if (e.start_date === e.end_date) return `${approx}${escapeHtml(e.start_date)}`;
  return `${approx}${escapeHtml(e.start_date)} → ${escapeHtml(e.end_date)}`;
}

function escapeHtml(str){
  return String(str ?? "").replace(/[&<>"']/g,(m)=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[m]));
}
function escapeAttr(str){ return escapeHtml(str).replace(/"/g,"&quot;"); }

prevMonthBtn.addEventListener("click", ()=>{
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth()-1, 1);
  renderCalendar();
});
nextMonthBtn.addEventListener("click", ()=>{
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth()+1, 1);
  renderCalendar();
});
prefSelect.addEventListener("change", ()=> renderCalendar());

// --- Modal close handlers (super robust) ---

// モーダル内クリックが背面に抜けないようにする（閉じた直後に再オープンを防ぐ）
const modalEl = modalBackdrop.querySelector(".modal");
if (modalEl) {
  modalEl.addEventListener("click", (e) => e.stopPropagation());
  modalEl.addEventListener("mousedown", (e) => e.stopPropagation());
}

// ×ボタン：イベントが背面へ伝わらないようにする
modalClose.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  closeModalSafely();
});

// 背景クリックで閉じる（背景だけ）
modalBackdrop.addEventListener("click", (e) => {
  if (e.target === modalBackdrop) closeModalSafely();
});

// ESCで閉じる（1回だけ）
document.addEventListener("keydown", (e) => {
  if (!modalBackdrop.hidden && e.key === "Escape") closeModalSafely();
});

// 「閉じた瞬間に背面のクリックが発火」するのを防ぐため、1拍遅らせて閉じる
function closeModalSafely() {
  setTimeout(() => closeModal(), 0);
}

seasonCta.addEventListener("click", ()=>{
  alert("Próximo: búsqueda por temporada (tags).");
});

(async function init(){
  await loadEvents();
  if (!EVENTS.length) return;
  buildPrefOptions();
  renderCalendar();
})();
