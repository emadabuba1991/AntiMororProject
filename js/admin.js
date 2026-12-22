// ======================================================
// ADMIN SYSTEM — الموافقة على البلاغات وتعميمها حسب القطاع
// ======================================================
const ADMIN_SESSION_KEY = "trafficHqAdminSession";
const ADMIN_REPORTS_KEY = "trafficAdminReports";
const HQ_COMMANDS_KEY = "trafficHqCommands";
const THEME_STORAGE_KEY = "trafficViolationsTheme";

const AVAILABLE_SECTORS = [
    "الامانة",
    "صنعاء",
    "عدن",
    "تعز",
    "حضرموت",
    "الحديدة",
    "إب",
    "مأرب"
];

const THEME_NAMES = {
    default: "الافتراضي",
    midnight: "الليلي الملكي",
    emerald: "الزمردي",
    light: "النهاري الفاتح"
};

let activeInboxTab = "reports";
let dispatchFilter = "all";
let pendingApprovalReportId = null;
let toastTimer = null;

function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    const msg = document.getElementById("toast-message");
    if (!toast || !msg) return;

    msg.textContent = message;
    toast.classList.remove("success", "error", "note");
    toast.classList.add(type, "show");
    toast.classList.remove("hidden");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.classList.add("hidden"), 250);
    }, 2800);
}

const showMessage = (m) => showToast(m, "success");
const showError = (m) => showToast(m, "error");

function navigateAdmin(page) {
    document.querySelectorAll(".nav-item").forEach((el) => {
        el.classList.toggle("active", el.dataset.page === page);
    });
    document.querySelectorAll(".page-section").forEach((sec) => {
        sec.classList.remove("active");
    });
    document.getElementById(`page-${page}`)?.classList.add("active");

    const nav = document.getElementById("bottomNav");
    nav?.classList.toggle("nav-hidden", page === "admin-login" || page === "admin-details");

    if (page === "inbox") renderInbox();
    if (page === "dispatch") renderAdminCommands();
}

document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
        if (btn.dataset.page) navigateAdmin(btn.dataset.page);
    });
});

// ---------------- Session ----------------
function toggleAdminPassword() {
    const inp = document.getElementById("adminPassInput");
    const icon = document.getElementById("adminPassIcon");
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    icon?.classList.toggle("fa-eye", !show);
    icon?.classList.toggle("fa-eye-slash", show);
}

function handleAdminLogin(e) {
    e.preventDefault();
    const idEl = document.getElementById("adminIdInput");
    const passEl = document.getElementById("adminPassInput");
    const deptEl = document.getElementById("adminDeptSelect");
    const remEl = document.getElementById("adminRememberCheck");

    const adminId = idEl?.value.trim() || "";
    const password = passEl?.value.trim() || "";
    const department = deptEl?.value || "غرفة العمليات المركزية";

    idEl?.classList.remove("input-error");
    passEl?.classList.remove("input-error");

    if (!adminId) {
        idEl?.classList.add("input-error");
        idEl?.focus();
        showError("أدخل الرقم الوظيفي الإداري");
        return;
    }
    if (password.length < 4) {
        passEl?.classList.add("input-error");
        passEl?.focus();
        showError("أدخل رمز دخول صحيح (4 خانات على الأقل)");
        return;
    }

    const session = { adminId, department, role: "hq_admin", loggedInAt: new Date().toISOString() };
    const storage = remEl?.checked ? localStorage : sessionStorage;
    storage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));

    syncAdminSessionUI(session);
    showMessage(`تم الدخول إلى ${department}`);
    navigateAdmin("inbox");
}

function loadAdminSession() {
    try {
        const raw = localStorage.getItem(ADMIN_SESSION_KEY) || sessionStorage.getItem(ADMIN_SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function syncAdminSessionUI(session) {
    document.getElementById("sessionAdminId").textContent = session?.adminId || "—";
    document.getElementById("sessionAdminDept").textContent = session?.department || "—";
}

function logoutAdmin() {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    syncAdminSessionUI(null);
    showMessage("تم تسجيل الخروج من الحساب الإداري");
    navigateAdmin("admin-login");
}

// ---------------- Sector Selection Modal ----------------
function openSectorModal(reportId) {
    const reports = Core.Repo.list(ADMIN_REPORTS_KEY);
    const report = reports.find((r) => r.id === reportId);
    if (!report) {
        showError("تعذر العثور على البلاغ");
        return;
    }
    if (report.adminApproved) {
        showMessage("تمت الموافقة على هذا البلاغ وتعميمه مسبقاً");
        return;
    }

    pendingApprovalReportId = reportId;
    const modal = document.getElementById("sectorSelectModal");
    const subtitle = document.getElementById("sectorModalSubtitle");
    const grid = document.getElementById("sectorCheckboxesGrid");
    if (!modal || !grid) return;

    if (subtitle) {
        subtitle.textContent = `اختر القطاعات المستلمة لتعميم البلاغ (${report.plate}):`;
    }

    const E = Core.esc;
    grid.innerHTML = AVAILABLE_SECTORS.map((sec) => `
        <label class="login-remember-pill" style="justify-content:flex-start; height:34px; width:100%;">
            <input type="checkbox" name="targetSectorOption" value="${E(sec)}">
            <span>${E(sec)}</span>
        </label>
    `).join("");

    modal.classList.remove("hidden");
}

function closeSectorModal() {
    pendingApprovalReportId = null;
    document.getElementById("sectorSelectModal")?.classList.add("hidden");
}

function toggleAllSectors(checked) {
    document.querySelectorAll('input[name="targetSectorOption"]').forEach((cb) => {
        cb.checked = checked;
    });
}

function confirmSectorBroadcast() {
    if (!pendingApprovalReportId) return;

    const selectedSectors = [...document.querySelectorAll('input[name="targetSectorOption"]:checked')]
        .map((cb) => cb.value);

    if (selectedSectors.length === 0) {
        showError("اختر قطاعاً واحداً على الأقل لإرسال التعميم");
        return;
    }

    const reportId = pendingApprovalReportId;
    closeSectorModal();
    approveAndBroadcastReport(reportId, selectedSectors);
}

// ---------------- Commands (صفحة التحكم في النظام الميداني) ----------------
function getCommands() {
    return Core.Repo.list(HQ_COMMANDS_KEY);
}

function saveCommands(list) {
    Core.Repo.set(HQ_COMMANDS_KEY, list);
}

function setDispatchFilter(filter) {
    dispatchFilter = filter;
    document.querySelectorAll("[data-dispatch-filter]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.dispatchFilter === filter);
    });
    renderAdminCommands();
}

function renderAdminCommands() {
    const listEl = document.getElementById("adminCommandsList");
    const badgeEl = document.getElementById("dispatchActiveBadge");
    if (!listEl) return;

    const E = Core.esc;
    const all = getCommands();
    const broadcastCount = all.filter((c) => c.fromApprovedReport).length;
    if (badgeEl) badgeEl.textContent = `${broadcastCount} معمّم`;

    let items = [...all];
    if (dispatchFilter === "pending") items = items.filter((c) => !c.completed);
    if (dispatchFilter === "completed") items = items.filter((c) => c.completed);

    listEl.innerHTML = "";
    if (!items.length) {
        listEl.innerHTML = `<div class="hq-empty"><i class="fas fa-broadcast-tower fa-2x"></i><p>لا توجد تعميمات في هذا القسم حالياً</p></div>`;
        return;
    }

    items.forEach((cmd) => {
        const badgeClass = cmd.priority === "urgent" ? "badge-urgent" : (cmd.priority === "warning" ? "badge-warning" : "badge-normal");
        const sectorsLabel = Array.isArray(cmd.targetSectors) && cmd.targetSectors.length > 0
            ? cmd.targetSectors.join("، ")
            : "جميع القطاعات";

        const statusHtml = cmd.completed
            ? `<span class="hq-status-done"><i class="fas fa-check-double"></i> منفّذ من الميدان</span>`
            : (cmd.acknowledged
                ? `<span class="hq-status-done" style="color:var(--accent);"><i class="fas fa-eye"></i> مستلم ميدانياً</span>`
                : `<span class="hq-cmd-time">بانتظار استلام القطاع</span>`);

        const card = document.createElement("div");
        card.className = `hq-cmd-card priority-${E(cmd.priority)} ${cmd.completed ? "is-completed" : ""}`;
        card.innerHTML = `
            <div class="hq-cmd-top">
                <span class="hq-priority-badge ${badgeClass}">${E(cmd.priorityLabel || "تعميم بلاغ")}</span>
                <span class="hq-cmd-time"><i class="far fa-clock"></i> ${E(cmd.time)}</span>
            </div>
            <h4 class="hq-cmd-title">${E(cmd.title)}</h4>
            <p class="hq-cmd-body">${E(cmd.body)}</p>
            <div class="hq-cmd-footer" style="flex-wrap:wrap; gap:4px;">
                <span class="hq-cmd-sender"><i class="fas fa-map-marker-alt"></i> القطاعات: ${E(sectorsLabel)}</span>
                ${statusHtml}
            </div>
        `;
        listEl.appendChild(card);
    });
}

// ---------------- Approve & Broadcast Report to Selected Sectors ----------------
function approveAndBroadcastReport(reportId, targetSectors) {
    const reports = Core.Repo.list(ADMIN_REPORTS_KEY);
    const report = reports.find((r) => r.id === reportId);
    if (!report) {
        showError("تعذر العثور على البلاغ");
        return;
    }

    const session = loadAdminSession();
    const senderName = session?.department || "الإدارة العامة للمرور";
    const nowTime = new Date().toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" });

    // 1) تحديث حالة البلاغ والقطاعات المعتمد لها
    report.adminApproved = true;
    report.targetSectors = targetSectors;
    report.approvedAt = new Date().toISOString();
    report.approvedBy = senderName;
    Core.Repo.set(ADMIN_REPORTS_KEY, reports);

    // 2) إضافة البلاغ كأمر/تعميم موجه فقط للقطاعات المحددة
    const vehicleMeta = [
        report.vehicleName ? `المركبة: ${report.vehicleName}` : "",
        report.vehicleColor ? `اللون: ${report.vehicleColor}` : "",
        report.vehicleModel ? `الموديل: ${report.vehicleModel}` : ""
    ].filter(Boolean).join(" — ");

    const detailsText = [
        `تعميم إداري بشأن بلاغ (${report.reportCode}) على المركبة ذات اللوحة (${report.plate}) — نوع اللوحة: (${report.plateType}).`,
        vehicleMeta ? `${vehicleMeta}.` : "",
        report.description ? `تفاصيل البلاغ: ${report.description}` : ""
    ].filter(Boolean).join(" ");

    const commands = getCommands();
    const broadcastId = "cmd-rep-" + report.id;
    if (!commands.some((c) => c.id === broadcastId)) {
        commands.unshift({
            id: broadcastId,
            sourceReportId: report.id,
            fromApprovedReport: true,
            targetSectors: targetSectors,
            priority: "urgent",
            priorityLabel: "تعميم بلاغ معتمد",
            title: `بلاغ معتمد: ${report.reportCode} | لوحة (${report.plate})`,
            body: detailsText,
            sender: senderName,
            time: `الآن (${nowTime})`,
            acknowledged: false,
            completed: false
        });
        saveCommands(commands);
    }

    renderInbox();
    renderAdminCommands();

    const detailsPageActive = document.getElementById("page-admin-details")?.classList.contains("active");
    if (detailsPageActive) {
        openAdminDetails("report", report.id);
    }

    showMessage(`تم تعميم البلاغ (${report.plate}) لقطاعات: ${targetSectors.join("، ")}`);
}

// ---------------- Inbox Rendering ----------------
function switchInboxTab(tab) {
    activeInboxTab = tab === "violations" ? "violations" : "reports";
    document.getElementById("tabInboxReports")?.classList.toggle("active", activeInboxTab === "reports");
    document.getElementById("tabInboxViolations")?.classList.toggle("active", activeInboxTab === "violations");
    document.getElementById("viewInboxReports")?.classList.toggle("active", activeInboxTab === "reports");
    document.getElementById("viewInboxViolations")?.classList.toggle("active", activeInboxTab === "violations");
    renderInbox();
}

function refreshAdminInbox() {
    renderInbox();
    renderAdminCommands();
    showMessage("تم تحديث قائمة البلاغات والتعاميم");
}

function openAdminDetails(type, id) {
    const E = Core.esc;
    const grid = document.getElementById("admDetailGrid");
    const actions = document.getElementById("admDetailActions");
    const plateEl = document.getElementById("admDetailPlate");
    const statusEl = document.getElementById("admDetailStatus");
    const headerTitle = document.getElementById("detailHeaderTitle");
    if (!grid || !actions || !plateEl || !statusEl) return;

    actions.innerHTML = "";

    if (type === "report") {
        const rep = Core.Repo.list(ADMIN_REPORTS_KEY).find((r) => r.id === id);
        if (!rep) return;

        const sectorsText = Array.isArray(rep.targetSectors) && rep.targetSectors.length
            ? rep.targetSectors.join("، ")
            : "لم يُحدد بعد";

        headerTitle.textContent = "تفاصيل البلاغ والموافقة";
        plateEl.textContent = rep.plate || "—";
        statusEl.textContent = rep.adminApproved ? "موافق ومعمّم" : "بانتظار الموافقة";
        statusEl.classList.toggle("expired", !rep.adminApproved);

        grid.innerHTML = `
            <div class="detail-item"><span class="detail-label">نوع البلاغ</span><span class="detail-value">${E(rep.reportCode)}</span></div>
            <div class="detail-item"><span class="detail-label">نوع اللوحة</span><span class="detail-value">${E(rep.plateType)}</span></div>
            <div class="detail-item"><span class="detail-label">اسم المركبة</span><span class="detail-value">${E(rep.vehicleName || "—")}</span></div>
            <div class="detail-item"><span class="detail-label">لون / موديل</span><span class="detail-value">${E(rep.vehicleColor || "—")} / ${E(rep.vehicleModel || "—")}</span></div>
            <div class="detail-item detail-item-full"><span class="detail-label">القطاعات المستهدفة</span><span class="detail-value">${E(sectorsText)}</span></div>
            <div class="detail-item detail-item-full"><span class="detail-label">وصف البلاغ</span><span class="detail-value detail-multiline-val">${E(rep.description || "لا يوجد وصف إضافي")}</span></div>
        `;

        const approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "detail-btn edit";
        approveBtn.disabled = !!rep.adminApproved;
        approveBtn.innerHTML = rep.adminApproved
            ? '<i class="fas fa-check-double"></i><span>تم التعميم للقطاعات المحددة</span>'
            : '<i class="fas fa-check-circle"></i><span>موافقة وتحديد القطاعات</span>';
        approveBtn.onclick = () => openSectorModal(rep.id);
        actions.appendChild(approveBtn);
    } else {
        const v = Core.Repo.list("violations").find((x) => x.id === id);
        if (!v) return;

        headerTitle.textContent = "تفاصيل المخالفة";
        plateEl.textContent = v.plate || "—";
        statusEl.textContent = v.status === "Cancelled" ? "ملغاة" : "مسجلة";
        grid.innerHTML = `
            <div class="detail-item"><span class="detail-label">نوع المخالفة</span><span class="detail-value">${E(v.violation)}</span></div>
            <div class="detail-item"><span class="detail-label">نوع اللوحة</span><span class="detail-value">${E(v.plateType)}</span></div>
            <div class="detail-item"><span class="detail-label">المركبة</span><span class="detail-value">${v.vehicle === "bikes" ? "دراجة نارية" : "سيارة"}</span></div>
            <div class="detail-item"><span class="detail-label">الحالة</span><span class="detail-value">${E(v.status)}</span></div>
        `;
    }

    navigateAdmin("admin-details");
}

function renderInbox() {
    const E = Core.esc;
    const reports = Core.Repo.list(ADMIN_REPORTS_KEY)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const violations = Core.Repo.list("violations")
        .filter((v) => v.status !== "Cancelled")
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const approvedCount = reports.filter((r) => r.adminApproved).length;
    document.getElementById("adminReportsCount").textContent = String(reports.length);
    document.getElementById("adminViolationsCount").textContent = String(violations.length);
    document.getElementById("reportsApprovedBadge").textContent = `${approvedCount} معمّم`;
    document.getElementById("violationsTotalBadge").textContent = `${violations.length} مخالفة`;

    const rList = document.getElementById("adminReportsList");
    if (rList) {
        rList.innerHTML = "";
        if (!reports.length) {
            rList.innerHTML = `<div class="hq-empty"><i class="fas fa-inbox fa-2x"></i><p>لا توجد بلاغات واردة حالياً</p></div>`;
        } else {
            reports.forEach((rep) => {
                const time = new Date(rep.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
                const row = document.createElement("div");
                row.className = "server-row";
                row.innerHTML = `
                    <span class="server-plate-type">${E(rep.plateType)}</span>
                    <span class="server-violation">${E(rep.reportCode)}</span>
                    <span>${E(rep.plate)}</span>
                    <span>${rep.adminApproved
                        ? `<span class="hq-status-done"><i class="fas fa-check-circle"></i> معمّم</span>`
                        : `<button type="button" class="hq-action-btn btn-done" data-approve-report="${E(rep.id)}">موافقة</button>`}</span>
                    <span class="getting-time">${E(time)}</span>
                `;
                row.addEventListener("click", (e) => {
                    const btn = e.target.closest("[data-approve-report]");
                    if (btn) {
                        e.stopPropagation();
                        openSectorModal(btn.dataset.approveReport);
                        return;
                    }
                    openAdminDetails("report", rep.id);
                });
                rList.appendChild(row);
            });
        }
    }

    const vList = document.getElementById("adminViolationsList");
    if (vList) {
        vList.innerHTML = "";
        if (!violations.length) {
            vList.innerHTML = `<div class="hq-empty"><p>لا توجد مخالفات مسجلة</p></div>`;
        } else {
            violations.forEach((v) => {
                const time = new Date(v.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
                const row = document.createElement("div");
                row.className = "server-row";
                row.innerHTML = `
                    <span class="server-plate-type">${E(v.plateType)}</span>
                    <span class="server-violation">${E(v.violation)}</span>
                    <span>${E(v.plate)}</span>
                    <span class="hq-status-done">وارد</span>
                    <span class="getting-time">${E(time)}</span>
                `;
                row.addEventListener("click", () => openAdminDetails("violation", v.id));
                vList.appendChild(row);
            });
        }
    }
}

// ---------------- Theme ----------------
function setAdminTheme(theme, notify = true) {
    const valid = THEME_NAMES[theme] ? theme : "default";
    document.documentElement.setAttribute("data-theme", valid);
    try { localStorage.setItem(THEME_STORAGE_KEY, valid); } catch {}
    document.querySelectorAll(".theme-option").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.themeValue === valid);
    });
    if (notify) showMessage(`تم تفعيل ثيم: ${THEME_NAMES[valid]}`);
}

// ---------------- Init ----------------
const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || "default";
setAdminTheme(savedTheme, false);

const currentSession = loadAdminSession();
syncAdminSessionUI(currentSession);
renderInbox();
renderAdminCommands();
navigateAdmin(currentSession ? "inbox" : "admin-login");
