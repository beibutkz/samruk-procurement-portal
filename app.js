// SPA router + view renderers. Prototype: state lives in localStorage, no real backend.

let STATE = loadState();
let route = { tab: "procurements", params: {} };

const CURRENT_MEMBER_ID = "member-1"; // mock: logged-in commission member

function t(key) {
  return (I18N[STATE.lang] && I18N[STATE.lang][key]) || I18N.ru[key] || key;
}

function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString(STATE.lang === "kz" ? "kk-KZ" : "ru-RU", { year: "numeric", month: "long", day: "numeric" });
}

function fmtNum(n) {
  if (n === null || n === undefined || n === "") return "—";
  return Number(n).toLocaleString("ru-RU");
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function persist() { saveState(STATE); }

function logAudit(action) {
  STATE.auditLog.unshift({ ts: new Date().toISOString(), actor: currentActorLabel(), action });
}

function currentActorLabel() {
  if (STATE.role === "supplier") {
    const s = STATE.suppliers.find((x) => x.id === STATE.currentSupplierId);
    return s ? s.name : t("role_supplier");
  }
  if (STATE.role === "commission") return t("role_commission") + " (" + CURRENT_MEMBER_ID + ")";
  return t("role_admin");
}

// ---------- weight scale color helper ----------
const PALETTE = ["#0b2e6b", "#2e7dd7", "#1c8a4b", "#b57a12", "#7c4fb0", "#c23636", "#0f9aa8"];

function weightScaleHtml(criteria) {
  const sum = criteria.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const segs = criteria
    .map((c, i) => {
      const w = Number(c.weight) || 0;
      if (w <= 0) return "";
      return `<div class="seg" style="flex:${w};background:${PALETTE[i % PALETTE.length]}" title="${escapeHtml(c.name)}: ${w}">${w >= 8 ? w : ""}</div>`;
    })
    .join("");
  const remainder = 100 - sum;
  const emptySeg = remainder > 0 ? `<div class="seg empty" style="flex:${remainder}">${remainder}</div>` : "";
  const legend = criteria
    .map((c, i) => `<div class="item"><span class="swatch" style="background:${PALETTE[i % PALETTE.length]}"></span>${escapeHtml(c.name)} — ${c.weight}</div>`)
    .join("");
  const sumClass = sum === 100 ? "weight-sum-ok" : "weight-sum-bad";
  return `
    <div class="weight-scale">${segs}${emptySeg}</div>
    <div class="weight-legend">${legend}</div>
    <p style="margin-top:8px;font-size:12.5px;">Сумма весов: <span class="${sumClass}">${sum} / 100</span></p>
  `;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- scoring engine ----------
function expertAverage(app, criterionId) {
  const scores = app.expertScores && app.expertScores[criterionId];
  if (!scores) return null;
  const vals = Object.values(scores).filter((v) => v !== null && v !== undefined && v !== "");
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + Number(b), 0) / vals.length;
}

// Returns { [criterionId]: score } and total, given all applications for a procurement (needed for min-based formulas)
function computeScores(procurement, applications) {
  const criteria = procurement.criteria;
  const formulaCriteria = criteria.filter((c) => c.type === "formula");
  const minByCriterion = {};
  formulaCriteria.forEach((c) => {
    const values = applications
      .map((a) => Number(a.values && a.values[c.id]))
      .filter((v) => !isNaN(v) && v > 0);
    minByCriterion[c.id] = values.length ? Math.min(...values) : null;
  });

  return applications.map((app) => {
    const perCriterion = {};
    let total = 0;
    criteria.forEach((c) => {
      let score = 0;
      if (c.type === "formula") {
        const val = Number(app.values && app.values[c.id]);
        const min = minByCriterion[c.id];
        if (min && val > 0) score = (min / val) * c.weight;
      } else {
        const avg = expertAverage(app, c.id);
        if (avg !== null) score = (avg / c.scale) * c.weight;
      }
      score = Math.round(score * 100) / 100;
      perCriterion[c.id] = score;
      total += score;
    });
    return { applicationId: app.id, perCriterion, total: Math.round(total * 100) / 100 };
  });
}

// ---------- routing ----------
function setRoute(tab, params = {}) {
  route = { tab, params };
  render();
}

function defaultTabForRole(role) {
  if (role === "supplier") return "procurements";
  if (role === "commission") return "criteria";
  return "admin";
}

function tabsForRole(role) {
  if (role === "supplier") return [["procurements", t("tab_procurements")], ["myApplications", t("tab_myApplications")]];
  if (role === "commission") return [["criteria", t("tab_criteria")], ["scoring", t("tab_scoring")], ["protocol", t("tab_protocol")]];
  return [["admin", t("tab_admin")], ["protocol", t("tab_protocol")], ["audit", t("tab_audit")]];
}

// ---------- render root ----------
function render() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderTopbar()}
    ${renderTabs()}
    <main>${renderView()}</main>
  `;
  bindGlobalEvents();
  bindViewEvents();
}

function renderTopbar() {
  return `
    <div class="topbar">
      <div class="brand">
        <span class="logo-dot"></span>
        <div>
          ${t("appName")}
          <small>${t("org")}</small>
        </div>
      </div>
      <div class="topbar-right">
        <div class="lang-toggle">
          <button data-lang="ru" class="${STATE.lang === "ru" ? "active" : ""}">RU</button>
          <button data-lang="kz" class="${STATE.lang === "kz" ? "active" : ""}">KZ</button>
        </div>
        <div class="role-badge role-switch">
          <select id="roleSelect">
            <option value="supplier" ${STATE.role === "supplier" ? "selected" : ""}>${t("role_supplier")}</option>
            <option value="commission" ${STATE.role === "commission" ? "selected" : ""}>${t("role_commission")}</option>
            <option value="admin" ${STATE.role === "admin" ? "selected" : ""}>${t("role_admin")}</option>
          </select>
        </div>
      </div>
    </div>
  `;
}

function renderTabs() {
  const tabs = tabsForRole(STATE.role);
  return `
    <div class="tabs">
      ${tabs.map(([key, label]) => `<button data-tab="${key}" class="${route.tab === key ? "active" : ""}">${label}</button>`).join("")}
    </div>
  `;
}

function renderView() {
  const known = tabsForRole(STATE.role).map((x) => x[0]);
  if (!known.includes(route.tab)) route.tab = defaultTabForRole(STATE.role);

  if (route.tab === "procurements") return route.params.view === "apply" ? renderApplyForm(route.params.id) : renderProcurementsList();
  if (route.tab === "myApplications") return renderMyApplications();
  if (route.tab === "criteria") return renderCriteriaConstructor(route.params.id);
  if (route.tab === "scoring") return renderScoring(route.params.id);
  if (route.tab === "protocol") return renderProtocol(route.params.id);
  if (route.tab === "admin") return renderAdmin();
  if (route.tab === "audit") return renderAudit();
  return "";
}

// ---------- SUPPLIER: procurements list ----------
function renderProcurementsList() {
  const published = STATE.procurements.filter((p) => p.status === "published");
  return `
    <h2>${t("activeProcurements")}</h2>
    <p class="muted">Список закупок, открытых для приёма заявок, с публичными условиями и весами критериев.</p>
    <div class="grid cols-2">
      ${published.map(procurementCard).join("") || `<div class="empty-state">Нет активных закупок</div>`}
    </div>
  `;
}

function procurementCard(p) {
  const myApp = STATE.applications.find((a) => a.procurementId === p.id && a.supplierId === STATE.currentSupplierId);
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3>${escapeHtml(p.title)}</h3>
          <p class="muted">${t("deadline")}: ${fmtDate(p.deadline)}</p>
        </div>
        <span class="badge badge-published">${t("status_published")}</span>
      </div>
      <p>${escapeHtml(p.description)}</p>
      <p class="muted" style="margin-bottom:6px;">${t("criteria")}:</p>
      ${weightScaleHtml(p.criteria)}
      <div style="margin-top:14px;display:flex;gap:8px;">
        ${myApp
          ? `<span class="badge badge-${myApp.status}">${t("status_" + myApp.status)}</span>`
          : `<button class="btn btn-primary" data-apply="${p.id}">${t("submitApplication")}</button>`}
      </div>
    </div>
  `;
}

// ---------- SUPPLIER: application form ----------
function renderApplyForm(procId) {
  const p = STATE.procurements.find((x) => x.id === procId);
  if (!p) return `<div class="empty-state">Закупка не найдена</div>`;
  const existing = STATE.applications.find((a) => a.procurementId === procId && a.supplierId === STATE.currentSupplierId);

  return `
    <button class="link-btn" data-back-procurements="1">&larr; Назад к списку закупок</button>
    <h2 style="margin-top:12px;">${escapeHtml(p.title)}</h2>
    <p class="muted">${t("viewCriteria")}</p>
    <div class="card">${weightScaleHtml(p.criteria)}</div>

    <div class="card">
      <h3>Форма заявки</h3>
      ${existing ? `<p class="muted">Заявка уже подана. Статус: <span class="badge badge-${existing.status}">${t("status_" + existing.status)}</span></p>` : ""}
      <form id="applyForm">
        ${p.criteria
          .map((c) => {
            const val = existing ? existing.values[c.id] : "";
            if (c.type === "formula") {
              return `
                <div class="field">
                  <label>${escapeHtml(c.name)} — ${escapeHtml(c.description)} (вес ${c.weight})</label>
                  <input type="number" name="${c.id}" value="${val ?? ""}" min="0" step="any" ${existing ? "disabled" : ""} required />
                </div>`;
            }
            return `
              <div class="field">
                <label>${escapeHtml(c.name)} — ${escapeHtml(c.description)} (вес ${c.weight}, экспертный критерий)</label>
                <div class="file-mock">Оценивается членами закупочной комиссии после подачи заявки</div>
              </div>`;
          })
          .join("")}
        <div class="field">
          <label>Подтверждающие документы</label>
          <div class="file-mock">Перетащите файлы сюда или нажмите для выбора (демо-режим, загрузка не выполняется)</div>
        </div>
        ${existing ? "" : `<button type="submit" class="btn btn-primary">${t("submitApplication")}</button>`}
      </form>
    </div>
  `;
}

// ---------- SUPPLIER: my applications ----------
function renderMyApplications() {
  const mine = STATE.applications.filter((a) => a.supplierId === STATE.currentSupplierId);
  return `
    <h2>${t("tab_myApplications")}</h2>
    ${
      mine.length
        ? `<table>
      <thead><tr><th>Закупка</th><th>Дата подачи</th><th>Статус</th></tr></thead>
      <tbody>
        ${mine
          .map((a) => {
            const p = STATE.procurements.find((x) => x.id === a.procurementId);
            return `<tr><td>${escapeHtml(p ? p.title : a.procurementId)}</td><td>${fmtDate(a.submittedAt)}</td><td><span class="badge badge-${a.status}">${t("status_" + a.status)}</span></td></tr>`;
          })
          .join("")}
      </tbody>
    </table>`
        : `<div class="empty-state">Заявки ещё не поданы</div>`
    }
  `;
}

// ---------- COMMISSION: criteria constructor ----------
function renderCriteriaConstructor(procId) {
  const procs = STATE.procurements;
  const active = procs.find((p) => p.id === procId) || procs[0];
  if (!active) return `<div class="empty-state">Нет закупок</div>`;

  const sum = active.criteria.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const canPublish = sum === 100 && active.criteria.length > 0;

  return `
    <h2>${t("tab_criteria")}</h2>
    <div class="field" style="max-width:420px;">
      <label>Закупка</label>
      <select id="procSelect">
        ${procs.map((p) => `<option value="${p.id}" ${p.id === active.id ? "selected" : ""}>${escapeHtml(p.title)} (${p.status === "published" ? t("status_published") : t("status_draft")})</option>`).join("")}
      </select>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Весовая шкала</h3>
          <p class="muted">Сумма весов критериев должна быть равна 100, прежде чем закупку можно опубликовать.</p>
        </div>
        <span class="badge badge-${active.status}">${active.status === "published" ? t("status_published") : t("status_draft")}</span>
      </div>
      ${weightScaleHtml(active.criteria)}
    </div>

    <div class="card">
      <h3>Критерии</h3>
      <div id="criteriaRows">
        ${active.criteria.map((c) => criterionRowHtml(c)).join("")}
      </div>
      <button class="btn btn-outline btn-sm" id="addCriterionBtn" type="button">+ Добавить критерий</button>
      <div style="margin-top:16px;display:flex;gap:10px;">
        <button class="btn btn-primary" id="saveCriteriaBtn" ${canPublish ? "" : "disabled"}>Сохранить и опубликовать</button>
        ${!canPublish ? `<span class="muted" style="align-self:center;">Сохранение недоступно, пока сумма весов ≠ 100 (сейчас: ${sum})</span>` : ""}
      </div>
    </div>
  `;
}

function criterionRowHtml(c) {
  return `
    <div class="criterion-row" data-crit-id="${c.id}">
      <div class="field" style="margin-bottom:0;">
        <label>Название</label>
        <input type="text" class="crit-name" value="${escapeHtml(c.name)}" />
      </div>
      <div class="field" style="margin-bottom:0;">
        <label>Описание</label>
        <input type="text" class="crit-desc" value="${escapeHtml(c.description || "")}" />
      </div>
      <div class="field" style="margin-bottom:0;">
        <label>Вес</label>
        <input type="number" class="crit-weight" value="${c.weight}" min="0" max="100" />
      </div>
      <div class="field" style="margin-bottom:0;">
        <label>Тип расчёта</label>
        <select class="crit-type">
          <option value="formula" ${c.type === "formula" ? "selected" : ""}>Формульный</option>
          <option value="expert" ${c.type === "expert" ? "selected" : ""}>Экспертный (0–10)</option>
        </select>
      </div>
      <button class="btn btn-danger btn-sm crit-remove" type="button" title="Удалить">✕</button>
    </div>
  `;
}

// ---------- COMMISSION: scoring ----------
function renderScoring(procId) {
  const procs = STATE.procurements.filter((p) => p.status === "published");
  const active = procs.find((p) => p.id === procId) || procs[0];
  if (!active) return `<div class="empty-state">Нет опубликованных закупок</div>`;
  const apps = STATE.applications.filter((a) => a.procurementId === active.id);
  const scored = computeScores(active, apps);

  return `
    <h2>${t("tab_scoring")}</h2>
    <div class="field" style="max-width:420px;">
      <label>Закупка</label>
      <select id="procSelectScoring">
        ${procs.map((p) => `<option value="${p.id}" ${p.id === active.id ? "selected" : ""}>${escapeHtml(p.title)}</option>`).join("")}
      </select>
    </div>

    <div class="card">
      <h3>Сравнительная таблица заявок</h3>
      <p class="muted">Формульные критерии рассчитываются автоматически. Для экспертных — введите оценку (0–10); при нескольких оценщиках баллы усредняются.</p>
      <div style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>Поставщик</th>
            ${active.criteria.map((c) => `<th>${escapeHtml(c.name)}<br/><span class="muted" style="text-transform:none;">вес ${c.weight}, ${c.type === "formula" ? "формула" : "эксперт"}</span></th>`).join("")}
            <th>Итог</th>
          </tr>
        </thead>
        <tbody>
          ${apps
            .map((a) => {
              const supplier = STATE.suppliers.find((s) => s.id === a.supplierId);
              const scoreRow = scored.find((s) => s.applicationId === a.id);
              return `
                <tr>
                  <td>${escapeHtml(supplier ? supplier.name : a.supplierId)}<br/><span class="badge badge-${a.status}">${t("status_" + a.status)}</span></td>
                  ${active.criteria
                    .map((c) => {
                      if (c.type === "formula") {
                        return `<td>${fmtNum(a.values[c.id])}<br/><span class="muted">балл: ${scoreRow.perCriterion[c.id]}</span></td>`;
                      }
                      const myScore = (a.expertScores[c.id] && a.expertScores[c.id][CURRENT_MEMBER_ID]) ?? "";
                      const avg = expertAverage(a, c.id);
                      return `<td>
                        <input type="number" min="0" max="${c.scale}" class="expert-score-input" data-app="${a.id}" data-crit="${c.id}" value="${myScore}" style="width:64px;display:inline-block;" />
                        <div class="muted">ср.: ${avg === null ? "—" : avg.toFixed(1)} · балл: ${scoreRow.perCriterion[c.id]}</div>
                      </td>`;
                    })
                    .join("")}
                  <td style="font-weight:700;">${scoreRow.total}</td>
                </tr>`;
            })
            .join("")}
        </tbody>
      </table>
      </div>
      ${apps.length === 0 ? `<div class="empty-state">Заявок по этой закупке пока нет</div>` : ""}
      <div style="margin-top:16px;">
        <button class="btn btn-primary" id="saveScoresBtn">Сохранить оценки</button>
        <button class="btn btn-outline" id="goProtocolBtn">Перейти к протоколу →</button>
      </div>
    </div>
  `;
}

// ---------- COMMISSION/ADMIN: protocol ----------
function renderProtocol(procId) {
  const procs = STATE.procurements.filter((p) => p.status === "published");
  const active = procs.find((p) => p.id === procId) || procs[0];
  if (!active) return `<div class="empty-state">Нет опубликованных закупок</div>`;
  const apps = STATE.applications.filter((a) => a.procurementId === active.id);
  const scored = computeScores(active, apps).sort((a, b) => b.total - a.total);
  const published = STATE.protocols[active.id];

  return `
    <h2>${t("tab_protocol")}</h2>
    <div class="field" style="max-width:420px;">
      <label>Закупка</label>
      <select id="procSelectProtocol">
        ${procs.map((p) => `<option value="${p.id}" ${p.id === active.id ? "selected" : ""}>${escapeHtml(p.title)}</option>`).join("")}
      </select>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Итоговый протокол — ${escapeHtml(active.title)}</h3>
          ${published ? `<p class="muted">Опубликован ${fmtDate(published.publishedAt)}. Протокол зафиксирован и неизменяем.</p>` : `<p class="muted">Черновик — можно пересчитать до публикации.</p>`}
        </div>
        <span class="badge ${published ? "badge-published" : "badge-draft"}">${published ? "Опубликован" : "Черновик"}</span>
      </div>

      <div style="overflow-x:auto;">
      <table>
        <thead>
          <tr><th>#</th><th>Поставщик</th>${active.criteria.map((c) => `<th>${escapeHtml(c.name)}</th>`).join("")}<th>Итоговый балл</th></tr>
        </thead>
        <tbody>
          ${(published ? published.rows : scored)
            .map((row, idx) => {
              const supplier = STATE.suppliers.find((s) => s.id === STATE.applications.find((a) => a.id === row.applicationId).supplierId);
              return `<tr class="${idx === 0 ? "winner-row" : ""}">
                <td>${idx + 1}${idx === 0 ? " 🏆" : ""}</td>
                <td>${escapeHtml(supplier ? supplier.name : "—")}</td>
                ${active.criteria.map((c) => `<td>${row.perCriterion[c.id]}</td>`).join("")}
                <td style="font-weight:700;">${row.total}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>
      </div>
      ${apps.length === 0 ? `<div class="empty-state">Нет данных для формирования протокола</div>` : ""}

      <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
        ${!published && STATE.role !== "supplier" ? `<button class="btn btn-primary" id="publishProtocolBtn">Опубликовать протокол</button>` : ""}
        <button class="btn btn-outline" id="exportCsvBtn">Экспорт в CSV/Excel</button>
        <button class="btn btn-outline" id="exportPdfBtn">Экспорт в PDF (печать)</button>
      </div>
    </div>
  `;
}

// ---------- ADMIN ----------
function renderAdmin() {
  return `
    <h2>${t("tab_admin")}</h2>
    <div class="card">
      <div class="card-header">
        <h3>Все закупки</h3>
        <button class="btn btn-primary btn-sm" id="newProcBtn">+ Новая закупка</button>
      </div>
      <table>
        <thead><tr><th>Название</th><th>${t("deadline")}</th><th>Статус</th><th>Критериев</th><th></th></tr></thead>
        <tbody>
          ${STATE.procurements
            .map(
              (p) => `<tr>
                <td>${escapeHtml(p.title)}</td>
                <td>${fmtDate(p.deadline)}</td>
                <td><span class="badge badge-${p.status === "published" ? "published" : "draft"}">${p.status === "published" ? t("status_published") : t("status_draft")}</span></td>
                <td>${p.criteria.length}</td>
                <td><button class="link-btn" data-edit-criteria="${p.id}">Редактировать критерии</button></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ---------- AUDIT ----------
function renderAudit() {
  return `
    <h2>${t("tab_audit")}</h2>
    <div class="card">
      ${STATE.auditLog
        .map((e) => `<div class="audit-item"><div class="ts">${new Date(e.ts).toLocaleString("ru-RU")}</div><div><strong>${escapeHtml(e.actor)}</strong> — ${escapeHtml(e.action)}</div></div>`)
        .join("") || `<div class="empty-state">Записей нет</div>`}
    </div>
  `;
}

// ---------- events ----------
function bindGlobalEvents() {
  document.querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      STATE.lang = btn.dataset.lang;
      persist();
      render();
    });
  });

  const roleSelect = document.getElementById("roleSelect");
  if (roleSelect) {
    roleSelect.addEventListener("change", (e) => {
      STATE.role = e.target.value;
      persist();
      setRoute(defaultTabForRole(STATE.role));
    });
  }

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setRoute(btn.dataset.tab));
  });
}

function bindViewEvents() {
  // Procurements list -> apply
  document.querySelectorAll("[data-apply]").forEach((btn) => {
    btn.addEventListener("click", () => setRoute("procurements", { view: "apply", id: btn.dataset.apply }));
  });
  const backBtn = document.querySelector("[data-back-procurements]");
  if (backBtn) backBtn.addEventListener("click", () => setRoute("procurements"));

  const applyForm = document.getElementById("applyForm");
  if (applyForm) {
    applyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const procId = route.params.id;
      const p = STATE.procurements.find((x) => x.id === procId);
      const values = {};
      p.criteria.forEach((c) => {
        if (c.type === "formula") {
          const input = applyForm.querySelector(`[name="${c.id}"]`);
          values[c.id] = input ? Number(input.value) : null;
        }
      });
      const newApp = {
        id: "app-" + Date.now(),
        procurementId: procId,
        supplierId: STATE.currentSupplierId,
        status: "pending",
        values,
        expertScores: {},
        submittedAt: new Date().toISOString(),
      };
      STATE.applications.push(newApp);
      logAudit(`Подана заявка на закупку «${p.title}»`);
      persist();
      toast("Заявка успешно подана");
      setRoute("procurements", { view: "apply", id: procId });
    });
  }

  // Criteria constructor
  const procSelect = document.getElementById("procSelect");
  if (procSelect) procSelect.addEventListener("change", (e) => setRoute("criteria", { id: e.target.value }));

  const addCritBtn = document.getElementById("addCriterionBtn");
  if (addCritBtn) {
    addCritBtn.addEventListener("click", () => {
      const p = currentCriteriaProc();
      p.criteria.push({ id: "c" + Date.now(), name: "Новый критерий", description: "", weight: 0, type: "expert", formula: null, scale: 10 });
      persist();
      render();
    });
  }

  document.querySelectorAll(".crit-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = currentCriteriaProc();
      const id = btn.closest(".criterion-row").dataset.critId;
      p.criteria = p.criteria.filter((c) => c.id !== id);
      persist();
      render();
    });
  });

  document.querySelectorAll(".criterion-row").forEach((rowEl) => {
    const p = currentCriteriaProc();
    const c = p.criteria.find((x) => x.id === rowEl.dataset.critId);
    if (!c) return;
    rowEl.querySelector(".crit-name").addEventListener("input", (e) => { c.name = e.target.value; persist(); });
    rowEl.querySelector(".crit-desc").addEventListener("input", (e) => { c.description = e.target.value; persist(); });
    rowEl.querySelector(".crit-weight").addEventListener("input", (e) => { c.weight = Number(e.target.value) || 0; persist(); refreshWeightScaleOnly(p); });
    rowEl.querySelector(".crit-type").addEventListener("change", (e) => {
      c.type = e.target.value;
      c.formula = c.type === "formula" ? "min_over_value" : null;
      c.scale = c.type === "expert" ? 10 : null;
      persist();
    });
  });

  const saveCriteriaBtn = document.getElementById("saveCriteriaBtn");
  if (saveCriteriaBtn) {
    saveCriteriaBtn.addEventListener("click", () => {
      const p = currentCriteriaProc();
      p.status = "published";
      logAudit(`Сохранены и опубликованы критерии закупки «${p.title}»`);
      persist();
      toast("Критерии сохранены, закупка опубликована");
      render();
    });
  }

  // Scoring
  const procSelectScoring = document.getElementById("procSelectScoring");
  if (procSelectScoring) procSelectScoring.addEventListener("change", (e) => setRoute("scoring", { id: e.target.value }));

  document.querySelectorAll(".expert-score-input").forEach((input) => {
    input.addEventListener("input", (e) => {
      const appId = e.target.dataset.app;
      const critId = e.target.dataset.crit;
      const app = STATE.applications.find((a) => a.id === appId);
      if (!app.expertScores[critId]) app.expertScores[critId] = {};
      const v = e.target.value === "" ? null : Number(e.target.value);
      if (v === null) delete app.expertScores[critId][CURRENT_MEMBER_ID];
      else app.expertScores[critId][CURRENT_MEMBER_ID] = v;
    });
  });

  const saveScoresBtn = document.getElementById("saveScoresBtn");
  if (saveScoresBtn) {
    saveScoresBtn.addEventListener("click", () => {
      logAudit("Сохранены экспертные оценки");
      persist();
      toast("Оценки сохранены");
      render();
    });
  }
  const goProtocolBtn = document.getElementById("goProtocolBtn");
  if (goProtocolBtn) goProtocolBtn.addEventListener("click", () => setRoute("protocol", { id: route.params.id }));

  // Protocol
  const procSelectProtocol = document.getElementById("procSelectProtocol");
  if (procSelectProtocol) procSelectProtocol.addEventListener("change", (e) => setRoute("protocol", { id: e.target.value }));

  const publishBtn = document.getElementById("publishProtocolBtn");
  if (publishBtn) {
    publishBtn.addEventListener("click", () => {
      const procs = STATE.procurements.filter((p) => p.status === "published");
      const active = procs.find((p) => p.id === route.params.id) || procs[0];
      const apps = STATE.applications.filter((a) => a.procurementId === active.id);
      const scored = computeScores(active, apps).sort((a, b) => b.total - a.total);
      STATE.protocols[active.id] = { publishedAt: new Date().toISOString(), rows: scored };
      logAudit(`Опубликован итоговый протокол по закупке «${active.title}»`);
      persist();
      toast("Протокол опубликован и зафиксирован");
      render();
    });
  }

  const exportCsvBtn = document.getElementById("exportCsvBtn");
  if (exportCsvBtn) exportCsvBtn.addEventListener("click", () => exportProtocolCsv());
  const exportPdfBtn = document.getElementById("exportPdfBtn");
  if (exportPdfBtn) exportPdfBtn.addEventListener("click", () => window.print());

  // Admin
  const newProcBtn = document.getElementById("newProcBtn");
  if (newProcBtn) {
    newProcBtn.addEventListener("click", () => {
      const id = "proc-" + Date.now();
      STATE.procurements.push({ id, title: "Новая закупка", status: "draft", deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), description: "", criteria: [] });
      logAudit("Создана новая закупка (черновик)");
      persist();
      setRoute("criteria", { id });
    });
  }
  document.querySelectorAll("[data-edit-criteria]").forEach((btn) => {
    btn.addEventListener("click", () => {
      STATE.role = "commission";
      persist();
      setRoute("criteria", { id: btn.dataset.editCriteria });
    });
  });
}

function currentCriteriaProc() {
  const id = route.params.id || STATE.procurements[0].id;
  return STATE.procurements.find((p) => p.id === id);
}

function refreshWeightScaleOnly(p) {
  // Lightweight re-render to keep focus stable while typing weight would be nicer with partial DOM update,
  // but for this prototype a full re-render is acceptable and simplest.
  render();
}

function exportProtocolCsv() {
  const procs = STATE.procurements.filter((p) => p.status === "published");
  const active = procs.find((p) => p.id === route.params.id) || procs[0];
  const apps = STATE.applications.filter((a) => a.procurementId === active.id);
  const scored = computeScores(active, apps).sort((a, b) => b.total - a.total);
  const header = ["#", "Поставщик", ...active.criteria.map((c) => c.name), "Итоговый балл"];
  const lines = [header.join(";")];
  scored.forEach((row, idx) => {
    const supplier = STATE.suppliers.find((s) => s.id === STATE.applications.find((a) => a.id === row.applicationId).supplierId);
    const line = [idx + 1, supplier ? supplier.name : "—", ...active.criteria.map((c) => row.perCriterion[c.id]), row.total];
    lines.push(line.join(";"));
  });
  const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `protocol-${active.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- init ----------
setRoute(defaultTabForRole(STATE.role));
