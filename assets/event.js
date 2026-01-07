const DATA_URL = "./data/events.json";
const $ = (s) => document.querySelector(s);

const qs = new URLSearchParams(location.search);
const slug = qs.get("slug");

function safeText(v, fallback="—"){
  if (v === null || v === undefined) return fallback;
  const s = String(v).trim();
  return s ? s : fallback;
}
function escapeHtml(str){
  return String(str ?? "").replace(/[&<>"']/g,(m)=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[m]));
}
function escapeAttr(str){ return escapeHtml(str).replace(/"/g,"&quot;"); }

function fmtPeriod(e){
  const approx = e.is_date_estimate ? "≈ " : "";
  if (e.start_date === e.end_date) return `${approx}${e.start_date}`;
  return `${approx}${e.start_date} → ${e.end_date}`;
}

async function load(){
  const res = await fetch(DATA_URL, { cache:"no-store" });
  const json = await res.json();
  const events = Array.isArray(json) ? json : (json.events || []);
  const e = events.find(x => x.event_slug === slug) || null;

  if (!e){
    $("main").innerHTML = `<div class="container"><div class="card">
      <h1>No encontrado</h1>
      <p class="muted">No se encontró el evento. Revisa el parámetro <code>slug</code>.</p>
      <a class="btn" href="./index.html">Volver</a>
    </div></div>`;
    return;
  }

  document.title = `${e.event_name_spanish} | Japan Real Trip`;

  $("#eventTitle").textContent = e.event_name_spanish;
  $("#eventMeta").textContent = `${e.prefecture} · ${fmtPeriod(e)} · Multitud: ${safeText(e.crowd_level)} · Tiempo: ${safeText(e.approx_time_required)}`;

  $("#eventHeroImg").src = e.image_url;
  $("#eventHeroCap").textContent = `Licencia: ${safeText(e.license_type)} · Fuente: ${safeText(e.image_source_page)}`;

  $("#eventDesc").textContent = safeText(e.event_description_es);
  $("#eventWhy").textContent = safeText(e.why_good_for_foreigners_es);

  const warnings = Array.isArray(e.warnings_es) ? e.warnings_es.filter(Boolean) : [];
  if (warnings.length){
    $("#warningsWrap").hidden = false;
    $("#warningsList").innerHTML = warnings.map(w=>`<li>${escapeHtml(w)}</li>`).join("");
  }

  const info = [];
  info.push(["Periodo", fmtPeriod(e)]);
  info.push(["Área", safeText(e.prefecture)]);
  info.push(["Acceso", safeText(e.access)]);
  info.push(["Primera vez", e.first_time_visitor_ok ? "Sí (recomendado)" : "Puede ser difícil"]);
  info.push(["Coordenadas", `${safeText(e.lat)} , ${safeText(e.lng)}`]);

  if (e.nearest_station){
    const st = e.nearest_station;
    info.push(["Estación cercana", `${safeText(st.name)} (${safeText(st.line)}) · Salida: ${safeText(st.exit)} · ${safeText(st.walk_minutes)} min`]);
  }

  $("#infoGrid").innerHTML = info.map(([k,v])=>`
    <div class="info-item">
      <div class="info-k">${escapeHtml(k)}</div>
      <div class="info-v">${escapeHtml(v)}</div>
    </div>
  `).join("");

  $("#mapsLink").href = e.google_maps_link;
  $("#mapNote").textContent = "Usa el enlace para abrir Google Maps.";

  const official = Array.isArray(e.official_links) ? e.official_links : [];
  const rel = Array.isArray(e.reliability_source_urls) ? e.reliability_source_urls : [];
  const mergedLinks = [
    ...official,
    ...rel.map((u, i)=>({ label: `Fuente verificada ${i+1}`, url:u, type:"reliability" }))
  ].filter(x=>x && x.url);

  if (mergedLinks.length){
    $("#officialWrap").hidden = false;
    $("#officialList").innerHTML = mergedLinks.map(l=>`
      <li>
        <a target="_blank" rel="noreferrer" href="${escapeAttr(l.url)}">
          ${escapeHtml(l.label || l.url)}
        </a>
        <span class="muted"> (${escapeHtml(l.type || "link")})</span>
      </li>
    `).join("");
  }

  const imgs = [];
  imgs.push({
    url: e.image_url,
    note: `Principal · ${safeText(e.license_type)}`
  });

  const g1 = Array.isArray(e.gallery_images) ? e.gallery_images : [];
  const g2 = Array.isArray(e.gemini_extra_images) ? e.gemini_extra_images : [];
  [...g1, ...g2].forEach(x=>{
    if (x && x.url) imgs.push({ url:x.url, note: x.note || x.license_type || "" });
  });

  $("#gallery").innerHTML = imgs.map((im, idx)=>`
    <img data-idx="${idx}" src="${escapeAttr(im.url)}" alt="" loading="lazy" title="${escapeAttr(im.note || "")}" />
  `).join("");

  const lightbox = $("#lightbox");
  const lightboxImg = $("#lightboxImg");
  const closeBtn = $("#lightboxClose");

  $("#gallery").addEventListener("click", (ev)=>{
    const img = ev.target.closest("img");
    if(!img) return;
    const i = Number(img.dataset.idx);
    lightboxImg.src = imgs[i].url;
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  });
  function close(){
    lightbox.hidden = true;
    lightboxImg.src = "";
    document.body.style.overflow = "";
  }
  closeBtn.addEventListener("click", close);
  lightbox.addEventListener("click", (ev)=>{ if(ev.target === lightbox) close(); });
  document.addEventListener("keydown", (ev)=>{ if(!lightbox.hidden && ev.key==="Escape") close(); });

  $("#verifyNote").textContent =
    `Última verificación: ${safeText(e.last_verified_date)} · Fuente: ${safeText(e.reliability_source)}.`;
}

load().catch(err=>{
  console.error(err);
});
