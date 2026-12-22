// ======================================================
// UNIFIED TRAFFIC SYSTEM (FIELD + OFFICER + HQ ADMIN)
// ======================================================

const ACCOUNTS_STORAGE_KEY = "trafficSystemAccounts";
const OFFICER_SESSION_KEY = "trafficUnifiedSession";
const ADMIN_REPORTS_KEY = "trafficAdminReports";
const HQ_COMMANDS_KEY = "trafficHqCommands";
const SHIFT_LOGS_KEY = "trafficShiftLogs";

function sanitizeTextField(val, maxLen = 120) {
    return String(val ?? "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function getSystemAccounts() {
    const stored = Core.Repo.list(ACCOUNTS_STORAGE_KEY);
    if (stored.length > 0) return stored;
    Core.Repo.set(ACCOUNTS_STORAGE_KEY, Core.Accounts.DEFAULT_ACCOUNTS);
    return [...Core.Accounts.DEFAULT_ACCOUNTS];
}

function saveSystemAccounts(list) {
    Core.Repo.set(ACCOUNTS_STORAGE_KEY, list);
}

let first = document.getElementById("oneNumber");
let second = document.getElementById("manyNumbers");
let bikeLetter = document.getElementById("bikeLetter");
let bikeNumbers = document.getElementById("bikeNumbers");
let reportDescInput = document.getElementById("reportDescriptionInput");
let reportVehicleNameInput = document.getElementById("reportVehicleNameInput");
let reportVehicleColorSelect = document.getElementById("reportVehicleColorSelect");
let reportVehicleModelSelect = document.getElementById("reportVehicleModelSelect");

let entryMode = "";
let currentVehicle = "";
let selectedType = "";
let selectedKey = "";
let selectedViolation = "";
let reportDescription = "";
let reportVehicleName = "";
let reportVehicleColor = "";
let reportVehicleModel = "";
let reportReadyToSend = false;
let isGovernment = false;
let activeDeckView = "entryMode";
let activeServerCategory = "violations";
let violations = [];
let adminReports = [];
let editingViolationId = null;
let isEditing = false;
let currentFilter = "all";
let rowTimer = null;
let activeDetailViolationId = null;
let activeDetailReportId = null;
let detailTimer = null;
let pendingFieldAccount = null;
let activeAdminInboxTab = "reports";
let adminDispatchFilter = "all";
let pendingApprovalReportId = null;

function populateReportModelOptions() {
    if (!reportVehicleModelSelect) return;
    reportVehicleModelSelect.innerHTML = '<option value="">الموديل</option>';
    for (let year = 2026; year >= 1970; year--) {
        const option = document.createElement("option");
        option.value = String(year);
        option.textContent = String(year);
        reportVehicleModelSelect.appendChild(option);
    }
}

function syncReportVehicleFields() {
    const isBikeReport = entryMode === "report" && currentVehicle === "bikes";
    const colorField = reportVehicleColorSelect?.closest(".report-meta-field");
    const modelField = reportVehicleModelSelect?.closest(".report-meta-field");
    const nameField = reportVehicleNameInput?.closest(".report-meta-field");
    const metaGrid = document.querySelector(".report-vehicle-meta-grid");

    if (colorField) colorField.style.display = isBikeReport ? "none" : "";
    if (modelField) modelField.style.display = isBikeReport ? "none" : "";
    if (metaGrid) metaGrid.style.gridTemplateColumns = isBikeReport ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))";

    if (isBikeReport) {
        reportVehicleName = "دراجة";
        reportVehicleColor = "";
        reportVehicleModel = "";
        if (reportVehicleNameInput) {
            reportVehicleNameInput.value = "دراجة";
            reportVehicleNameInput.disabled = true;
            reportVehicleNameInput.readOnly = false;
            reportVehicleNameInput.required = true;
            reportVehicleNameInput.classList.remove("input-error");
            reportVehicleNameInput.classList.add("is-grayed-out");
        }
        nameField?.classList.add("is-grayed-out");
        if (reportVehicleColorSelect) reportVehicleColorSelect.value = "";
        if (reportVehicleModelSelect) reportVehicleModelSelect.value = "";
    } else if (reportVehicleNameInput) {
        reportVehicleNameInput.disabled = false;
        reportVehicleNameInput.readOnly = false;
        reportVehicleNameInput.required = false;
        reportVehicleNameInput.classList.remove("input-error", "is-grayed-out");
        nameField?.classList.remove("is-grayed-out");
    }
}

const VIOLATION_CODES = {
    front: [
        { value: "تجاوز السرعة", icon: "fas fa-flag-checkered" }, { value: "قطع اشارة", icon: "fas fa-traffic-light" },
        { value: "وقوف خاطئ", icon: "fas fa-parking" }, { value: "بدون رخصة", icon: "fas fa-id-card" },
        { value: "عكس اتجاه", icon: "fas fa-route" }, { value: "انبعاث دخان", icon: "fas fa-shipping-fast" },
        { value: "حمولة زائدة", icon: "fas fa-truck-loading" }, { value: "عكس خط", icon: "fas fa-compress-alt" },
        { value: "وقوف عرضي", icon: "fas fa-exchange" }, { value: "انبعاث دخان", icon: "fas fa-cloud-meatball" },
        { value: "حمولة زائدة", icon: "fas fa-bus-alt" }, { value: "تعدي", icon: "fas fa-compress" },
        { value: "التفاف اجباري", icon: "fas fa-directions" }, { value: "عرقلة سير", icon: "fas fa-map" },
        { value: "حمولة زائدة", icon: "fas fa-ban" }, { value: "تسابق", icon: "fas fa-truck-moving" }
    ],
    back: [
        { value: "تجاوز السرعة", icon: "fas fa-biking" }, { value: "قطع اشارة", icon: "fa fa-exclamation-triangle" },
        { value: "وقوف خاطئ", icon: "fa fa-level-down" }, { value: "بدون رخصة", icon: "fa fa-id-badge" },
        { value: "عكس اتجاه", icon: "fa fa-low-vision" }, { value: "انبعاث دخان", icon: "fas fa-bullhorn" },
        { value: "حمولة زائدة", icon: "fas fa-map-signs" }, { value: "تمرير", icon: "fa fa-minus-circle" },
        { value: "تجاوز خطير", icon: "fa fa-random" }, { value: "انبعاث دخان", icon: "fa fa-taxi" },
        { value: "حمولة زائدة", icon: "fa fa-assistive-listening-systems" }, { value: "مسارعة", icon: "fa fa-road" },
        { value: "تحدث بالهاتف", icon: "fas fa-phone-volume" }, { value: "عدم إمتثال", icon: "fa fa-hand" },
        { value: "حمولة زائدة", icon: "fa fa-tachometer" }, { value: "التفاف", icon: "fa fa-car-crash" }
    ]
};

const REPORT_CODES = {
    front: [
        { value: "صدم وهرب", icon: "fas fa-person-falling-burst" }, { value: "بلاغ سرقات", icon: "fas fa-user-secret" },
        { value: "مطلوب ضبطه", icon: "fas fa-crosshairs" }, { value: "تعميم أمني", icon: "fas fa-shield-alt" },
        { value: "قيادة متهورة", icon: "fas fa-bolt" }, { value: "لوحة مزورة", icon: "fas fa-id-card-alt" },
        { value: "مركبة متروكة", icon: "fas fa-parking" }, { value: "حادث مروري", icon: "fas fa-ambulance" },
        { value: "تعطل في الطريق", icon: "fas fa-tools" }, { value: "عرقلة طريق عام", icon: "fas fa-road" },
        { value: "اشتباه جنائي", icon: "fas fa-exclamation-circle" }, { value: "عدم توقف عند نقطة", icon: "fas fa-person-military-pointing" },
        { value: "نقل مواد خطرة", icon: "fas fa-biohazard" }, { value: "مخالفة تعميم سابق", icon: "fas fa-bell" },
        { value: "سلوك خطر", icon: "fas fa-exclamation-triangle" }, { value: "بلاغ طارئ آخر", icon: "fas fa-broadcast-tower" }
    ],
    back: [
        { value: "مطلوب للنيابة", icon: "fas fa-gavel" }, { value: "تعميم تفتيش", icon: "fas fa-search" },
        { value: "مخالفة أوامر غرفة العمليات", icon: "fas fa-headset" }, { value: "تجمهر أو تعطيل سير", icon: "fas fa-users" },
        { value: "إتلاف ممتلكات عامة", icon: "fas fa-city" }, { value: "تجاوز حاجز أمني", icon: "fas fa-road-barrier" },
        { value: "نقل ركاب مخالف", icon: "fas fa-van-shuttle" }, { value: "إشارة أو لوحة تالفة", icon: "fas fa-traffic-light" },
        { value: "تسرب وقود أو زيوت", icon: "fas fa-truck-droplet" }, { value: "حمولة غير مؤمنة", icon: "fas fa-boxes" },
        { value: "ملاحقة ميدانية", icon: "fas fa-running" }, { value: "حالة إسعافية", icon: "fas fa-first-aid" },
        { value: "إغلاق مسار طارئ", icon: "fas fa-ban" }, { value: "تغيير ملامح المركبة", icon: "fas fa-paint-roller" },
        { value: "بلاغ قطاع مجاور", icon: "fas fa-person-rifle" }, { value: "متابعة إدارية", icon: "fas fa-clipboard-check" }
    ]
};

const PLATE_COLORS = {
    "خصوصي": "#1976d2", "أجرة": "gold", "نقل": "red", "حكومي": "green", "مؤقت": "gray",
    "دراجة نارية": "white", "نقل جنوب": "white", "اجرة جنوب": "white", "خصوصي جنوب": "white",
    "مؤقت جنوب": "white", "إ.جمركي": "lightgrey"
};

const PLATE_TEXT_COLORS = {
    "أجرة": "black", "دراجة نارية": "black", "نقل جنوب": "black", "اجرة جنوب": "black",
    "خصوصي جنوب": "black", "إ.جمركي": "black", "مؤقت جنوب": "black"
};

const PLATE_PREFIX_COLORS = {
    "خصوصي": "#1976d2", "أجرة": "#ffd700", "نقل": "#ff0000", "حكومي": "#047857", "مؤقت": "#6b7280",
    "دراجة نارية": "#ffffff", "نقل جنوب": "red", "اجرة جنوب": "gold", "خصوصي جنوب": "#1976d2",
    "مؤقت جنوب": "gray", "إ.جمركي": "#9ca3af"
};

const PLATE_PREFIX_TEXT_COLORS = {
    "خصوصي": "#ffffff", "أجرة": "#000000", "نقل": "#ffffff", "حكومي": "#ffffff", "مؤقت": "#ffffff",
    "دراجة نارية": "#000000", "نقل جنوب": "#ffffff", "اجرة جنوب": "#000000", "خصوصي جنوب": "#ffffff",
    "مؤقت جنوب": "#ffffff", "إ.جمركي": "#000000"
};

const DOM = {
    carsInput: document.getElementById("carsInput"),
    bikesInput: document.getElementById("bikesInput"),
    floatGroup: document.getElementById("floatGroup"),
    plateNumHint: document.getElementById("plateNumHint"),
    vehicleStepHint: document.getElementById("vehicleStepHint"),
    nextStepLabel: document.getElementById("nextStepLabel"),
    smartFlipBtn: document.getElementById("smartFlipBtn"),
    smartFlipLabel: document.getElementById("smartFlipLabel"),
    smartDeckStage: document.getElementById("smartDeckStage"),
    viewEntryMode: document.getElementById("viewEntryMode"),
    viewVehicle: document.getElementById("viewVehicle"),
    viewPlateNum: document.getElementById("viewPlateNum"),
    viewPlates: document.getElementById("viewPlates"),
    viewViolations: document.getElementById("viewViolations"),
    viewReportDesc: document.getElementById("viewReportDesc"),
    codesFront: document.getElementById("codesFront"),
    codesBack: document.getElementById("codesBack"),
    crumbEntryMode: document.getElementById("crumbEntryMode"),
    crumbEntryModeText: document.getElementById("crumbEntryModeText"),
    crumbVehicle: document.getElementById("crumbVehicle"),
    crumbVehicleText: document.getElementById("crumbVehicleText"),
    crumbPlateNum: document.getElementById("crumbPlateNum"),
    crumbPlateNumText: document.getElementById("crumbPlateNumText"),
    crumbPlate: document.getElementById("crumbPlate"),
    crumbPlateText: document.getElementById("crumbPlateText"),
    crumbViolation: document.getElementById("crumbViolation"),
    crumbViolationText: document.getElementById("crumbViolationText"),
    crumbDesc: document.getElementById("crumbDesc"),
    crumbDescText: document.getElementById("crumbDescText"),
    deckArrowPlate: document.getElementById("deckArrowPlate"),
    deckArrowViolation: document.getElementById("deckArrowViolation"),
    deckArrowDesc: document.getElementById("deckArrowDesc"),
    reportDescCounter: document.getElementById("reportDescCounter"),
    saveViolationBtn: document.getElementById("saveViolationBtn"),
    saveViolationLabel: document.getElementById("saveViolationLabel"),
    result: document.getElementById("result"),
    sentReportsList: document.getElementById("sentReportsList"),
    sentReportsCount: document.getElementById("sentReportsCount"),
    violationsBannerCount: document.getElementById("violationsBannerCount"),
    serverViolationsCount: document.getElementById("serverViolationsCount"),
    serverReportsCount: document.getElementById("serverReportsCount"),
    btnServerViolations: document.getElementById("btnServerViolations"),
    btnServerReports: document.getElementById("btnServerReports"),
    serverCategoryViolations: document.getElementById("serverCategoryViolations"),
    serverCategoryReports: document.getElementById("serverCategoryReports"),
    totalViolations: document.getElementById("totalViolations"),
    carsCount: document.getElementById("carsCount"),
    bikesCount: document.getElementById("bikesCount"),
    todayCount: document.getElementById("todayCount"),
    cardInner: document.getElementById("cardInner")
};

// ---------------- عزل السجلات ----------------
function getVisibleViolations() {
    const session = loadSavedOfficerSession();
    return violations.filter((v) => Core.Accounts.canViewRecord(v, session, getSystemAccounts()));
}

function getVisibleReports() {
    const session = loadSavedOfficerSession();
    return adminReports.filter((r) => Core.Accounts.canViewRecord(r, session, getSystemAccounts()));
}

// ---------------- سجل الورديات والنشاط المباشر ----------------
function recordShiftLog(sessionData) {
    if (!sessionData?.id) return;
    const logs = Core.Repo.list(SHIFT_LOGS_KEY);
    logs.unshift({
        id: "sh-" + Core.uid(),
        accountId: sessionData.id,
        fullName: sessionData.fullName,
        role: sessionData.role,
        supervisorName: sessionData.supervisorName || "",
        govName: sessionData.shiftGovName || sessionData.govName || "",
        districtName: sessionData.shiftDistrictName || sessionData.districtName || "",
        subAreaName: sessionData.shiftSubAreaName || sessionData.subAreaName || "",
        shiftLocationLabel: sessionData.shiftLocationLabel || "",
        startedAt: new Date().toISOString()
    });
    Core.Repo.set(SHIFT_LOGS_KEY, logs.slice(0, 300));
}

function getActiveShiftsMap() {
    const logs = Core.Repo.list(SHIFT_LOGS_KEY);
    const map = new Map();
    const todayStr = new Date().toDateString();
    logs.forEach((entry) => {
        if (!map.has(entry.accountId) && new Date(entry.startedAt).toDateString() === todayStr) {
            map.set(entry.accountId, entry);
        }
    });
    return map;
}

// ---------------- التنقل وأشرطة الأدوار ----------------
const bottomNavField = document.getElementById("bottomNavField");
const bottomNavOfficer = document.getElementById("bottomNavOfficer");
const bottomNavAdmin = document.getElementById("bottomNavAdmin");

const FIELD_PAGES = new Set(["add", "dashboard", "server", "reports", "profile"]);
const OFFICER_PAGES = new Set(["officer-subordinates", "officer-table", "officer-personnel-details", "dashboard", "server", "profile"]);
const ADMIN_PAGES = new Set(["admin-inbox", "admin-monitor", "admin-accounts", "admin-dispatch", "admin-profile"]);

function syncBottomNavForPage(page) {
    const session = loadSavedOfficerSession();
    const role = session?.role;

    bottomNavField?.classList.add("nav-hidden");
    bottomNavOfficer?.classList.add("nav-hidden");
    bottomNavAdmin?.classList.add("nav-hidden");

    if (!session || page === "login" || page === "violation-details" || page === "report-details" || page === "admin-details") {
        return;
    }

    if (role === "admin") {
        bottomNavAdmin?.classList.toggle("nav-hidden", !ADMIN_PAGES.has(page));
    } else if (role === "officer") {
        bottomNavOfficer?.classList.toggle("nav-hidden", !OFFICER_PAGES.has(page));
    } else {
        bottomNavField?.classList.toggle("nav-hidden", !FIELD_PAGES.has(page));
    }
}

function navigateTo(page) {
    Core.Timers.clearAll();
    detailTimer = null;
    rowTimer = null;
    activeDetailViolationId = null;
    activeDetailReportId = null;

    document.querySelectorAll(".nav-item").forEach((el) => {
        el.classList.toggle("active", el.dataset.page === page);
    });
    document.querySelectorAll(".page-section").forEach((section) => {
        section.classList.remove("active");
    });

    const targetSection = document.getElementById("page-" + page);
    if (targetSection) targetSection.classList.add("active");
    syncBottomNavForPage(page);

    if (page === "dashboard") loadHqCommands();
    else if (page === "server") {
        switchServerCategory(activeServerCategory, false);
        renderTable();
        renderSentReportsTable();
        updateServerCategoryCounts();
    } else if (page === "reports") updateStatistics();
    else if (page === "officer-subordinates") initOfficerWorkspace();
    else if (page === "officer-table") renderOfficerPersonnelTable();
    else if (page === "admin-inbox") renderAdminInbox();
    else if (page === "admin-monitor") renderAdminMonitorCenter();
    else if (page === "admin-accounts") {
        initCreateAccountForm();
        renderRegisteredAccounts();
    } else if (page === "admin-dispatch") {
        initAdminOrderForm();
        renderAdminDispatchCommands();
    }
}

function renderOfficerPersonnelTable() {
    const session = loadSavedOfficerSession();
    if (!session || session.role !== "officer") return;

    const E = Core.esc;
    const subs = Core.Accounts.getSubordinatesForOfficer(session, getSystemAccounts());
    const activeShifts = getActiveShiftsMap();
    const todayStr = new Date().toDateString();
    const box = document.getElementById("officerStandaloneTableBox");
    if (!box) return;

    if (!subs.length) {
        box.innerHTML = `<div class="hq-empty"><i class="fas fa-users fa-2x"></i><p>لا يوجد أفراد مرتبطون بحسابك حالياً</p></div>`;
        return;
    }

    box.innerHTML = `
        <div class="server-table" style="margin:0;">
            <div class="server-table-header">
                <span>الرقم</span>
                <span>الفرد</span>
                <span>الموقع / الحالة</span>
                <span>اليوم</span>
                <span>عرض</span>
            </div>
            <div class="server-list" id="officerStandaloneTableRows"></div>
        </div>
    `;

    const rowsEl = document.getElementById("officerStandaloneTableRows");
    subs.forEach((s) => {
        const liveShift = activeShifts.get(s.id);
        const todayCount =
            violations.filter((v) => v.createdById === s.id && v.status !== "Cancelled" && new Date(v.createdAt).toDateString() === todayStr).length +
            adminReports.filter((r) => r.createdById === s.id && new Date(r.createdAt).toDateString() === todayStr).length;

        const row = document.createElement("div");
        row.className = "server-row";
        row.innerHTML = `
            <span class="ltr-val" style="font-weight:700; color:var(--accent);">${E(s.id)}</span>
            <span class="server-violation" style="text-align:right;">${E(s.fullName)}</span>
            <span class="server-plate-type" style="color:${liveShift ? "#10b981" : "#94a3b8"};">${E(liveShift ? (liveShift.shiftLocationLabel || "نشط") : "غير نشط")}</span>
            <span class="getting-time">${todayCount}</span>
            <span class="server-actions"><i class="fas fa-chevron-left" style="color:var(--accent);"></i></span>
        `;
        row.addEventListener("click", () => openSubordinateDetails(s.id));
        rowsEl.appendChild(row);
    });
}

document.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("click", function (e) {
        e.preventDefault();
        const pageId = this.dataset.page;
        if (pageId) navigateTo(pageId);
    });
});

document.addEventListener("focusin", (e) => {
    if (e.target.matches("input, textarea, select")) {
        bottomNavField?.classList.add("nav-hidden");
        bottomNavOfficer?.classList.add("nav-hidden");
        bottomNavAdmin?.classList.add("nav-hidden");
    }
});

document.addEventListener("focusout", (e) => {
    if (e.target.matches("input, textarea, select")) {
        setTimeout(() => {
            const activeEl = document.activeElement;
            const currentPage = document.querySelector(".page-section.active")?.id?.replace("page-", "");
            if (!activeEl || !activeEl.matches("input, textarea, select")) {
                syncBottomNavForPage(currentPage);
            }
        }, 120);
    }
});

// ---------------- فئات السيرفر ----------------
function switchServerCategory(category, playSound = true) {
    const targetCategory = category === "reports" ? "reports" : "violations";
    activeServerCategory = targetCategory;
    if (playSound) playKeyClick();

    DOM.btnServerViolations?.classList.toggle("active", targetCategory === "violations");
    DOM.btnServerReports?.classList.toggle("active", targetCategory === "reports");
    DOM.serverCategoryViolations?.classList.toggle("active", targetCategory === "violations");
    DOM.serverCategoryReports?.classList.toggle("active", targetCategory === "reports");
    updateServerCategoryCounts();
}

function refreshServerCategories() {
    playKeyClick();
    violations = Core.Repo.list("violations");
    adminReports = Core.Repo.list(ADMIN_REPORTS_KEY);
    renderTable();
    renderSentReportsTable();
    updateServerCategoryCounts();
    showMessage("تم تحديث سجل السيرفر");
}

function updateServerCategoryCounts() {
    const activeViolationsCount = getVisibleViolations().filter((v) => v.status !== "Cancelled").length;
    const activeReportsCount = getVisibleReports().length;

    if (DOM.serverViolationsCount) DOM.serverViolationsCount.textContent = String(activeViolationsCount);
    if (DOM.serverReportsCount) DOM.serverReportsCount.textContent = String(activeReportsCount);
    if (DOM.violationsBannerCount) DOM.violationsBannerCount.textContent = `${activeViolationsCount} ${activeViolationsCount === 1 ? "مخالفة" : "مخالفات"}`;
    if (DOM.sentReportsCount) DOM.sentReportsCount.textContent = `${activeReportsCount} ${activeReportsCount === 1 ? "بلاغ" : "بلاغات"}`;
}

// ---------------- رموز المخالفات والبلاغات ----------------
function renderCodeButtons() {
    const dataset = entryMode === "report" ? REPORT_CODES : VIOLATION_CODES;

    const buildSide = (container, items, side) => {
        if (!container) return;
        container.innerHTML = "";
        items.forEach((item, i) => {
            const key = `${side}:${i}`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "key";
            btn.dataset.key = key;
            btn.dataset.value = item.value;
            btn.dataset.originalHtml = `<i class="${item.icon}"></i>`;
            btn.setAttribute("aria-label", item.value);

            if (selectedKey === key) {
                btn.classList.add("selected");
                btn.textContent = item.value;
            } else {
                btn.innerHTML = btn.dataset.originalHtml;
            }

            btn.addEventListener("click", function () {
                if (!hasEntryMode()) { showError("اختر (مخالفة) أو (بلاغ) أولاً"); switchDeckView("entryMode"); return; }
                if (!hasSelectedVehicle()) { showError("يجب اختيار نوع المركبة أولاً"); switchDeckView("vehicle"); return; }
                if (!hasValidPlateNumber()) { showError("أدخل الأرقام أولاً"); switchDeckView("plateNum"); return; }
                if (currentVehicle === "cars" && !selectedType) { showError("اختر نوع اللوحة أولاً"); switchDeckView("plates"); return; }

                playKeyClick();
                document.querySelectorAll(".key").forEach((k) => {
                    k.classList.remove("selected");
                    k.innerHTML = k.dataset.originalHtml || k.dataset.value || "";
                });

                this.classList.add("selected");
                selectedKey = this.dataset.key;
                selectedViolation = this.dataset.value;
                this.textContent = selectedViolation;
                if (entryMode === "report") reportReadyToSend = true;

                updateDeckBreadcrumbs();
                updateSaveButtonState();
            });

            container.appendChild(btn);
        });
    };

    buildSide(DOM.codesFront, dataset.front, "front");
    buildSide(DOM.codesBack, dataset.back, "back");
}

function hasEntryMode() { return entryMode === "violation" || entryMode === "report"; }
function hasSelectedVehicle() { return currentVehicle === "cars" || currentVehicle === "bikes"; }

function hasValidPlateNumber() {
    if (!hasSelectedVehicle()) return false;
    if (currentVehicle === "cars") {
        return Core.Rules.carPlate({ sep: first?.value.trim() || "", num: second?.value.trim() || "", government: isGovernment }).ok;
    }
    return Core.Rules.bikePlate({ letter: bikeLetter?.value.trim() || "", num: bikeNumbers?.value.trim() || "" }).ok;
}

function isStepSequenceComplete() {
    if (!hasEntryMode() || !hasSelectedVehicle() || !hasValidPlateNumber()) return false;
    if (currentVehicle === "cars" && !selectedType) return false;
    return !!selectedViolation;
}

function updateSaveButtonState() {
    if (!DOM.saveViolationBtn) return;
    DOM.saveViolationBtn.disabled = !isStepSequenceComplete();
    if (DOM.saveViolationLabel) {
        if (entryMode === "report") {
            DOM.saveViolationLabel.textContent = activeDeckView === "reportDesc" ? "تأكيد وإرسال البلاغ" : "إرسال البلاغ إلى الإدارة";
        } else {
            DOM.saveViolationLabel.textContent = isEditing ? "حفظ التعديل" : "حفظ المخالفة";
        }
    }
}

function goToNextAfterPlateNum() {
    if (!hasEntryMode()) { showError("اختر (مخالفة) أو (بلاغ) أولاً"); switchDeckView("entryMode"); return; }
    if (!hasSelectedVehicle()) { showError("اختر نوع المركبة أولاً"); switchDeckView("vehicle"); return; }

    if (!hasValidPlateNumber()) {
        if (currentVehicle === "cars") {
            const p1 = first?.value.trim() || "";
            const num1 = parseInt(p1, 10);
            if (!isGovernment && (p1 === "" || isNaN(num1) || num1 < 1 || num1 > 23)) {
                setInputError(first, true); first?.focus();
            } else {
                setInputError(second, true); second?.focus();
            }
            showError("أدخل الفاصل (1-23) ورقم اللوحة أولاً");
        } else {
            const letter = bikeLetter?.value.trim() || "";
            if (!/^[\u0621-\u063A\u0641-\u064A]$/.test(letter)) {
                setInputError(bikeLetter, true); bikeLetter?.focus();
            } else {
                setInputError(bikeNumbers, true); bikeNumbers?.focus();
            }
            showError("أدخل حرف ورقم الدراجة أولاً");
        }
        return;
    }

    clearAllInputErrors();
    updateDeckBreadcrumbs();
    updateSaveButtonState();
    switchDeckView(currentVehicle === "cars" ? "plates" : "violations");
}

function dismissKeyboardAndAdvance() {
    [first, second, bikeLetter, bikeNumbers].forEach((input) => input?.blur?.());
    const currentPage = document.querySelector(".page-section.active")?.id?.replace("page-", "");
    syncBottomNavForPage(currentPage);
    goToNextAfterPlateNum();
}

function syncFlipButtonState() {
    if (!DOM.smartFlipBtn || !DOM.smartFlipLabel) return;
    const canFlip = hasEntryMode() && hasSelectedVehicle() && activeDeckView === "violations";
    DOM.smartFlipBtn.disabled = !canFlip;
    const isFlipped = !!DOM.cardInner?.classList.contains("flipped");
    DOM.smartFlipBtn.classList.toggle("rotated", isFlipped);
    DOM.smartFlipLabel.textContent = isFlipped ? "الوجه الأمامي" : "الوجه الخلفي";
}

function switchDeckView(targetView) {
    if (targetView !== "entryMode" && !hasEntryMode()) { showError("اختر (مخالفة) أو (بلاغ) أولاً"); targetView = "entryMode"; }
    if (targetView !== "entryMode" && targetView !== "vehicle" && !hasSelectedVehicle()) { showError("يجب اختيار نوع المركبة أولاً"); targetView = "vehicle"; }
    if (targetView === "plates" && currentVehicle === "bikes") return;
    if ((targetView === "plates" || targetView === "violations" || targetView === "reportDesc") && !hasValidPlateNumber()) { showError("أدخل الأرقام أولاً"); targetView = "plateNum"; }
    if ((targetView === "violations" || targetView === "reportDesc") && currentVehicle === "cars" && !selectedType) { showError("اختر نوع اللوحة أولاً"); targetView = "plates"; }
    if (targetView === "reportDesc") {
        syncReportVehicleFields();
        if (entryMode !== "report") return;
        if (!selectedViolation) { showError("اختر نوع البلاغ أولاً"); targetView = "violations"; }
        else if (!reportReadyToSend) { showError("اضغط (إرسال البلاغ إلى الإدارة) أولاً"); targetView = "violations"; }
    }

    activeDeckView = targetView;
    DOM.viewEntryMode?.classList.toggle("active-view", targetView === "entryMode");
    DOM.viewVehicle?.classList.toggle("active-view", targetView === "vehicle");
    DOM.viewPlateNum?.classList.toggle("active-view", targetView === "plateNum");
    DOM.viewPlates?.classList.toggle("active-view", targetView === "plates");
    DOM.viewViolations?.classList.toggle("active-view", targetView === "violations");
    DOM.viewReportDesc?.classList.toggle("active-view", targetView === "reportDesc");

    DOM.crumbEntryMode?.classList.toggle("active", targetView === "entryMode");
    DOM.crumbVehicle?.classList.toggle("active", targetView === "vehicle");
    DOM.crumbPlateNum?.classList.toggle("active", targetView === "plateNum");
    DOM.crumbPlate?.classList.toggle("active", targetView === "plates");
    DOM.crumbViolation?.classList.toggle("active", targetView === "violations");
    DOM.crumbDesc?.classList.toggle("active", targetView === "reportDesc");

    updateDeckBreadcrumbs();
    syncFlipButtonState();
}

function updateDeckBreadcrumbs() {
    const codeLabel = entryMode === "report" ? "البلاغ" : "المخالفة";
    const isReportMode = entryMode === "report";

    if (hasEntryMode()) {
        DOM.crumbEntryModeText.textContent = isReportMode ? "بلاغ" : "مخالفة";
        DOM.crumbEntryMode.classList.add("done");
    } else {
        DOM.crumbEntryModeText.textContent = "النوع";
        DOM.crumbEntryMode.classList.remove("done");
    }

    if (hasSelectedVehicle()) {
        DOM.crumbVehicleText.textContent = currentVehicle === "cars" ? "سيارة" : "دراجة";
        DOM.crumbVehicle.classList.add("done");
    } else {
        DOM.crumbVehicleText.textContent = "المركبة";
        DOM.crumbVehicle.classList.remove("done");
    }

    if (hasValidPlateNumber()) {
        const plateText = currentVehicle === "cars"
            ? (isGovernment ? second.value.trim() : `${second.value.trim()} | ${first.value.trim()}`)
            : `${bikeNumbers.value.trim()} | ${bikeLetter.value.trim()}`;
        DOM.crumbPlateNumText.textContent = plateText;
        DOM.crumbPlateNum.classList.add("done");
    } else {
        DOM.crumbPlateNumText.textContent = "الأرقام";
        DOM.crumbPlateNum.classList.remove("done");
    }

    if (currentVehicle === "bikes") {
        if (DOM.crumbPlate) { DOM.crumbPlate.classList.add("disabled-crumb"); DOM.crumbPlate.style.display = "none"; }
        if (DOM.deckArrowPlate) { DOM.deckArrowPlate.classList.add("hidden-arrow"); DOM.deckArrowPlate.style.display = "none"; }
        DOM.crumbViolationText.textContent = selectedViolation ? selectedViolation : codeLabel;
        DOM.crumbViolation.classList.toggle("done", !!selectedViolation);
        if (DOM.nextStepLabel) DOM.nextStepLabel.textContent = `متابعة إلى ${codeLabel}`;
    } else {
        if (DOM.crumbPlate) { DOM.crumbPlate.classList.remove("disabled-crumb"); DOM.crumbPlate.style.display = ""; }
        if (DOM.deckArrowPlate) { DOM.deckArrowPlate.classList.remove("hidden-arrow"); DOM.deckArrowPlate.style.display = ""; }
        DOM.crumbPlateText.textContent = selectedType ? selectedType : "اللوحة";
        DOM.crumbPlate.classList.toggle("done", !!selectedType);
        DOM.crumbViolationText.textContent = selectedViolation ? selectedViolation : codeLabel;
        DOM.crumbViolation.classList.toggle("done", !!selectedViolation);
        if (DOM.nextStepLabel) DOM.nextStepLabel.textContent = "متابعة إلى نوع اللوحة";
    }

    if (DOM.crumbDesc && DOM.deckArrowDesc) {
        DOM.crumbDesc.style.display = isReportMode ? "" : "none";
        DOM.deckArrowDesc.style.display = isReportMode ? "" : "none";
        const trimmedDesc = reportDescription.trim();
        DOM.crumbDescText.textContent = trimmedDesc ? trimmedDesc : "الوصف";
        DOM.crumbDesc.classList.toggle("done", trimmedDesc.length > 0);
    }
}

function handleSmartFlip() {
    if (activeDeckView === "violations") {
        playFlipSound();
        DOM.cardInner?.classList.toggle("flipped");
        syncFlipButtonState();
    }
}

function selectEntryMode(mode) {
    if (mode !== "violation" && mode !== "report") return;
    playKeyClick();
    if (mode === "report" && isEditing) { isEditing = false; editingViolationId = null; }

    entryMode = mode;
    selectedKey = "";
    selectedViolation = "";
    reportDescription = "";
    if (reportDescInput) reportDescInput.value = "";
    if (DOM.reportDescCounter) DOM.reportDescCounter.textContent = "0 / 220";

    DOM.cardInner?.classList.remove("flipped");
    DOM.smartFlipBtn?.classList.remove("rotated");
    document.getElementById("btnModeViolation")?.classList.toggle("active-btn", mode === "violation");
    document.getElementById("btnModeReport")?.classList.toggle("active-btn", mode === "report");

    if (DOM.vehicleStepHint) {
        DOM.vehicleStepHint.textContent = mode === "report" ? "اختر نوع المركبة المبلّغ عنها" : "اختر نوع المركبة للمتابعة";
    }

    renderCodeButtons();
    updateDeckBreadcrumbs();
    updateSaveButtonState();
    switchDeckView("vehicle");
}

const EDIT_WINDOW_MS = Core.Rules.EDIT_WINDOW_MS;
const isWithinEditWindow = Core.Rules.canEdit;
const getTimeRemaining = Core.Rules.remaining;
const formatTimeRemaining = Core.Rules.fmtRemaining;

function updateAlertPara() {
    const alertPara = document.getElementById("alertPara");
    const removeLeb = document.getElementById("removeLeb");
    if (!alertPara || !removeLeb) return;
    const hasActiveTimer = getVisibleViolations().filter((v) => v.status !== "Cancelled").some((v) => isWithinEditWindow(v.createdAt));
    alertPara.style.opacity = hasActiveTimer ? "1" : "0";
    removeLeb.style.opacity = hasActiveTimer ? "1" : "0";
}

const MUTED_KEY = "trafficViolationsMuted";
const state = { isMuted: false };
let audioContext = null;

function getAudioContext() {
    if (!audioContext) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        audioContext = new AudioContext();
    }
    return audioContext;
}

function beep(frequency = 500, duration = 0.08, type = "sine") {
    if (state.isMuted) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration + 0.01);
    } catch {}
}

function playKeyClick() { beep(520, 0.045, "square"); }
function playFlipSound() {
    if (state.isMuted) return;
    beep(300, 0.05, "triangle");
    setTimeout(() => beep(620, 0.06, "triangle"), 50);
}
function playSuccessChime() {
    if (state.isMuted) return;
    beep(523, 0.08, "sine");
    setTimeout(() => beep(659, 0.08, "sine"), 90);
    setTimeout(() => beep(784, 0.12, "sine"), 180);
}

function loadMuteState() {
    try { state.isMuted = localStorage.getItem(MUTED_KEY) === "1"; } catch { state.isMuted = false; }
}

function selectVehicle(type) {
    if (type !== "cars" && type !== "bikes") return;
    playKeyClick();

    if (isEditing) {
        const edited = violations.find((v) => v.id === editingViolationId);
        if (!edited || edited.vehicle !== type) { isEditing = false; editingViolationId = null; }
    }

    currentVehicle = type;
    syncReportVehicleFields();
    document.getElementById("btnCars")?.classList.toggle("active-btn", type === "cars");
    document.getElementById("btnBikes")?.classList.toggle("active-btn", type === "bikes");

    if (type === "cars") {
        DOM.carsInput.style.display = "flex";
        DOM.bikesInput.style.display = "none";
        if (DOM.plateNumHint) DOM.plateNumHint.textContent = "أدخل الفاصل ورقم السيارة ثم انتقل لنوع اللوحة";
        bikeLetter.value = ""; bikeNumbers.value = "";
        selectedType = ""; isGovernment = false;
        DOM.floatGroup.classList.remove("hidden");
        first.classList.remove("hidden");
        second.classList.remove("full-width");
    } else {
        DOM.carsInput.style.display = "none";
        DOM.bikesInput.style.display = "flex";
        const suffix = entryMode === "report" ? "للبلاغ" : "للمخالفة";
        if (DOM.plateNumHint) DOM.plateNumHint.textContent = `أدخل حرف ورقم الدراجة ثم انتقل لـ${suffix}`;
        first.value = ""; updateGovernorateLabel(); second.value = "";
        selectedType = "دراجة نارية"; isGovernment = false;
    }

    selectedKey = ""; selectedViolation = "";
    renderCodeButtons();
    document.querySelectorAll(".color").forEach((c) => { c.classList.remove("selected"); c.innerHTML = c.dataset.originalHtml || ""; });
    clearAllInputErrors();
    updateDeckBreadcrumbs();
    updateSaveButtonState();
    switchDeckView("plateNum");
    setTimeout(() => { if (type === "cars") first?.focus(); else bikeLetter?.focus(); }, 120);
}

const GOVERNORATES = {
    1: "الامانة", 2: "صنعاء", 3: "عدن", 4: "تعز", 5: "حضرموت",
    6: "الحديدة", 7: "إب", 8: "حجة", 9: "ذمار", 10: "صعدة",
    11: "أبين", 12: "لحج", 13: "البيضاء", 14: "المحويت", 15: "الجوف",
    16: "مأرب", 17: "شبوة", 18: "المهرة", 19: "عمران", 20: "الضالع",
    21: "ريمة", 22: "سقطرى"
};

function updateGovernorateLabel() {
    const label = DOM.floatGroup?.querySelector(".float-label");
    if (!label) return;
    const val = parseInt(first.value.trim(), 10);
    label.textContent = (!isNaN(val) && GOVERNORATES[val]) ? GOVERNORATES[val] : "فاصل";
}

second.addEventListener("input", function () {
    if (currentVehicle === "cars" && !isGovernment && this.value.startsWith("0")) {
        this.value = this.value.replace(/^0+/, "");
        setInputError(this, true);
        showError("تم حذف الصفر في البداية");
    }
    if (currentVehicle === "cars") {
        this.value = this.value.replace(/[^0-9]/g, "").slice(0, 6);
        if (this.value.trim() !== "") setInputError(this, false);
    }
    updateDeckBreadcrumbs(); updateSaveButtonState();
});

first.addEventListener("input", function () {
    if (currentVehicle === "cars" && !isGovernment) {
        this.value = this.value.replace(/\D/g, "");
        if (this.value === "0") { this.value = ""; setInputError(this, true); showError("استخدم (23-1)"); return; }
        if (this.value.startsWith("0")) { this.value = this.value.slice(-1); setInputError(this, true); return; }
        if (this.value.length > 2) this.value = this.value.slice(0, 2);
        if (this.value.length === 2) {
            const num = parseInt(this.value, 10);
            if (num < 1 || num > 23) { this.value = this.value.slice(0, 1); setInputError(this, true); showError("الفاصل بين 1 و 23"); updateGovernorateLabel(); return; }
            setInputError(this, false);
            if (this.value !== "") second.focus();
        } else if (this.value.length === 1) setInputError(this, false);
        updateGovernorateLabel(); updateDeckBreadcrumbs(); updateSaveButtonState();
    }
});

bikeLetter.addEventListener("input", function () {
    const raw = this.value;
    if (raw.length > 0) {
        const cleaned = raw.replace(/[^\u0621-\u063A\u0641-\u064A]/g, "").slice(0, 1);
        if (cleaned === "") { this.value = ""; setInputError(this, true); showError("أدخل حرفاً عربياً فقط"); return; }
        this.value = cleaned; setInputError(this, false);
        if (this.value.length === 1) bikeNumbers.focus();
    }
    updateDeckBreadcrumbs(); updateSaveButtonState();
});

bikeNumbers.addEventListener("input", function () {
    this.value = this.value.replace(/[^0-9]/g, "").slice(0, 5);
    if (currentVehicle === "bikes" && this.value.startsWith("0")) {
        this.value = this.value.replace(/^0+/, "");
        setInputError(this, true);
        showError("تم حذف الصفر في البداية");
    }

    if (this.value.trim() !== "") setInputError(this, false);
    updateDeckBreadcrumbs(); updateSaveButtonState();
});

reportVehicleNameInput?.addEventListener("input", function () {
    if (entryMode === "report" && currentVehicle === "bikes") { this.value = "دراجة"; reportVehicleName = "دراجة"; updateDeckBreadcrumbs(); return; }
    reportVehicleName = this.value; updateDeckBreadcrumbs();
});
reportVehicleColorSelect?.addEventListener("change", function () { reportVehicleColor = this.value; updateDeckBreadcrumbs(); });
reportVehicleModelSelect?.addEventListener("change", function () { reportVehicleModel = this.value; updateDeckBreadcrumbs(); });
reportDescInput?.addEventListener("input", function () {
    reportDescription = this.value;
    if (DOM.reportDescCounter) DOM.reportDescCounter.textContent = `${this.value.length} / 220`;
    updateDeckBreadcrumbs();
});

document.querySelectorAll(".color").forEach((item) => {
    item.dataset.originalHtml = item.innerHTML;
    item.addEventListener("click", function () {
        if (!hasSelectedVehicle() || currentVehicle === "bikes") return;
        if (!hasValidPlateNumber()) { showError("أدخل الأرقام أولاً"); switchDeckView("plateNum"); return; }
        playKeyClick();
        document.querySelectorAll(".color").forEach((c) => { c.classList.remove("selected"); c.innerHTML = c.dataset.originalHtml || ""; });
        this.classList.add("selected");
        selectedType = this.dataset.type;
        this.textContent = selectedType;
        isGovernment = (selectedType === "حكومي");
        updateDeckBreadcrumbs(); updateSaveButtonState();
        setTimeout(() => {
            switchDeckView("violations");
            DOM.smartDeckStage?.classList.add("stage-glow");
            setTimeout(() => DOM.smartDeckStage?.classList.remove("stage-glow"), 700);
        }, 200);
    });
});

let toastTimer = null;
function showToast(message, toastType = "success") {
    const toast = document.getElementById("toast");
    const messageElement = document.getElementById("toast-message");
    if (!toast || !messageElement) return;
    messageElement.textContent = message;
    toast.classList.remove("success", "error", "note");
    toast.classList.add(toastType);
    toast.classList.remove("hidden");
    requestAnimationFrame(() => toast.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.classList.remove("show"); setTimeout(() => toast.classList.add("hidden"), 250); }, 2800);
}
function showError(message) { vibrate("error"); showToast(message, "error"); }
function showMessage(message) { vibrate("success"); showToast(message, "success"); }
function vibrate(type = "normal") {
    if (!("vibrate" in navigator)) return;
    if (type === "success") navigator.vibrate([100, 50, 100]);
    else if (type === "error") navigator.vibrate([200, 100, 200, 100, 200]);
    else navigator.vibrate(100);
}

first.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (first.value.trim() !== "") second.focus(); } });
second.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); dismissKeyboardAndAdvance(); } });
bikeLetter.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (bikeLetter.value.trim() !== "") bikeNumbers.focus(); } });
bikeNumbers.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); dismissKeyboardAndAdvance(); } });

function renderSplitPlateContent(plateEl, plateStr, plateType = "") {
    if (!plateEl) return;
    plateEl.innerHTML = "";
    const parts = (plateStr || "").trim().split("|").map((p) => p.trim()).filter(Boolean);
    const container = document.createElement("div");
    container.className = "server-plate-split";
    if (parts.length >= 2) {
        const mainNum = document.createElement("span");
        mainNum.className = "server-plate-main";
        mainNum.textContent = parts[0];
        const prefixPart = document.createElement("span");
        prefixPart.className = "server-plate-prefix";
        prefixPart.textContent = parts[1];
        if (PLATE_PREFIX_COLORS[plateType]) prefixPart.style.background = PLATE_PREFIX_COLORS[plateType];
        if (PLATE_PREFIX_TEXT_COLORS[plateType]) prefixPart.style.color = PLATE_PREFIX_TEXT_COLORS[plateType];
        container.append(mainNum, prefixPart);
    } else {
        const singlePart = document.createElement("span");
        singlePart.className = "server-plate-single";
        singlePart.textContent = (plateStr || "").trim() || "—";
        container.appendChild(singlePart);
    }
    plateEl.appendChild(container);
}

function buildVehicleDescription(v) {
    if (v.vehicle === "bikes") {
        const letter = (v.plate || "").split("|")[1]?.trim() || "";
        return letter ? `دراجة نارية — حرف (${letter})` : "دراجة نارية";
    }
    if (v.plateType === "حكومي") return "مركبة حكومية (بدون فاصل)";
    const code = parseInt((v.plate || "").split("|")[1]?.trim() || "", 10);
    const govName = !isNaN(code) && GOVERNORATES[code] ? GOVERNORATES[code] : "";
    return govName ? `مركبة — فاصل ${code} (${govName})` : (!isNaN(code) ? `مركبة — فاصل ${code}` : "مركبة");
}

function openViolationDetails(id) {
    const v = violations.find((item) => item.id === id && item.status !== "Cancelled");
    if (!v) return showError("تعذر العثور على بيانات المخالفة");
    Core.Timers.clear("detail"); detailTimer = null; playKeyClick();

    const createdDate = new Date(v.createdAt);
    const timeStr = createdDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const dateStr = createdDate.toLocaleDateString("ar-YE", { year: "numeric", month: "long", day: "numeric" });

    const plateEl = document.getElementById("detailPlate");
    if (plateEl) {
        renderSplitPlateContent(plateEl, v.plate, v.plateType);
        plateEl.style.background = PLATE_COLORS[v.plateType] || "#33373e";
        plateEl.style.color = PLATE_TEXT_COLORS[v.plateType] || "#ffffff";
    }

    document.getElementById("detailRefCode").textContent = v.referenceCode || "—";
    document.getElementById("detailViolationType").textContent = v.violation || "—";
    document.getElementById("detailPlateType").textContent = v.plateType || "—";
    document.getElementById("detailVehicle").textContent = v.vehicle === "cars" ? "سيارة" : "دراجة نارية";
    document.getElementById("detailVehicleDesc").textContent = buildVehicleDescription(v);
    document.getElementById("detailCreatedBy").textContent = v.createdByName ? `${v.createdByName} (${v.createdById || ""})` : (v.createdById || "—");
    document.getElementById("detailShiftLoc").textContent = v.shiftLocation || "—";
    document.getElementById("detailTime").textContent = timeStr;
    document.getElementById("detailDate").textContent = dateStr;
    document.getElementById("detailId").textContent = v.id;

    const statusPill = document.getElementById("detailWindowStatus");
    const remainingEl = document.getElementById("detailRemaining");
    const actionsBar = document.getElementById("detailActionsBar");
    const editBtn = document.getElementById("detailEditBtn");
    const deleteBtn = document.getElementById("detailDeleteBtn");

    const refreshWindowState = () => {
        const canEdit = isWithinEditWindow(v.createdAt);
        if (statusPill) {
            statusPill.textContent = canEdit ? "قابل للتعديل" : "معتمد / منتهي المهلة";
            statusPill.classList.toggle("expired", !canEdit);
        }
        if (remainingEl) remainingEl.textContent = canEdit ? formatTimeRemaining(getTimeRemaining(v.createdAt)) : "انتهى الوقت";
        if (actionsBar) actionsBar.classList.toggle("hidden", !canEdit);
    };

    if (editBtn) editBtn.onclick = () => { Core.Timers.clear("detail"); detailTimer = null; editViolation(v.id); };
    if (deleteBtn) deleteBtn.onclick = () => { Core.Timers.clear("detail"); detailTimer = null; deleteViolation(v.id); };

    navigateTo("violation-details");
    activeDetailViolationId = id;
    refreshWindowState();
    detailTimer = Core.Timers.set("detail", refreshWindowState, 1000);
}

function closeViolationDetails() {
    Core.Timers.clear("detail"); detailTimer = null; activeDetailViolationId = null;
    playKeyClick(); switchServerCategory("violations", false); navigateTo("server");
}

function renderTable() {
    const result = DOM.result;
    if (!result) return;
    result.innerHTML = "";
    Core.Timers.clear("rows"); rowTimer = null;
    const countdowns = [];
    const fragment = document.createDocumentFragment();

    let filteredViolations = getVisibleViolations()
        .filter((v) => v.status !== "Cancelled")
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (currentFilter === "cars") filteredViolations = filteredViolations.filter((v) => v.vehicle === "cars");
    else if (currentFilter === "bikes") filteredViolations = filteredViolations.filter((v) => v.vehicle === "bikes");
    else if (currentFilter === "today") {
        const today = new Date().toDateString();
        filteredViolations = filteredViolations.filter((v) => new Date(v.createdAt).toDateString() === today);
    }

    if (filteredViolations.length === 0) {
        result.innerHTML = `<div class="hq-empty"><i class="fas fa-file-invoice fa-2x"></i><p>لا توجد مخالفات ضمن نطاقك حالياً</p></div>`;
    } else {
        filteredViolations.forEach((v) => {
            const canEdit = isWithinEditWindow(v.createdAt);
            const localTime = new Date(v.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

            const rowContainer = document.createElement("div");
            rowContainer.className = "server-row-container";
            const swipeActions = document.createElement("div");
            swipeActions.className = "swipe-actions";

            if (canEdit) {
                const editBtn = document.createElement("button");
                editBtn.className = "swipe-btn swipe-edit";
                editBtn.innerHTML = '<i class="fas fa-edit"></i>';
                editBtn.onclick = (e) => { e.stopPropagation(); editViolation(v.id); };
                const deleteBtn = document.createElement("button");
                deleteBtn.className = "swipe-btn swipe-delete";
                deleteBtn.innerHTML = '<i class="fas fa-trash"></i>';
                deleteBtn.onclick = (e) => { e.stopPropagation(); deleteViolation(v.id); };
                swipeActions.append(editBtn, deleteBtn);
            }

            const row = document.createElement("div");
            row.className = "server-row" + (!canEdit ? " locked-row" : "");

            const plateType = document.createElement("div");
            plateType.className = "server-plate-type";
            plateType.textContent = v.plateType;

            const violation = document.createElement("div");
            violation.className = "server-violation";
            violation.textContent = v.violation;

            const wrapper = document.createElement("div");
            wrapper.className = "server-plate-wrapper";
            const plate = document.createElement("div");
            plate.className = "server-plate";
            renderSplitPlateContent(plate, v.plate, v.plateType);
            wrapper.appendChild(plate);

            const actions = document.createElement("div");
            actions.className = "server-actions";
            const timeRemaining = document.createElement("span");
            timeRemaining.className = "time-remaining";
            const gettingT = document.createElement("span");
            gettingT.className = "getting-time";
            gettingT.textContent = localTime;

            if (canEdit) {
                timeRemaining.textContent = formatTimeRemaining(getTimeRemaining(v.createdAt));
                timeRemaining.style.color = "#ef4444";
                countdowns.push({ el: timeRemaining, createdAt: v.createdAt });
            } else {
                timeRemaining.textContent = "انتهى الوقت";
                timeRemaining.style.color = "#94a3b8";
                timeRemaining.style.fontSize = "8px";
            }

            actions.appendChild(timeRemaining);
            row.append(plateType, violation, wrapper, actions, gettingT);
            row.addEventListener("click", () => openViolationDetails(v.id));
            rowContainer.append(swipeActions, row);
            fragment.appendChild(rowContainer);
        });
        result.appendChild(fragment);
    }

    if (countdowns.length > 0) {
        rowTimer = Core.Timers.set("rows", () => {
            let expired = false;
            countdowns.forEach((item) => {
                const left = getTimeRemaining(item.createdAt);
                if (left <= 0) expired = true;
                else item.el.textContent = formatTimeRemaining(left);
            });
            if (expired) { Core.Timers.clear("rows"); rowTimer = null; renderTable(); }
        }, 1000);
    }

    colorTable(); updateStatistics(); updateAlertPara(); updateServerCategoryCounts();
}

function colorTable() {
    document.querySelectorAll("#result .server-row").forEach((row) => {
        const type = row.querySelector(".server-plate-type")?.textContent.trim();
        const plateCell = row.querySelector(".server-plate");
        if (type && plateCell) {
            plateCell.style.background = PLATE_COLORS[type] || "";
            plateCell.style.color = PLATE_TEXT_COLORS[type] || "";
        }
    });
}

function updateStatistics() {
    const active = getVisibleViolations().filter((v) => v.status !== "Cancelled");
    if (DOM.totalViolations) DOM.totalViolations.textContent = active.length;
    if (DOM.carsCount) DOM.carsCount.textContent = active.filter((v) => v.vehicle === "cars").length;
    if (DOM.bikesCount) DOM.bikesCount.textContent = active.filter((v) => v.vehicle === "bikes").length;
    const today = new Date().toDateString();
    if (DOM.todayCount) DOM.todayCount.textContent = active.filter((v) => new Date(v.createdAt).toDateString() === today).length;
}

function saveToLocalStorage() { if (!Core.Repo.set("violations", violations)) showError("تعذر حفظ البيانات"); }
function loadSentReports() { adminReports = Core.Repo.list(ADMIN_REPORTS_KEY); renderSentReportsTable(); }
function saveSentReports() { if (!Core.Repo.set(ADMIN_REPORTS_KEY, adminReports)) showError("تعذر حفظ البلاغ"); }
function deleteSentReport(reportId) {
    adminReports = adminReports.filter((r) => r.id !== reportId);
    saveSentReports(); renderSentReportsTable(); playKeyClick(); showMessage("تم حذف البلاغ");
}

function renderSentReportsTable() {
    const listEl = DOM.sentReportsList;
    if (!listEl) return;
    const activeReports = [...getVisibleReports()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    listEl.innerHTML = "";
    if (activeReports.length === 0) {
        listEl.innerHTML = `<div class="hq-empty"><i class="fas fa-inbox fa-2x"></i><p>لا توجد بلاغات ضمن نطاقك حالياً</p></div>`;
        updateServerCategoryCounts();
        return;
    }

    const fragment = document.createDocumentFragment();
    activeReports.forEach((rep) => {
        const localTime = new Date(rep.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        const row = document.createElement("div");
        row.className = "server-row";

        const plateType = document.createElement("div");
        plateType.className = "server-plate-type";
        plateType.textContent = rep.plateType;

        const reportCode = document.createElement("div");
        reportCode.className = "server-violation report-code-pill";
        reportCode.textContent = rep.reportCode;

        const wrapper = document.createElement("div");
        wrapper.className = "server-plate-wrapper";
        const plate = document.createElement("div");
        plate.className = "server-plate";
        renderSplitPlateContent(plate, rep.plate, rep.plateType);
        plate.style.background = PLATE_COLORS[rep.plateType] || "#33373e";
        plate.style.color = PLATE_TEXT_COLORS[rep.plateType] || "#ffffff";
        wrapper.appendChild(plate);

        const actionCell = document.createElement("div");
        actionCell.className = "server-actions";
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "delete-report-btn";
        delBtn.innerHTML = '<i class="fas fa-trash"></i>';
        delBtn.onclick = (e) => { e.stopPropagation(); deleteSentReport(rep.id); };
        actionCell.appendChild(delBtn);

        const timeCell = document.createElement("span");
        timeCell.className = "getting-time";
        timeCell.textContent = localTime;

        row.append(plateType, reportCode, wrapper, actionCell, timeCell);
        row.onclick = () => openReportDetails(rep.id);
        fragment.appendChild(row);
    });
    listEl.appendChild(fragment);
    updateServerCategoryCounts();
}

function openReportDetails(reportId) {
    const rep = adminReports.find((item) => item.id === reportId);
    if (!rep) return showError("تعذر العثور على بيانات البلاغ");
    playKeyClick();
    const createdDate = new Date(rep.createdAt);
    const plateEl = document.getElementById("reportDetailPlate");
    if (plateEl) {
        renderSplitPlateContent(plateEl, rep.plate, rep.plateType);
        plateEl.style.background = PLATE_COLORS[rep.plateType] || "#33373e";
        plateEl.style.color = PLATE_TEXT_COLORS[rep.plateType] || "#ffffff";
    }

    document.getElementById("reportDetailRefCode").textContent = rep.referenceCode || "—";
    document.getElementById("reportDetailCodePill").textContent = rep.reportCode || "بلاغ";
    document.getElementById("reportDetailCode").textContent = rep.reportCode || "—";
    document.getElementById("reportDetailPlateType").textContent = rep.plateType || "—";
    document.getElementById("reportDetailVehicleName").textContent = rep.vehicleName || "غير محدد";
    document.getElementById("reportDetailVehicleColor").textContent = rep.vehicleColor || "غير محدد";
    document.getElementById("reportDetailVehicleModel").textContent = rep.vehicleModel || "غير محدد";
    document.getElementById("reportDetailVehicleCategory").textContent = rep.vehicle === "cars" ? "سيارة" : "دراجة نارية";
    document.getElementById("reportDetailCreatedBy").textContent = rep.createdByName ? `${rep.createdByName} (${rep.createdById || ""})` : (rep.createdById || "—");
    document.getElementById("reportDetailShiftLoc").textContent = rep.shiftLocation || "—";
    document.getElementById("reportDetailTime").textContent = createdDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    document.getElementById("reportDetailDate").textContent = createdDate.toLocaleDateString("ar-YE", { year: "numeric", month: "long", day: "numeric" });
    document.getElementById("reportDetailDescription").textContent = rep.description || "لا يوجد وصف إضافي";
    document.getElementById("reportDetailId").textContent = rep.id;

    document.getElementById("reportDetailDeleteBtn").onclick = () => { deleteSentReport(rep.id); closeReportDetails(); };
    navigateTo("report-details");
    activeDetailReportId = reportId;
}

function closeReportDetails() {
    activeDetailReportId = null;
    playKeyClick();
    switchServerCategory("reports", false);
    navigateTo("server");
}

let pendingDeleteId = null;
function deleteViolation(id) {
    const violation = violations.find((v) => v.id === id);
    if (!violation) return;
    if (!isWithinEditWindow(violation.createdAt)) return showError("انتهى وقت الحذف (5 دقائق)");
    pendingDeleteId = id;
    const modal = document.getElementById("deleteConfirmModal");
    const textEl = document.getElementById("confirmModalText");
    if (textEl) textEl.textContent = `هل تريد حذف المخالفة رقم ${violation.plate}؟`;
    modal?.classList.remove("hidden");
}

function closeDeleteConfirmModal() {
    document.getElementById("deleteConfirmModal")?.classList.add("hidden");
    pendingDeleteId = null;
}

document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("deleteConfirmModal");
    document.getElementById("confirmYesBtn")?.addEventListener("click", () => {
        if (pendingDeleteId) {
            const targetId = pendingDeleteId;
            const violation = violations.find((v) => v.id === targetId);
            if (violation) {
                violation.status = "Cancelled";
                violation.updatedAt = new Date().toISOString();
                saveToLocalStorage(); renderTable(); playKeyClick();
                showMessage(`تم حذف المخالفة رقم ${violation.plate}`);
                if (activeDetailViolationId === targetId) closeViolationDetails();
            }
        }
        closeDeleteConfirmModal();
    });
    document.getElementById("confirmNoBtn")?.addEventListener("click", closeDeleteConfirmModal);
    modal?.addEventListener("click", (e) => { if (e.target === modal) closeDeleteConfirmModal(); });
});

function editViolation(id) {
    const violation = violations.find((v) => v.id === id);
    if (!violation) return;
    if (!isWithinEditWindow(violation.createdAt)) return showError("انتهى وقت التعديل (5 دقائق)");

    entryMode = "violation";
    document.getElementById("btnModeViolation")?.classList.add("active-btn");
    document.getElementById("btnModeReport")?.classList.remove("active-btn");
    renderCodeButtons();

    editingViolationId = id; isEditing = true; currentVehicle = violation.vehicle;
    document.getElementById("btnCars")?.classList.toggle("active-btn", currentVehicle === "cars");
    document.getElementById("btnBikes")?.classList.toggle("active-btn", currentVehicle === "bikes");

    if (DOM.carsInput) DOM.carsInput.style.display = currentVehicle === "cars" ? "flex" : "none";
    if (DOM.bikesInput) DOM.bikesInput.style.display = currentVehicle === "bikes" ? "flex" : "none";

    selectedViolation = violation.violation;
    const allKeys = [...document.querySelectorAll(".key")];
    const matchedBtn = (violation.codeKey && allKeys.find((k) => k.dataset.key === violation.codeKey)) || allKeys.find((k) => k.dataset.value === violation.violation);
    selectedKey = matchedBtn?.dataset.key || "";
    DOM.cardInner?.classList.toggle("flipped", selectedKey.startsWith("back:"));

    allKeys.forEach((k) => {
        if (matchedBtn && k === matchedBtn) { k.classList.add("selected"); k.textContent = violation.violation; }
        else { k.classList.remove("selected"); k.innerHTML = k.dataset.originalHtml || k.dataset.value || ""; }
    });

    if (currentVehicle === "cars") {
        selectedType = violation.plateType; isGovernment = (selectedType === "حكومي");
        let picked = false;
        document.querySelectorAll(".color").forEach((c) => {
            if (!picked && c.dataset.type === violation.plateType) { picked = true; c.classList.add("selected"); c.textContent = selectedType; }
            else { c.classList.remove("selected"); c.innerHTML = c.dataset.originalHtml || ""; }
        });
        if (isGovernment) {
            DOM.floatGroup?.classList.add("hidden"); first?.classList.add("hidden"); second?.classList.add("full-width");
            if (second) second.value = violation.plate;
        } else {
            DOM.floatGroup?.classList.remove("hidden"); first?.classList.remove("hidden"); second?.classList.remove("full-width");
            const parts = violation.plate.split("|");
            if (second) second.value = parts[0]?.trim() || "";
            if (first) first.value = parts[1]?.trim() || "";
            updateGovernorateLabel();
        }
    } else {
        const parts = violation.plate.split("|");
        if (bikeNumbers) bikeNumbers.value = parts[0]?.trim() || "";
        if (bikeLetter) bikeLetter.value = parts[1]?.trim() || "";
    }

    updateDeckBreadcrumbs(); updateSaveButtonState(); switchDeckView("plateNum"); navigateTo("add");
    showMessage("قم بالتعديل ثم اضغط حفظ التعديل");
}

function setInputError(input, hasError) { input?.classList.toggle("input-error", hasError); }
function clearAllInputErrors() { [first, second, bikeLetter, bikeNumbers].forEach((i) => setInputError(i, false)); }

function resetForm() {
    entryMode = ""; currentVehicle = ""; selectedType = ""; selectedKey = ""; selectedViolation = "";
    reportDescription = ""; reportVehicleName = ""; reportVehicleColor = ""; reportVehicleModel = "";
    reportReadyToSend = false; isGovernment = false; editingViolationId = null; isEditing = false;

    document.getElementById("btnModeViolation")?.classList.remove("active-btn");
    document.getElementById("btnModeReport")?.classList.remove("active-btn");
    document.getElementById("btnCars")?.classList.remove("active-btn");
    document.getElementById("btnBikes")?.classList.remove("active-btn");
    if (DOM.vehicleStepHint) DOM.vehicleStepHint.textContent = "اختر نوع المركبة للمتابعة";

    DOM.cardInner?.classList.remove("flipped"); DOM.smartFlipBtn?.classList.remove("rotated");
    if (first) first.value = "";
    if (second) second.value = "";
    if (bikeLetter) bikeLetter.value = "";
    if (bikeNumbers) bikeNumbers.value = "";
    if (reportDescInput) reportDescInput.value = "";
    if (DOM.reportDescCounter) DOM.reportDescCounter.textContent = "0 / 220";
    if (reportVehicleNameInput) {
        reportVehicleNameInput.value = ""; reportVehicleNameInput.disabled = false; reportVehicleNameInput.readOnly = false;
        reportVehicleNameInput.required = false; reportVehicleNameInput.classList.remove("input-error", "is-grayed-out");
        reportVehicleNameInput.closest(".report-meta-field")?.classList.remove("is-grayed-out");
    }
    if (reportVehicleColorSelect) reportVehicleColorSelect.value = "";
    if (reportVehicleModelSelect) reportVehicleModelSelect.value = "";
    syncReportVehicleFields(); updateGovernorateLabel(); renderCodeButtons();
    document.querySelectorAll(".color").forEach((c) => { c.classList.remove("selected"); c.innerHTML = c.dataset.originalHtml || ""; });
    clearAllInputErrors(); updateDeckBreadcrumbs(); updateSaveButtonState(); switchDeckView("entryMode"); populateReportModelOptions();
}

function getFormData() {
    if (!hasEntryMode()) { switchDeckView("entryMode"); showError("اختر (مخالفة) أو (بلاغ) أولاً"); return null; }
    if (!hasSelectedVehicle()) { switchDeckView("vehicle"); showError("يجب اختيار نوع المركبة"); return null; }
    let plateNumber = "", typeForSave = "";

    if (currentVehicle === "cars") {
        if (!selectedType) { switchDeckView("plates"); showError("اختر نوع اللوحة"); return null; }
        typeForSave = selectedType;
        const r = Core.Rules.carPlate({ sep: first.value.trim(), num: second.value.trim(), government: isGovernment });
        if (!r.ok) { const t = r.field === "sep" ? first : second; setInputError(t, true); switchDeckView("plateNum"); t?.focus(); showError("أكمل الأرقام بشكل صحيح"); return null; }
        plateNumber = r.plate;
    } else {
        typeForSave = "دراجة نارية";
        const r = Core.Rules.bikePlate({ letter: bikeLetter.value.trim(), num: bikeNumbers.value.trim() });
        if (!r.ok) { const t = r.field === "letter" ? bikeLetter : bikeNumbers; setInputError(t, true); switchDeckView("plateNum"); t?.focus(); showError("أدخل حرف ورقم الدراجة"); return null; }
        plateNumber = r.plate;
    }

    const isBikeReport = entryMode === "report" && currentVehicle === "bikes";
    return {
        mode: entryMode, plate: plateNumber, plateType: typeForSave, vehicle: currentVehicle,
        codeKey: selectedKey, violation: selectedViolation,
        vehicleName: isBikeReport ? "دراجة" : sanitizeTextField(reportVehicleNameInput?.value || reportVehicleName || "", 35),
        vehicleColor: isBikeReport ? "" : sanitizeTextField(reportVehicleColorSelect?.value || reportVehicleColor || "", 20),
        vehicleModel: isBikeReport ? "" : sanitizeTextField(reportVehicleModelSelect?.value || reportVehicleModel || "", 10),
        description: sanitizeTextField(reportDescInput?.value || reportDescription || "", 220)
    };
}

const generateId = Core.uid;

class Violation {
    constructor(formData, session) {
        const nowIso = new Date().toISOString();
        const accId = session?.id || "000000";
        this.id = generateId();
        this.referenceCode = Core.Accounts.buildReferenceCode({ kind: "violation", accountId: accId, existingRecords: violations, dateInput: nowIso });
        this.createdById = accId;
        this.createdByName = session?.fullName || "";
        this.shiftLocation = session?.shiftLocationLabel || "";
        this.plate = formData.plate;
        this.plateType = formData.plateType;
        this.vehicle = formData.vehicle;
        this.codeKey = formData.codeKey || "";
        this.violation = formData.violation;
        this.status = "Pending";
        this.createdAt = nowIso;
        this.updatedAt = null;
    }
}

const ViolationService = {
    add(v) { violations.push(v); },
    update(v) { const i = violations.findIndex((x) => x.id === v.id); if (i !== -1) violations[i] = v; },
    save(v) {
        if (isEditing) {
            v.id = editingViolationId;
            const orig = violations.find((x) => x.id === editingViolationId);
            if (orig) { v.createdAt = orig.createdAt; v.referenceCode = orig.referenceCode; v.createdById = orig.createdById; v.createdByName = orig.createdByName; v.shiftLocation = orig.shiftLocation; }
            v.updatedAt = new Date().toISOString();
            this.update(v);
            isEditing = false; editingViolationId = null;
        } else this.add(v);
        saveToLocalStorage(); renderTable();
    }
};

function isDuplicatePlate(plate, vehicle, excludeId = null) {
    return Core.Rules.isDuplicateToday(violations, { plate, vehicle }, excludeId);
}

function saveData() {
    if (!isStepSequenceComplete()) { showError("أكمل الخطوات المطلوبة أولاً"); return; }
    const formData = getFormData();
    if (!formData) return;
    const session = loadSavedOfficerSession();

    if (formData.mode === "report") {
        if (activeDeckView !== "reportDesc") {
            reportReadyToSend = true; playKeyClick(); switchDeckView("reportDesc");
            setTimeout(() => (currentVehicle === "cars" ? reportVehicleNameInput : reportDescInput)?.focus(), 180);
            return;
        }
        const nowIso = new Date().toISOString();
        const accId = session?.id || "000000";
        const refCode = Core.Accounts.buildReferenceCode({ kind: "report", accountId: accId, existingRecords: adminReports, dateInput: nowIso });
        adminReports.unshift({
            id: "rep-" + generateId(), referenceCode: refCode, createdById: accId,
            createdByName: session?.fullName || "رجل مرور", shiftLocation: session?.shiftLocationLabel || "",
            plate: formData.plate, plateType: formData.plateType, vehicle: formData.vehicle, codeKey: formData.codeKey,
            reportCode: formData.violation, vehicleName: formData.vehicleName, vehicleColor: formData.vehicleColor,
            vehicleModel: formData.vehicleModel, description: formData.description,
            senderSector: session?.shiftGovName || session?.govName || "غير محدد", senderOfficer: session?.fullName || accId,
            adminApproved: false, targetSectors: [], createdAt: nowIso
        });
        saveSentReports(); renderSentReportsTable(); showMessage(`تم إرسال البلاغ (${refCode})`); playSuccessChime();
        resetForm(); switchServerCategory("reports", false); navigateTo("server");
        return;
    }

    if (isDuplicatePlate(formData.plate, currentVehicle, isEditing ? editingViolationId : null)) {
        showError("تم تسجيل مخالفة لنفس اللوحة اليوم"); return;
    }
    if (isEditing) {
        const orig = violations.find((v) => v.id === editingViolationId);
        if (!orig || !isWithinEditWindow(orig.createdAt)) { showError("انتهى وقت التعديل (5 دقائق)"); resetForm(); return; }
    }

    const violation = new Violation(formData, session);
    ViolationService.save(violation);
    showMessage(`تم حفظ المخالفة (${violation.referenceCode})`); playSuccessChime();
    resetForm(); switchServerCategory("violations", false); navigateTo("server");
}

// ---------------- أوامر التحكم والأفراد ----------------
let currentCmdFilter = "all";
let hqCommands = [];

function loadHqCommands() { hqCommands = Core.Repo.list(HQ_COMMANDS_KEY); renderHqCommands(); }
function saveHqCommands() { Core.Repo.set(HQ_COMMANDS_KEY, hqCommands); }
function refreshOfficerCommands() { playKeyClick(); loadHqCommands(); showMessage("تم تحديث الأوامر"); }
function filterHqCommands(filterType) {
    currentCmdFilter = filterType;
    document.querySelectorAll(".hq-tab").forEach((t) => t.classList.toggle("active", t.dataset.cmdFilter === filterType));
    playKeyClick(); renderHqCommands();
}
function acknowledgeHqCommand(id) {
    const c = hqCommands.find((x) => x.id === id);
    if (c) { c.acknowledged = true; saveHqCommands(); renderHqCommands(); playKeyClick(); showMessage("تم تأكيد الاستلام"); }
}
function completeHqCommand(id) {
    const c = hqCommands.find((x) => x.id === id);
    if (c) { c.acknowledged = true; c.completed = true; saveHqCommands(); renderHqCommands(); playSuccessChime(); showMessage("تم تأكيد التنفيذ"); }
}

function isCommandVisibleForOfficer(cmd) {
    const session = loadSavedOfficerSession();
    if (!session) return false;
    if (Array.isArray(cmd.targetOfficerIds) && cmd.targetOfficerIds.length > 0) {
        return cmd.targetOfficerIds.includes(session.id);
    }
    if (!Array.isArray(cmd.targetSectors) || cmd.targetSectors.length === 0) return true;
    const activeSector = (session.shiftGovName || session.govName || session.sector || "").trim();
    if (!activeSector || !cmd.targetSectors.includes(activeSector)) return false;
    if (cmd.targetDistrict && String(cmd.targetDistrict).trim()) {
        const activeDistrict = (session.shiftDistrictName || session.districtName || "").trim();
        return activeDistrict === String(cmd.targetDistrict).trim();
    }
    return true;
}

function renderHqCommands() {
    const listEl = document.getElementById("hqCommandsList");
    const countEl = document.getElementById("hqPendingCount");
    const sectorBadge = document.getElementById("dashboardSectorBadge");
    if (!listEl) return;

    const session = loadSavedOfficerSession();
    const activeShiftLabel = session?.shiftLocationLabel || session?.govName || "غير محدد";
    if (sectorBadge) sectorBadge.textContent = activeShiftLabel;

    const sectorCommands = hqCommands.filter(isCommandVisibleForOfficer);
    const pendingCount = sectorCommands.filter((c) => !c.completed).length;

    if (countEl) {
        countEl.textContent = pendingCount > 0 ? `${pendingCount} نشط` : "مكتمل";
        countEl.classList.toggle("all-done", pendingCount === 0);
    }

    let filtered = [...sectorCommands];
    if (currentCmdFilter === "pending") filtered = filtered.filter((c) => !c.completed);
    else if (currentCmdFilter === "completed") filtered = filtered.filter((c) => c.completed);

    listEl.innerHTML = "";
    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="hq-empty"><i class="fas fa-clipboard-check fa-2x"></i><p>لا توجد أوامر موجهة حالياً</p></div>`;
        return;
    }

    const E = Core.esc;
    filtered.forEach((cmd) => {
        const card = document.createElement("div");
        card.className = `hq-cmd-card priority-${E(cmd.priority)} ${cmd.completed ? "is-completed" : ""}`;
        const badgeClass = cmd.priority === "urgent" ? "badge-urgent" : (cmd.priority === "warning" ? "badge-warning" : "badge-normal");
        const actionHtml = cmd.completed
            ? `<span class="hq-status-done"><i class="fas fa-check-double"></i> تم التنفيذ</span>`
            : `${!cmd.acknowledged ? `<button type="button" class="hq-action-btn btn-ack" data-action="ack" data-id="${E(cmd.id)}"><i class="fas fa-eye"></i> استلام</button>` : ""}
               <button type="button" class="hq-action-btn btn-done" data-action="done" data-id="${E(cmd.id)}"><i class="fas fa-check"></i> تم التنفيذ</button>`;

        card.innerHTML = `
            <div class="hq-cmd-top"><span class="hq-priority-badge ${badgeClass}">${E(cmd.priorityLabel || "تعميم")}</span><span class="hq-cmd-time"><i class="far fa-clock"></i> ${E(cmd.time)}</span></div>
            <h4 class="hq-cmd-title">${E(cmd.title)}</h4>
            <p class="hq-cmd-body">${E(cmd.body)}</p>
            <div class="hq-cmd-footer"><span class="hq-cmd-sender"><i class="fas fa-shield-alt"></i> ${E(cmd.sender)}</span><div class="hq-cmd-actions">${actionHtml}</div></div>
        `;
        listEl.appendChild(card);
    });
}

// ---------------- إمكانيات الضابط ----------------
function initOfficerWorkspace() {
    const session = loadSavedOfficerSession();
    if (!session || session.role !== "officer") return;

    const areaText = [session.govName, session.districtName, session.subAreaName].filter(Boolean).join(" - ");
    document.getElementById("officerRegionBadge").textContent = `منطقتك المعين فيها: ${areaText || "—"}`;

    const scopedBox = document.getElementById("subScopedAreaSelectors");
    if (scopedBox) {
        const subAreas = Core.Accounts.getSubAreas(session.govCode, session.districtCode);
        scopedBox.innerHTML = `
            <div style="font-size:11px; color:var(--text-muted);">المحافظة: <strong>${Core.esc(session.govName)}</strong> | المديرية: <strong>${Core.esc(session.districtName)}</strong></div>
            <select id="subScopedSubAreaSelect" class="login-select" onchange="refreshOfficerSubPreview()">
                ${subAreas.map((s) => `<option value="${Core.esc(s.code)}">${Core.esc(s.name)} (${Core.esc(s.code)})</option>`).join("")}
            </select>
        `;
    }
    refreshOfficerSubPreview();
    renderOfficerSubordinatesAndOrders();
}

function refreshOfficerSubPreview() {
    const session = loadSavedOfficerSession();
    const subCode = document.getElementById("subScopedSubAreaSelect")?.value || session?.subAreaCode || "1";
    const previewEl = document.getElementById("subGeneratedCodePreview");
    if (!session || !previewEl) return;
    const prefix4 = `${session.govCode}${session.districtCode}${subCode}`;
    const seq = Core.Accounts.nextSequenceForPrefix(getSystemAccounts(), prefix4);
    previewEl.textContent = Core.Accounts.buildAccountNumber({ govCode: session.govCode, districtCode: session.districtCode, subAreaCode: subCode, officerSeq: seq });
}

function handleOfficerCreateSubordinate(e) {
    e.preventDefault();
    const session = loadSavedOfficerSession();
    if (!session || session.role !== "officer") return;

    const fullName = sanitizeTextField(document.getElementById("subFullNameInput")?.value, 80);
    const password = sanitizeTextField(document.getElementById("subPasswordInput")?.value || "1234", 32);
    const subCode = document.getElementById("subScopedSubAreaSelect")?.value || session.subAreaCode || "1";
    if (!fullName) return showError("أدخل الاسم الرباعي للفرد");
    if (password.length < 4) return showError("رمز المرور 4 خانات على الأقل");

    const prefix4 = `${session.govCode}${session.districtCode}${subCode}`;
    const seq = Core.Accounts.nextSequenceForPrefix(getSystemAccounts(), prefix4);
    const newId = Core.Accounts.buildAccountNumber({ govCode: session.govCode, districtCode: session.districtCode, subAreaCode: subCode, officerSeq: seq });

    const accounts = getSystemAccounts();
    if (accounts.some((a) => a.id === newId)) return showError("تعذر توليد رقم فريد");

    const subObj = Core.Accounts.getSubAreaByCode(session.govCode, session.districtCode, subCode);
    accounts.unshift({
        id: newId, password, role: "field", active: true, fullName,
        supervisorId: session.id, supervisorName: session.fullName,
        govCode: session.govCode, govName: session.govName,
        districtCode: session.districtCode, districtName: session.districtName,
        subAreaCode: subCode, subAreaName: subObj?.name || session.subAreaName || "",
        sector: session.govName, createdAt: new Date().toISOString()
    });

    saveSystemAccounts(accounts);
    document.getElementById("officerCreateSubForm")?.reset();
    document.getElementById("subPasswordInput").value = "1234";
    refreshOfficerSubPreview();
    renderOfficerSubordinatesAndOrders();
    renderOfficerPersonnelTable();
    playSuccessChime();
    showMessage(`تم إنشاء حساب الفرد (${newId}) ضمن منطقتك`);
}

function renderOfficerSubordinatesAndOrders() {
    const session = loadSavedOfficerSession();
    if (!session || session.role !== "officer") return;

    const E = Core.esc;
    const subs = Core.Accounts.getSubordinatesForOfficer(session, getSystemAccounts());

    const badge = document.getElementById("officerSubsCountBadge");
    if (badge) badge.textContent = `${subs.length} فرد`;

    const targetsBox = document.getElementById("officerOrderTargetsList");
    if (targetsBox) {
        targetsBox.innerHTML = subs.map((s) => `
            <label class="login-remember-pill" style="justify-content:flex-start; width:100%;">
                <input type="checkbox" name="officerOrderTarget" value="${E(s.id)}">
                <span>${E(s.fullName)} (${E(s.id)}) — ${E(s.subAreaName || "")}</span>
            </label>
        `).join("");
    }
}

function openSubordinateDetails(subId) {
    const E = Core.esc;
    const acc = getSystemAccounts().find((a) => a.id === subId);
    if (!acc) return showError("تعذر العثور على بيانات الفرد");

    const liveShift = getActiveShiftsMap().get(acc.id);
    const sShifts = Core.Repo.list(SHIFT_LOGS_KEY).filter((l) => l.accountId === acc.id);
    const sViolations = violations.filter((v) => v.createdById === acc.id && v.status !== "Cancelled").sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const sReports = adminReports.filter((r) => r.createdById === acc.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const todayStr = new Date().toDateString();
    const todayActions =
        sViolations.filter((v) => new Date(v.createdAt).toDateString() === todayStr).length +
        sReports.filter((r) => new Date(r.createdAt).toDateString() === todayStr).length;

    document.getElementById("subDetailId").textContent = acc.id;
    const statusPill = document.getElementById("subDetailLiveStatus");
    if (statusPill) {
        statusPill.textContent = liveShift ? `نشط الآن: ${liveShift.shiftLocationLabel || "في الميدان"}` : "غير نشط حالياً";
        statusPill.classList.toggle("expired", !liveShift);
    }

    document.getElementById("subDetailGrid").innerHTML = `
        <div class="detail-item detail-item-full"><span class="detail-label">الاسم الرباعي</span><span class="detail-value">${E(acc.fullName)}</span></div>
        <div class="detail-item"><span class="detail-label">المنطقة المعيّن لها</span><span class="detail-value">${E([acc.govName, acc.districtName, acc.subAreaName].filter(Boolean).join(" - ") || "—")}</span></div>
        <div class="detail-item"><span class="detail-label">حركة اليوم</span><span class="detail-value">${todayActions} عملية</span></div>
        <div class="detail-item"><span class="detail-label">إجمالي المخالفات</span><span class="detail-value">${sViolations.length}</span></div>
        <div class="detail-item"><span class="detail-label">إجمالي البلاغات</span><span class="detail-value">${sReports.length}</span></div>
        <div class="detail-item"><span class="detail-label">سجل الورديات</span><span class="detail-value">${sShifts.length} وردية</span></div>
        <div class="detail-item"><span class="detail-label">حالة الحساب</span><span class="detail-value">${acc.active === false ? "معطّل" : "مفعّل"}</span></div>
    `;

    document.getElementById("subDetailShiftsList").innerHTML = sShifts.length
        ? sShifts.map((sh) => `<div class="session-row"><span class="session-val">${E(sh.shiftLocationLabel || sh.govName || "—")}</span><span class="session-label ltr-val">${E(new Date(sh.startedAt).toLocaleString("ar-YE"))}</span></div>`).join("")
        : `<p style="font-size:12px; color:var(--text-muted);">لا توجد ورديات مسجلة</p>`;

    document.getElementById("subDetailViolationsList").innerHTML = sViolations.length
        ? sViolations.map((v) => `<div class="session-row" onclick="openViolationDetails('${E(v.id)}')" style="cursor:pointer;"><span>${E(v.violation)} — <strong>${E(v.plate)}</strong></span><span class="ltr-val" style="font-size:11px; color:var(--accent);">${E(v.referenceCode || v.id)}</span></div>`).join("")
        : `<p style="font-size:12px; color:var(--text-muted);">لا توجد مخالفات</p>`;

    document.getElementById("subDetailReportsList").innerHTML = sReports.length
        ? sReports.map((r) => `<div class="session-row" onclick="openReportDetails('${E(r.id)}')" style="cursor:pointer;"><span>${E(r.reportCode)} — <strong>${E(r.plate)}</strong></span><span class="ltr-val" style="font-size:11px; color:var(--accent);">${E(r.referenceCode || r.id)}</span></div>`).join("")
        : `<p style="font-size:12px; color:var(--text-muted);">لا توجد بلاغات</p>`;

    navigateTo("officer-personnel-details");
}

function toggleOfficerSubCheckboxes(checked) {
    document.querySelectorAll('input[name="officerOrderTarget"]').forEach((cb) => { cb.checked = checked; });
}

function handleOfficerDispatchOrder(e) {
    e.preventDefault();
    const session = loadSavedOfficerSession();
    if (!session || session.role !== "officer") return;

    const title = sanitizeTextField(document.getElementById("offOrderTitleInput")?.value, 100);
    const body = sanitizeTextField(document.getElementById("offOrderBodyInput")?.value, 500);
    const selectedIds = [...document.querySelectorAll('input[name="officerOrderTarget"]:checked')].map((el) => el.value);

    if (!title || !body) return showError("أدخل عنوان الأمر وتفاصيله");
    if (!selectedIds.length) return showError("اختر فرداً واحداً أو عدة أفراد");

    const cmds = Core.Repo.list(HQ_COMMANDS_KEY);
    cmds.unshift({
        id: "cmd-off-" + Core.uid(), priority: "warning", priorityLabel: "أمر ضابط مباشر",
        title, body, sender: `${session.fullName} (${session.id})`, targetOfficerIds: selectedIds, targetSectors: [],
        time: new Date().toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" }),
        acknowledged: false, completed: false
    });
    Core.Repo.set(HQ_COMMANDS_KEY, cmds);
    document.getElementById("officerDispatchForm")?.reset();
    playSuccessChime(); showMessage(`تم توجيه الأمر إلى (${selectedIds.length}) من الأفراد`);
}

// ---------------- الإدارة العامة: الحسابات والمراقبة والتعديل والأوامر ----------------
function initCreateAccountForm() {
    const govSel = document.getElementById("accGovSelect");
    if (!govSel) return;
    govSel.innerHTML = '<option value="">اختر المحافظة</option>';
    Core.Accounts.REGIONS.forEach((reg) => {
        const opt = document.createElement("option");
        opt.value = reg.code; opt.textContent = `${reg.name} (${reg.code})`;
        govSel.appendChild(opt);
    });
    document.getElementById("accDistrictGroup")?.classList.add("hidden");
    document.getElementById("accSubAreaGroup")?.classList.add("hidden");
    document.getElementById("generatedAccountPreviewBox")?.classList.add("hidden");
}

function onCreateAccGovChange() {
    const govCode = document.getElementById("accGovSelect")?.value || "";
    const distGroup = document.getElementById("accDistrictGroup");
    const distSel = document.getElementById("accDistrictSelect");
    const subSel = document.getElementById("accSubAreaSelect");
    if (!distSel || !subSel) return;
    distSel.innerHTML = '<option value="">اختر المديرية</option>';
    subSel.innerHTML = '<option value="">اختر القسم / العزلة / الحارة</option>';
    document.getElementById("accSubAreaGroup")?.classList.add("hidden");
    document.getElementById("generatedAccountPreviewBox")?.classList.add("hidden");
    if (!govCode) { distGroup?.classList.add("hidden"); return; }
    Core.Accounts.getDistricts(govCode).forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.code; opt.textContent = `${d.name} (${d.code})`;
        distSel.appendChild(opt);
    });
    distGroup?.classList.remove("hidden");
}

function onCreateAccDistrictChange() {
    const govCode = document.getElementById("accGovSelect")?.value || "";
    const distCode = document.getElementById("accDistrictSelect")?.value || "";
    const subGroup = document.getElementById("accSubAreaGroup");
    const subSel = document.getElementById("accSubAreaSelect");
    const seqInput = document.getElementById("accSeqInput");
    if (!subSel) return;
    subSel.innerHTML = '<option value="">اختر القسم / العزلة / الحارة</option>';
    document.getElementById("generatedAccountPreviewBox")?.classList.add("hidden");
    if (!govCode || !distCode) { subGroup?.classList.add("hidden"); return; }
    Core.Accounts.getSubAreas(govCode, distCode).forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.code; opt.textContent = `${s.name} (${s.code})`;
        subSel.appendChild(opt);
    });
    subGroup?.classList.remove("hidden");
    if (seqInput) seqInput.value = Core.Accounts.nextSequenceForPrefix(getSystemAccounts(), `${govCode}${distCode}1`);
}

function refreshGeneratedAccountPreview() {
    const govCode = document.getElementById("accGovSelect")?.value || "";
    const distCode = document.getElementById("accDistrictSelect")?.value || "";
    const subCode = document.getElementById("accSubAreaSelect")?.value || "";
    const previewBox = document.getElementById("generatedAccountPreviewBox");
    const codeText = document.getElementById("generatedAccountCodeText");
    const seqInput = document.getElementById("accSeqInput");
    if (!govCode || !distCode || !subCode) { previewBox?.classList.add("hidden"); return; }

    let seq = (seqInput?.value || "").replace(/\D/g, "");
    if (!seq) { seq = Core.Accounts.nextSequenceForPrefix(getSystemAccounts(), `${govCode}${distCode}${subCode}`); if (seqInput) seqInput.value = seq; }
    if (codeText) codeText.textContent = Core.Accounts.buildAccountNumber({ govCode, districtCode: distCode, subAreaCode: subCode, officerSeq: seq }) || "—";
    previewBox?.classList.remove("hidden");
}

function handleCreateAccountSubmit(e) {
    e.preventDefault();
    const fullName = sanitizeTextField(document.getElementById("accFullNameInput")?.value, 80);
    const supervisorName = sanitizeTextField(document.getElementById("accSupervisorInput")?.value, 80);
    const role = document.getElementById("accRoleSelect")?.value || "field";
    const password = sanitizeTextField(document.getElementById("accPasswordInput")?.value, 32);
    const govCode = document.getElementById("accGovSelect")?.value || "";
    const distCode = document.getElementById("accDistrictSelect")?.value || "";
    const subCode = document.getElementById("accSubAreaSelect")?.value || "";
    const seqRaw = (document.getElementById("accSeqInput")?.value || "").replace(/\D/g, "").padStart(2, "0").slice(-2);

    if (!fullName || !supervisorName || !govCode || !distCode || !subCode) return showError("أكمل جميع الحقول واختيارات المنطقة");
    if (password.length < 4) return showError("رمز المرور 4 خانات على الأقل");

    const accountId = Core.Accounts.buildAccountNumber({ govCode, districtCode: distCode, subAreaCode: subCode, officerSeq: seqRaw || "01" });
    if (!accountId || accountId.length !== 6) return showError("تعذر توليد رقم حساب صحيح");

    const accounts = getSystemAccounts();
    if (accounts.some((a) => a.id === accountId)) return showError(`رقم الحساب (${accountId}) مستخدم مسبقاً`);

    const reg = Core.Accounts.getRegionByCode(govCode);
    const dist = Core.Accounts.getDistrictByCode(govCode, distCode);
    const sub = Core.Accounts.getSubAreaByCode(govCode, distCode, subCode);

    accounts.unshift({
        id: accountId, password, role, active: true, fullName, supervisorName,
        department: role !== "field" ? `${reg?.name || ""} — ${dist?.name || ""}` : "",
        govCode, govName: reg?.name || "", districtCode: distCode, districtName: dist?.name || "",
        subAreaCode: subCode, subAreaName: sub?.name || "", sector: reg?.name || "", createdAt: new Date().toISOString()
    });
    saveSystemAccounts(accounts);
    document.getElementById("createAccountForm")?.reset();
    document.getElementById("accPasswordInput").value = "1234";
    initCreateAccountForm(); renderRegisteredAccounts(); playSuccessChime();
    showMessage(`تم إنشاء الحساب رقم (${accountId})`);
}

function toggleAccountActive(accountId) {
    const accounts = getSystemAccounts();
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;
    acc.active = acc.active === false ? true : false;
    saveSystemAccounts(accounts); renderRegisteredAccounts(); renderAdminMonitorCenter();
    showMessage(acc.active ? `تم تفعيل الحساب (${acc.id})` : `تم تعطيل الحساب (${acc.id})`);
}

function editAccountDetails(accountId) {
    const accounts = getSystemAccounts();
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const rawName = prompt("تعديل الاسم الرباعي:", acc.fullName);
    if (rawName === null) return;
    const rawSup = prompt("تعديل الضابط المباشر / المسؤول:", acc.supervisorName || "");
    if (rawSup === null) return;
    const nextName = sanitizeTextField(rawName, 80);
    const nextSup = sanitizeTextField(rawSup, 80);
    if (!nextName) return showError("لا يمكن أن يكون الاسم فارغاً");
    acc.fullName = nextName;
    acc.supervisorName = nextSup;
    saveSystemAccounts(accounts); renderRegisteredAccounts(); renderAdminMonitorCenter();
    showMessage(`تم تحديث الحساب (${acc.id})`);
}

function renderRegisteredAccounts() {
    const listEl = document.getElementById("registeredAccountsList");
    const badgeEl = document.getElementById("accountsTotalBadge");
    const accounts = getSystemAccounts();
    if (badgeEl) badgeEl.textContent = `${accounts.length} حساب`;
    if (!listEl) return;

    const E = Core.esc;
    const roleMap = { admin: "إدارة عامة", officer: "ضابط", field: "فرد ميداني" };
    listEl.innerHTML = accounts.map((acc) => {
        const loc = [acc.govName, acc.districtName, acc.subAreaName].filter(Boolean).join(" - ");
        const isActive = acc.active !== false;
        return `
            <div class="session-row" style="flex-direction:column; align-items:flex-start; gap:4px; padding:8px; border-bottom:1px solid var(--border-color);">
                <div style="display:flex; justify-content:space-between; width:100%;">
                    <strong class="ltr-val" style="color:var(--accent);">${E(acc.id)}</strong>
                    <span style="font-size:11px; color:${isActive ? "#10b981" : "#ef4444"};">${E(roleMap[acc.role] || acc.role)} — ${isActive ? "مفعّل" : "معطّل"}</span>
                </div>
                <span style="font-size:12px;">${E(acc.fullName)}</span>
                <span style="font-size:11px; color:var(--text-muted);">المنطقة: ${E(loc)} | المسؤول: ${E(acc.supervisorName)}</span>
                <div style="display:flex; gap:6px; margin-top:4px;">
                    <button type="button" class="hq-action-btn btn-ack" onclick="editAccountDetails('${E(acc.id)}')">تعديل</button>
                    <button type="button" class="hq-action-btn btn-done" onclick="toggleAccountActive('${E(acc.id)}')">${isActive ? "تعطيل" : "تفعيل"}</button>
                </div>
            </div>
        `;
    }).join("");
}

function adminEditViolation(violationId) {
    const list = Core.Repo.list("violations");
    const v = list.find((x) => x.id === violationId);
    if (!v) return;
    const rawType = prompt("تعديل نوع المخالفة:", v.violation);
    if (rawType === null) return;
    const rawPlate = prompt("تعديل رقم اللوحة:", v.plate);
    if (rawPlate === null) return;
    const nextType = sanitizeTextField(rawType, 60);
    const nextPlate = sanitizeTextField(rawPlate, 30);
    if (nextType) v.violation = nextType;
    if (nextPlate) v.plate = nextPlate;
    v.updatedAt = new Date().toISOString();
    Core.Repo.set("violations", list); violations = list;
    renderTable(); renderAdminInbox(); renderAdminMonitorCenter();
    showMessage(`تم تعديل المخالفة (${v.referenceCode || v.id})`);
}

function adminEditReport(reportId) {
    const list = Core.Repo.list(ADMIN_REPORTS_KEY);
    const rep = list.find((x) => x.id === reportId);
    const panel = document.getElementById("adminReportEditPanel");
    if (!rep || !panel) return;

    const E = Core.esc;
    const allReportCodes = [...REPORT_CODES.front, ...REPORT_CODES.back].map((i) => i.value);
    const plateTypes = Object.keys(PLATE_COLORS);
    const colors = ["أبيض", "أسود", "فضي", "رمادي", "أزرق", "أحمر", "أخضر", "ذهبي", "بيج", "بني", "كحلي", "رصاصي"];

    panel.innerHTML = `
        <div class="profile-section-title">
            <i class="fas fa-sliders-h"></i>
            <span>تعديل بيانات البلاغ (${E(rep.referenceCode || rep.id)})</span>
        </div>
        <form id="adminFullReportEditForm" style="display:flex; flex-direction:column; gap:8px;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <div>
                    <label class="login-label" style="font-size:11px;">نوع البلاغ</label>
                    <select id="editRepCodeSel" class="login-select">
                        ${allReportCodes.map((c) => `<option value="${E(c)}" ${rep.reportCode === c ? "selected" : ""}>${E(c)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="login-label" style="font-size:11px;">نوع اللوحة</label>
                    <select id="editRepPlateTypeSel" class="login-select">
                        ${plateTypes.map((pt) => `<option value="${E(pt)}" ${rep.plateType === pt ? "selected" : ""}>${E(pt)}</option>`).join("")}
                    </select>
                </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <div>
                    <label class="login-label" style="font-size:11px;">رقم اللوحة</label>
                    <input type="text" id="editRepPlateInp" class="login-input" value="${E(rep.plate || "")}" required>
                </div>
                <div>
                    <label class="login-label" style="font-size:11px;">اسم المركبة</label>
                    <input type="text" id="editRepVehNameInp" class="login-input" value="${E(rep.vehicleName || "")}">
                </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <div>
                    <label class="login-label" style="font-size:11px;">لون المركبة</label>
                    <select id="editRepVehColorSel" class="login-select">
                        <option value="">غير محدد</option>
                        ${colors.map((col) => `<option value="${E(col)}" ${rep.vehicleColor === col ? "selected" : ""}>${E(col)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="login-label" style="font-size:11px;">موديل المركبة</label>
                    <input type="text" id="editRepVehModelInp" class="login-input" value="${E(rep.vehicleModel || "")}" placeholder="مثال: 2022">
                </div>
            </div>
            <div>
                <label class="login-label" style="font-size:11px;">موقع الوردية / القطاع</label>
                <input type="text" id="editRepShiftLocInp" class="login-input" value="${E(rep.shiftLocation || rep.senderSector || "")}">
            </div>
            <div>
                <label class="login-label" style="font-size:11px;">وصف البلاغ</label>
                <textarea id="editRepDescInp" class="report-desc-textarea" rows="3">${E(rep.description || "")}</textarea>
            </div>
            <div style="display:flex; gap:8px; margin-top:4px;">
                <button type="submit" class="login-submit-btn" style="flex:1;">
                    <i class="fas fa-save"></i>
                    <span>حفظ جميع التعديلات</span>
                </button>
                <button type="button" class="confirm-btn no-btn" style="padding:10px 14px;" onclick="closeAdminReportEditPanel()">
                    إلغاء
                </button>
            </div>
        </form>
    `;

    panel.classList.remove("hidden");
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });

    document.getElementById("adminFullReportEditForm")?.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const freshList = Core.Repo.list(ADMIN_REPORTS_KEY);
        const target = freshList.find((x) => x.id === reportId);
        if (!target) return;

        const nextCode = sanitizeTextField(document.getElementById("editRepCodeSel")?.value, 60) || target.reportCode;
        const nextPlateType = sanitizeTextField(document.getElementById("editRepPlateTypeSel")?.value, 30) || target.plateType;
        const nextPlate = sanitizeTextField(document.getElementById("editRepPlateInp")?.value, 30);
        const nextVehName = sanitizeTextField(document.getElementById("editRepVehNameInp")?.value, 35);
        const nextVehColor = sanitizeTextField(document.getElementById("editRepVehColorSel")?.value, 20);
        const nextVehModel = sanitizeTextField(document.getElementById("editRepVehModelInp")?.value, 10);
        const nextShiftLoc = sanitizeTextField(document.getElementById("editRepShiftLocInp")?.value, 80);
        const nextDesc = sanitizeTextField(document.getElementById("editRepDescInp")?.value, 220);

        if (!nextPlate) return showError("أدخل رقم اللوحة");

        target.reportCode = nextCode;
        target.plateType = nextPlateType;
        target.plate = nextPlate;
        target.vehicleName = nextVehName;
        target.vehicleColor = nextVehColor;
        target.vehicleModel = nextVehModel;
        target.shiftLocation = nextShiftLoc;
        target.senderSector = nextShiftLoc || target.senderSector;
        target.description = nextDesc;
        target.updatedAt = new Date().toISOString();

        Core.Repo.set(ADMIN_REPORTS_KEY, freshList);
        adminReports = freshList;
        closeAdminReportEditPanel();

        renderSentReportsTable();
        renderAdminInbox();
        renderAdminMonitorCenter();
        openAdminDetails("report", target.id);
        playSuccessChime();
        showMessage(`تم حفظ تعديلات البلاغ (${target.referenceCode || target.id})`);
    });
}

function closeAdminReportEditPanel() {
    const panel = document.getElementById("adminReportEditPanel");
    if (!panel) return;
    panel.classList.add("hidden");
    panel.innerHTML = "";
}

function renderAdminMonitorCenter() {
    const E = Core.esc;
    const accounts = getSystemAccounts();
    const allViolations = violations.filter((v) => v.status !== "Cancelled");
    const allReports = [...adminReports];
    const activeShifts = getActiveShiftsMap();
    const cmds = Core.Repo.list(HQ_COMMANDS_KEY);

    document.getElementById("admLiveViolations").textContent = String(allViolations.length);
    document.getElementById("admLiveReports").textContent = String(allReports.length);
    document.getElementById("admLiveActiveUsers").textContent = String(activeShifts.size);
    document.getElementById("admLiveCommands").textContent = String(cmds.length);

    const watchSel = document.getElementById("adminWatchUserSelect");
    if (watchSel && watchSel.options.length !== accounts.length) {
        watchSel.innerHTML = accounts.map((a) => `<option value="${E(a.id)}">${E(a.fullName)} (${E(a.id)}) — ${E(a.role)}</option>`).join("");
    }
    renderWatchedUserCard();

    const govSel = document.getElementById("admFilterGov");
    if (govSel && govSel.options.length === 1) {
        Core.Accounts.REGIONS.forEach((r) => { govSel.innerHTML += `<option value="${E(r.name)}">${E(r.name)}</option>`; });
    }

    const q = (document.getElementById("admFilterQuery")?.value || "").trim().toLowerCase();
    const govFilter = document.getElementById("admFilterGov")?.value || "";
    const roleFilter = document.getElementById("admFilterRole")?.value || "";
    const kindFilter = document.getElementById("admFilterKind")?.value || "all";
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const combined = [];

    if (kindFilter === "all" || kindFilter === "violation") {
        allViolations.forEach((v) => combined.push({
            kind: "مخالفة", code: v.referenceCode || v.id, title: `${v.violation} — لوحة (${v.plate})`,
            ownerId: v.createdById, ownerName: v.createdByName || accById.get(v.createdById)?.fullName || v.createdById,
            role: accById.get(v.createdById)?.role || "field", gov: v.shiftLocation || accById.get(v.createdById)?.govName || "",
            rawId: v.id, rawType: "violation"
        }));
    }
    if (kindFilter === "all" || kindFilter === "report") {
        allReports.forEach((r) => combined.push({
            kind: "بلاغ", code: r.referenceCode || r.id, title: `${r.reportCode} — لوحة (${r.plate})`,
            ownerId: r.createdById, ownerName: r.createdByName || accById.get(r.createdById)?.fullName || r.createdById,
            role: accById.get(r.createdById)?.role || "field", gov: r.shiftLocation || r.senderSector || "",
            rawId: r.id, rawType: "report"
        }));
    }
    if (kindFilter === "all" || kindFilter === "shift") {
        Core.Repo.list(SHIFT_LOGS_KEY).forEach((s) => combined.push({
            kind: "وردية", code: s.id, title: `دخول وردية: ${s.shiftLocationLabel || s.govName}`,
            ownerId: s.accountId, ownerName: s.fullName, role: s.role || "field", gov: s.govName || ""
        }));
    }

    const filtered = combined.filter((item) => {
        if (roleFilter && item.role !== roleFilter) return false;
        if (govFilter && !String(item.gov).includes(govFilter)) return false;
        if (q && !`${item.code} ${item.title} ${item.ownerId} ${item.ownerName} ${item.gov}`.toLowerCase().includes(q)) return false;
        return true;
    });

    const outEl = document.getElementById("adminFilteredResultsList");
    if (outEl) {
        outEl.innerHTML = filtered.slice(0, 30).map((it) => `
            <div class="session-row" style="flex-direction:column; align-items:flex-start; gap:3px; padding:8px; border-bottom:1px solid var(--border-color);">
                <div style="display:flex; justify-content:space-between; width:100%;">
                    <strong style="color:var(--accent);">[${E(it.kind)}] ${E(it.title)}</strong>
                    <span class="ltr-val" style="font-size:11px;">${E(it.code)}</span>
                </div>
                <span style="font-size:11px; color:var(--text-muted);">المستخدم: ${E(it.ownerName)} (${E(it.ownerId)}) | الموقع: ${E(it.gov || "—")}</span>
                ${it.rawType === "violation" ? `<button type="button" class="hq-action-btn btn-ack" style="margin-top:4px;" onclick="adminEditViolation('${E(it.rawId)}')">تعديل المخالفة</button>` : ""}
                ${it.rawType === "report" ? `<button type="button" class="hq-action-btn btn-ack" style="margin-top:4px;" onclick="openAdminDetails('report', '${E(it.rawId)}'); adminEditReport('${E(it.rawId)}')">تعديل البلاغ</button>` : ""}
            </div>
        `).join("") || `<div class="hq-empty"><p>لا توجد نتائج مطابقة</p></div>`;
    }
}

function renderWatchedUserCard() {
    const E = Core.esc;
    const userId = document.getElementById("adminWatchUserSelect")?.value;
    const card = document.getElementById("adminWatchedUserCard");
    if (!card || !userId) return;
    const acc = getSystemAccounts().find((a) => a.id === userId);
    if (!acc) return;
    const liveShift = getActiveShiftsMap().get(acc.id);
    const vCount = violations.filter((v) => v.createdById === acc.id && v.status !== "Cancelled").length;
    const rCount = adminReports.filter((r) => r.createdById === acc.id).length;

    card.innerHTML = `
        <div class="session-row" style="flex-direction:column; align-items:flex-start; gap:4px; padding:8px; border:1px solid var(--border-color); border-radius:10px;">
            <div><strong>${E(acc.fullName)}</strong> <span class="ltr-val">(${E(acc.id)})</span> — ${E(acc.role)}</div>
            <div style="font-size:11px;">الحالة: <strong style="color:${liveShift ? "#10b981" : "#f59e0b"};">${liveShift ? `نشط في (${E(liveShift.shiftLocationLabel)})` : "غير نشط حالياً"}</strong></div>
            <div style="font-size:11px; color:var(--text-muted);">المخالفات: <strong>${vCount}</strong> | البلاغات: <strong>${rCount}</strong> | الحساب: <strong>${acc.active === false ? "معطّل" : "مفعّل"}</strong></div>
        </div>
    `;
}

function switchInboxTab(tab) {
    activeAdminInboxTab = tab === "violations" ? "violations" : "reports";
    document.getElementById("tabInboxReports")?.classList.toggle("active", activeAdminInboxTab === "reports");
    document.getElementById("tabInboxViolations")?.classList.toggle("active", activeAdminInboxTab === "violations");
    document.getElementById("viewInboxReports")?.classList.toggle("active", activeAdminInboxTab === "reports");
    document.getElementById("viewInboxViolations")?.classList.toggle("active", activeAdminInboxTab === "violations");
    renderAdminInbox();
}

function refreshAdminInbox() { playKeyClick(); renderAdminInbox(); renderAdminDispatchCommands(); showMessage("تم التحديث"); }

function openSectorModal(reportId) {
    const report = Core.Repo.list(ADMIN_REPORTS_KEY).find((r) => r.id === reportId);
    if (!report) return showError("تعذر العثور على البلاغ");
    if (report.adminApproved) return showMessage("تمت الموافقة والتعميم مسبقاً");
    pendingApprovalReportId = reportId;
    const modal = document.getElementById("sectorSelectModal");
    const grid = document.getElementById("sectorCheckboxesGrid");
    document.getElementById("sectorModalSubtitle").textContent = `اختر القطاعات المستلمة لتعميم البلاغ (${report.plate}):`;
    grid.innerHTML = Core.Accounts.REGIONS.map((reg) => `
        <label class="login-remember-pill" style="justify-content:flex-start; height:34px; width:100%;">
            <input type="checkbox" name="targetSectorOption" value="${Core.esc(reg.name)}">
            <span>${Core.esc(reg.name)}</span>
        </label>
    `).join("");
    modal?.classList.remove("hidden");
}

function closeSectorModal() { pendingApprovalReportId = null; document.getElementById("sectorSelectModal")?.classList.add("hidden"); }
function toggleAllSectors(checked) { document.querySelectorAll('input[name="targetSectorOption"]').forEach((cb) => { cb.checked = checked; }); }

function confirmSectorBroadcast() {
    if (!pendingApprovalReportId) return;
    const selectedSectors = [...document.querySelectorAll('input[name="targetSectorOption"]:checked')].map((cb) => cb.value);
    if (!selectedSectors.length) return showError("اختر قطاعاً واحداً على الأقل");
    const id = pendingApprovalReportId;
    closeSectorModal();
    approveAndBroadcastReport(id, selectedSectors);
}

function approveAndBroadcastReport(reportId, targetSectors) {
    const reports = Core.Repo.list(ADMIN_REPORTS_KEY);
    const report = reports.find((r) => r.id === reportId);
    if (!report) return;
    const session = loadSavedOfficerSession();
    const senderName = session?.department || session?.fullName || "الإدارة العامة للمرور";
    const nowTime = new Date().toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" });

    report.adminApproved = true; report.targetSectors = targetSectors;
    report.approvedAt = new Date().toISOString(); report.approvedBy = senderName;
    Core.Repo.set(ADMIN_REPORTS_KEY, reports); adminReports = reports;

    const commands = Core.Repo.list(HQ_COMMANDS_KEY);
    const broadcastId = "cmd-rep-" + report.id;
    if (!commands.some((c) => c.id === broadcastId)) {
        commands.unshift({
            id: broadcastId, sourceReportId: report.id, fromApprovedReport: true, targetSectors,
            priority: "urgent", priorityLabel: "تعميم بلاغ معتمد",
            title: `بلاغ معتمد: ${report.reportCode} | لوحة (${report.plate})`,
            body: `تعميم بشأن (${report.reportCode}) على اللوحة (${report.plate}) — ${report.description || ""}`,
            sender: senderName, time: `الآن (${nowTime})`, acknowledged: false, completed: false
        });
        Core.Repo.set(HQ_COMMANDS_KEY, commands);
    }

    renderAdminInbox(); renderAdminDispatchCommands();
    if (document.getElementById("page-admin-details")?.classList.contains("active")) openAdminDetails("report", report.id);
    playSuccessChime(); showMessage(`تم تعميم البلاغ (${report.plate})`);
}

function openAdminDetails(type, id) {
    const E = Core.esc;
    const grid = document.getElementById("admDetailGrid");
    const actions = document.getElementById("admDetailActions");
    const plateEl = document.getElementById("admDetailPlate");
    const statusEl = document.getElementById("admDetailStatus");
    const headerTitle = document.getElementById("adminDetailHeaderTitle");
    if (!grid || !actions || !plateEl || !statusEl) return;
    actions.innerHTML = "";
    closeAdminReportEditPanel();

    if (type === "report") {
        const rep = Core.Repo.list(ADMIN_REPORTS_KEY).find((r) => r.id === id);
        if (!rep) return;
        const createdDate = new Date(rep.createdAt);
        const timeStr = createdDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const dateStr = createdDate.toLocaleDateString("ar-YE", { year: "numeric", month: "long", day: "numeric" });
        const targetsText = rep.targetSectors?.length ? rep.targetSectors.join("، ") : "لم يُحدَّد بعد";

        if (headerTitle) headerTitle.textContent = "تفاصيل البلاغ والموافقة";
        renderSplitPlateContent(plateEl, rep.plate, rep.plateType);
        plateEl.style.background = PLATE_COLORS[rep.plateType] || "#33373e";
        plateEl.style.color = PLATE_TEXT_COLORS[rep.plateType] || "#ffffff";
        statusEl.textContent = rep.adminApproved ? "موافق ومعمّم" : "بانتظار الموافقة";
        statusEl.classList.toggle("expired", !rep.adminApproved);

        grid.innerHTML = `
            <div class="detail-item detail-item-full"><span class="detail-label"><i class="fas fa-barcode"></i> الرقم المرجعي</span><span class="detail-value ltr-val">${E(rep.referenceCode || "—")}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-bullhorn"></i> نوع البلاغ</span><span class="detail-value">${E(rep.reportCode)}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-id-card"></i> نوع اللوحة</span><span class="detail-value">${E(rep.plateType)}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-car"></i> اسم المركبة</span><span class="detail-value">${E(rep.vehicleName || "غير محدد")}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-palette"></i> اللون / الموديل</span><span class="detail-value">${E(rep.vehicleColor || "—")} / ${E(rep.vehicleModel || "—")}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="far fa-clock"></i> الوقت</span><span class="detail-value ltr-val">${E(timeStr)}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="far fa-calendar-alt"></i> التاريخ</span><span class="detail-value">${E(dateStr)}</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-user-check"></i> المُرسِل</span><span class="detail-value">${E(rep.createdByName || "—")} (${E(rep.createdById || "—")})</span></div>
            <div class="detail-item"><span class="detail-label"><i class="fas fa-map-marker-alt"></i> موقع الوردية</span><span class="detail-value">${E(rep.shiftLocation || rep.senderSector || "—")}</span></div>
            <div class="detail-item detail-item-full"><span class="detail-label"><i class="fas fa-broadcast-tower"></i> القطاعات المعمّم لها</span><span class="detail-value">${E(targetsText)}</span></div>
            <div class="detail-item detail-item-full"><span class="detail-label"><i class="fas fa-align-right"></i> وصف البلاغ</span><span class="detail-value detail-multiline-val">${E(rep.description || "لا يوجد وصف إضافي")}</span></div>
        `;

        const approveBtn = document.createElement("button");
        approveBtn.type = "button"; approveBtn.className = "detail-btn edit"; approveBtn.disabled = !!rep.adminApproved;
        approveBtn.innerHTML = rep.adminApproved ? '<i class="fas fa-check-double"></i><span>تم التعميم</span>' : '<i class="fas fa-check-circle"></i><span>موافقة وتحديد القطاعات</span>';
        approveBtn.onclick = () => openSectorModal(rep.id);

        const editBtn = document.createElement("button");
        editBtn.type = "button"; editBtn.className = "detail-btn edit";
        editBtn.innerHTML = '<i class="fas fa-edit"></i><span>تعديل البلاغ</span>';
        editBtn.onclick = () => adminEditReport(rep.id);

        actions.append(approveBtn, editBtn);
    } else {
        const v = Core.Repo.list("violations").find((x) => x.id === id);
        if (!v) return;
        const createdDate = new Date(v.createdAt);
        const timeStr = createdDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const dateStr = createdDate.toLocaleDateString("ar-YE", { year: "numeric", month: "long", day: "numeric" });

        if (headerTitle) headerTitle.textContent = "تفاصيل المخالفة";
        renderSplitPlateContent(plateEl, v.plate, v.plateType);
        plateEl.style.background = PLATE_COLORS[v.plateType] || "#33373e";
        plateEl.style.color = PLATE_TEXT_COLORS[v.plateType] || "#ffffff";
        statusEl.textContent = "مسجلة";
        grid.innerHTML = `
            <div class="detail-item detail-item-full"><span class="detail-label">الرقم المرجعي</span><span class="detail-value ltr-val">${E(v.referenceCode || "—")}</span></div>
            <div class="detail-item"><span class="detail-label">نوع المخالفة</span><span class="detail-value">${E(v.violation)}</span></div>
            <div class="detail-item"><span class="detail-label">نوع اللوحة</span><span class="detail-value">${E(v.plateType)}</span></div>
            <div class="detail-item"><span class="detail-label">الوقت</span><span class="detail-value ltr-val">${E(timeStr)}</span></div>
            <div class="detail-item"><span class="detail-label">التاريخ</span><span class="detail-value">${E(dateStr)}</span></div>
            <div class="detail-item"><span class="detail-label">المُسجّل</span><span class="detail-value">${E(v.createdByName || "—")} (${E(v.createdById || "—")})</span></div>
            <div class="detail-item"><span class="detail-label">موقع الوردية</span><span class="detail-value">${E(v.shiftLocation || "—")}</span></div>
        `;
        const editBtn = document.createElement("button");
        editBtn.type = "button"; editBtn.className = "detail-btn edit";
        editBtn.innerHTML = '<i class="fas fa-edit"></i><span>تعديل المخالفة</span>';
        editBtn.onclick = () => { adminEditViolation(v.id); openAdminDetails("violation", v.id); };
        actions.appendChild(editBtn);
    }
    navigateTo("admin-details");
}

function renderAdminInbox() {
    const query = (document.getElementById("adminInboxSearchInput")?.value || "").trim().toLowerCase();

    const allReports = Core.Repo.list(ADMIN_REPORTS_KEY).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const allViolations = Core.Repo.list("violations").filter((v) => v.status !== "Cancelled").sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const reports = query
        ? allReports.filter((rep) =>
            `${rep.plate || ""} ${rep.plateType || ""} ${rep.reportCode || ""} ${rep.referenceCode || ""} ${rep.createdByName || ""} ${rep.createdById || ""} ${rep.shiftLocation || ""} ${rep.senderSector || ""} ${rep.description || ""}`
                .toLowerCase()
                .includes(query)
        )
        : allReports;

    const filteredViolations = query
        ? allViolations.filter((v) =>
            `${v.plate || ""} ${v.plateType || ""} ${v.violation || ""} ${v.referenceCode || ""} ${v.createdByName || ""} ${v.createdById || ""} ${v.shiftLocation || ""}`
                .toLowerCase()
                .includes(query)
        )
        : allViolations;

    const approvedCount = reports.filter((r) => r.adminApproved).length;

    document.getElementById("adminReportsCount").textContent = String(reports.length);
    document.getElementById("adminViolationsCount").textContent = String(filteredViolations.length);
    document.getElementById("reportsApprovedBadge").textContent = `${approvedCount} معمّم`;
    document.getElementById("violationsTotalBadge").textContent = `${filteredViolations.length} مخالفة`;

    const rList = document.getElementById("adminReportsList");
    if (rList) {
        rList.innerHTML = reports.length ? "" : `<div class="hq-empty"><p>${query ? "لا توجد بلاغات مطابقة للبحث" : "لا توجد بلاغات واردة حالياً"}</p></div>`;
        reports.forEach((rep) => {
            const time = new Date(rep.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            const row = document.createElement("div");
            row.className = "server-row";

            const plateTypeEl = document.createElement("span");
            plateTypeEl.className = "server-plate-type";
            plateTypeEl.textContent = rep.plateType || "";

            const reportCodeEl = document.createElement("span");
            reportCodeEl.className = "server-violation";
            reportCodeEl.textContent = rep.reportCode || "";

            const plateWrap = document.createElement("div");
            plateWrap.className = "server-plate-wrapper";
            const plateBadge = document.createElement("div");
            plateBadge.className = "server-plate";
            renderSplitPlateContent(plateBadge, rep.plate, rep.plateType);
            plateBadge.style.background = PLATE_COLORS[rep.plateType] || "#33373e";
            plateBadge.style.color = PLATE_TEXT_COLORS[rep.plateType] || "#ffffff";
            plateWrap.appendChild(plateBadge);

            const statusCell = document.createElement("span");
            if (rep.adminApproved) {
                statusCell.innerHTML = `<span class="hq-status-done">معمّم</span>`;
            } else {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "hq-action-btn btn-done";
                btn.dataset.approveReport = rep.id;
                btn.textContent = "موافقة";
                statusCell.appendChild(btn);
            }

            const timeEl = document.createElement("span");
            timeEl.className = "getting-time";
            timeEl.textContent = time;

            row.append(plateTypeEl, reportCodeEl, plateWrap, statusCell, timeEl);
            row.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-approve-report]");
                if (btn) { e.stopPropagation(); openSectorModal(btn.dataset.approveReport); return; }
                openAdminDetails("report", rep.id);
            });
            rList.appendChild(row);
        });
    }

    const vList = document.getElementById("adminViolationsList");
    if (vList) {
        vList.innerHTML = filteredViolations.length ? "" : `<div class="hq-empty"><p>${query ? "لا توجد مخالفات مطابقة للبحث" : "لا توجد مخالفات مسجلة"}</p></div>`;
        filteredViolations.forEach((v) => {
            const time = new Date(v.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            const row = document.createElement("div");
            row.className = "server-row";

            const plateTypeEl = document.createElement("span");
            plateTypeEl.className = "server-plate-type";
            plateTypeEl.textContent = v.plateType || "";

            const violEl = document.createElement("span");
            violEl.className = "server-violation";
            violEl.textContent = v.violation || "";

            const plateWrap = document.createElement("div");
            plateWrap.className = "server-plate-wrapper";
            const plateBadge = document.createElement("div");
            plateBadge.className = "server-plate";
            renderSplitPlateContent(plateBadge, v.plate, v.plateType);
            plateBadge.style.background = PLATE_COLORS[v.plateType] || "#33373e";
            plateBadge.style.color = PLATE_TEXT_COLORS[v.plateType] || "#ffffff";
            plateWrap.appendChild(plateBadge);

            const statusEl = document.createElement("span");
            statusEl.className = "hq-status-done";
            statusEl.textContent = "وارد";

            const timeEl = document.createElement("span");
            timeEl.className = "getting-time";
            timeEl.textContent = time;

            row.append(plateTypeEl, violEl, plateWrap, statusEl, timeEl);
            row.addEventListener("click", () => openAdminDetails("violation", v.id));
            vList.appendChild(row);
        });
    }
}

function initAdminOrderForm() { onAdminOrderTargetTypeChange(); }

function onAdminOrderTargetTypeChange() {
    const type = document.getElementById("admOrderTargetType")?.value || "all";
    const wrap = document.getElementById("admOrderTargetDetailWrap");
    if (!wrap) return;
    const E = Core.esc;
    if (type === "all") { wrap.classList.add("hidden"); wrap.innerHTML = ""; return; }
    wrap.classList.remove("hidden");

    if (type === "sector") {
        wrap.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:8px;">
                <select id="admOrderSectorSel" class="login-select" onchange="onAdminOrderSectorChange()">
                    <option value="">اختر القطاع / المحافظة</option>
                    ${Core.Accounts.REGIONS.map((r) => `<option value="${E(r.code)}" data-name="${E(r.name)}">${E(r.name)}</option>`).join("")}
                </select>
                <div id="admOrderDistrictWrap" class="hidden">
                    <select id="admOrderDistrictSel" class="login-select">
                        <option value="">كل المديريات في المحافظة</option>
                    </select>
                </div>
            </div>
        `;
    } else if (type === "user") {
        wrap.innerHTML = `
            <div style="position:relative;">
                <input
                    type="text"
                    id="admOrderUserInput"
                    class="login-input"
                    placeholder="اكتب اسم الضابط أو الفرد أو رقم الحساب..."
                    autocomplete="off"
                    oninput="updateAdminOrderUserSuggestions()"
                    onfocus="updateAdminOrderUserSuggestions()"
                >
                <div
                    id="admOrderUserSuggestions"
                    class="hidden"
                    style="position:absolute; top:100%; left:0; right:0; z-index:40; margin-top:4px; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:10px; max-height:180px; overflow-y:auto; box-shadow:0 8px 20px rgba(0,0,0,0.25);"
                ></div>
            </div>
        `;
    }
}

function onAdminOrderSectorChange() {
    const govCode = document.getElementById("admOrderSectorSel")?.value || "";
    const distWrap = document.getElementById("admOrderDistrictWrap");
    const distSel = document.getElementById("admOrderDistrictSel");
    if (!distWrap || !distSel) return;

    distSel.innerHTML = '<option value="">كل المديريات في المحافظة</option>';
    if (!govCode) {
        distWrap.classList.add("hidden");
        return;
    }

    const E = Core.esc;
    Core.Accounts.getDistricts(govCode).forEach((d) => {
        distSel.innerHTML += `<option value="${E(d.code)}" data-name="${E(d.name)}">${E(d.name)}</option>`;
    });
    distWrap.classList.remove("hidden");
}

function findMatchedAdminOrderAccount(rawQuery) {
    const q = (rawQuery || "").trim().toLowerCase();
    if (!q) return null;
    const accounts = getSystemAccounts();
    const exactId = accounts.find((a) => String(a.id).toLowerCase() === q);
    if (exactId) return exactId;

    const exactName = accounts.find((a) => String(a.fullName || "").trim().toLowerCase() === q);
    if (exactName) return exactName;

    const parenMatch = q.match(/\(([^)]+)\)\s*$/);
    if (parenMatch) {
        const inside = parenMatch[1].trim().toLowerCase();
        const byParen = accounts.find((a) => String(a.id).toLowerCase() === inside || String(a.fullName || "").toLowerCase() === inside);
        if (byParen) return byParen;
    }

    return accounts.find((a) =>
        String(a.id).toLowerCase().includes(q) || String(a.fullName || "").toLowerCase().includes(q)
    ) || null;
}

function updateAdminOrderUserSuggestions() {
    const input = document.getElementById("admOrderUserInput");
    const box = document.getElementById("admOrderUserSuggestions");
    if (!input || !box) return;

    if (input.dataset.justPicked === "1") {
        delete input.dataset.justPicked;
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
    }

    const q = input.value.trim().toLowerCase();
    const roleLabel = { admin: "إدارة", officer: "ضابط", field: "فرد" };
    const matches = getSystemAccounts()
        .filter((a) => !q || String(a.id).toLowerCase().includes(q) || String(a.fullName || "").toLowerCase().includes(q))
        .slice(0, 8);

    if (!matches.length) {
        box.innerHTML = `<div style="padding:8px 10px; font-size:12px; color:var(--text-muted);">لا توجد حسابات مطابقة</div>`;
        box.classList.remove("hidden");
        return;
    }

    const E = Core.esc;
    box.innerHTML = matches.map((a) => `
        <button
            type="button"
            data-pick-order-user="${E(a.id)}"
            style="display:flex; justify-content:space-between; align-items:center; width:100%; padding:8px 10px; text-align:right; background:transparent; border:none; border-bottom:1px solid var(--border-color); color:var(--text-main); cursor:pointer; font-size:12px;"
        >
            <span><strong>${E(a.fullName)}</strong> <span class="ltr-val" style="color:var(--accent);">(${E(a.id)})</span></span>
            <span style="font-size:11px; color:var(--text-muted);">${E(roleLabel[a.role] || a.role)}</span>
        </button>
    `).join("");
    box.classList.remove("hidden");
}

function handleAdminOrderUserPick(e) {
    const pickBtn = e.target.closest("[data-pick-order-user]");
    if (pickBtn) {
        e.preventDefault();
        e.stopPropagation();
        const userId = pickBtn.dataset.pickOrderUser;
        const acc = getSystemAccounts().find((a) => a.id === userId);
        const input = document.getElementById("admOrderUserInput");
        const box = document.getElementById("admOrderUserSuggestions");
        if (acc && input) {
            input.dataset.justPicked = "1";
            input.value = `${acc.fullName} (${acc.id})`;
        }
        if (box) {
            box.classList.add("hidden");
            box.innerHTML = "";
        }
        return;
    }

    if (!e.target.closest("#admOrderUserInput") && !e.target.closest("#admOrderUserSuggestions")) {
        const box = document.getElementById("admOrderUserSuggestions");
        if (box) {
            box.classList.add("hidden");
            box.innerHTML = "";
        }
    }
}

document.addEventListener("pointerdown", handleAdminOrderUserPick);
document.addEventListener("mousedown", handleAdminOrderUserPick);

function handleAdminCustomOrderSubmit(e) {
    e.preventDefault();
    const session = loadSavedOfficerSession();
    const title = sanitizeTextField(document.getElementById("admOrderTitleInput")?.value, 100);
    const body = sanitizeTextField(document.getElementById("admOrderBodyInput")?.value, 500);
    const targetType = document.getElementById("admOrderTargetType")?.value || "all";
    if (!title || !body) return showError("أدخل عنوان الأمر وتفاصيله");

    let targetSectors = [];
    let targetDistrict = "";
    let targetOfficerIds = [];

    if (targetType === "sector") {
        const secSel = document.getElementById("admOrderSectorSel");
        const secOpt = secSel?.selectedOptions?.[0];
        const secName = secOpt?.dataset?.name || secOpt?.textContent?.trim() || "";
        if (!secSel?.value || !secName) return showError("اختر القطاع أو المحافظة");
        targetSectors = [secName];

        const distSel = document.getElementById("admOrderDistrictSel");
        const distOpt = distSel?.selectedOptions?.[0];
        if (distSel?.value) {
            targetDistrict = distOpt?.dataset?.name || distOpt?.textContent?.trim() || "";
        }
    } else if (targetType === "user") {
        const rawUser = document.getElementById("admOrderUserInput")?.value || "";
        const matchedAcc = findMatchedAdminOrderAccount(rawUser);
        if (!matchedAcc) return showError("اختر أو اكتب اسماً أو رقم حساب صحيحاً");
        targetOfficerIds = [matchedAcc.id];
    }

    const cmds = Core.Repo.list(HQ_COMMANDS_KEY);
    cmds.unshift({
        id: "cmd-adm-" + Core.uid(), priority: "urgent", priorityLabel: "أمر الإدارة العامة",
        title, body, sender: session?.fullName || "الإدارة العامة للمرور",
        targetSectors, targetDistrict, targetOfficerIds,
        time: new Date().toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" }),
        acknowledged: false, completed: false
    });
    Core.Repo.set(HQ_COMMANDS_KEY, cmds);
    document.getElementById("adminCustomOrderForm")?.reset();
    onAdminOrderTargetTypeChange(); renderAdminDispatchCommands(); playSuccessChime();
    showMessage("تم إصدار الأمر وتعميمه");
}

function setDispatchFilter(filter) {
    adminDispatchFilter = filter;
    document.querySelectorAll("[data-dispatch-filter]").forEach((btn) => btn.classList.toggle("active", btn.dataset.dispatchFilter === filter));
    renderAdminDispatchCommands();
}

function renderAdminDispatchCommands() {
    const listEl = document.getElementById("adminCommandsList");
    const badgeEl = document.getElementById("dispatchActiveBadge");
    if (!listEl) return;
    const E = Core.esc;
    const all = Core.Repo.list(HQ_COMMANDS_KEY);
    if (badgeEl) badgeEl.textContent = `${all.length} أمر`;

    let items = [...all];
    if (adminDispatchFilter === "pending") items = items.filter((c) => !c.completed);
    if (adminDispatchFilter === "completed") items = items.filter((c) => c.completed);

    listEl.innerHTML = items.length ? "" : `<div class="hq-empty"><p>لا توجد أوامر في هذا القسم حالياً</p></div>`;
    items.forEach((cmd) => {
        const badgeClass = cmd.priority === "urgent" ? "badge-urgent" : (cmd.priority === "warning" ? "badge-warning" : "badge-normal");
        const sectorLabel = cmd.targetSectors?.length
            ? `قطاع: ${cmd.targetSectors.join("، ")}${cmd.targetDistrict ? ` — مديرية: ${cmd.targetDistrict}` : ""}`
            : "";
        const targetText = cmd.targetOfficerIds?.length ? `مستخدم: ${cmd.targetOfficerIds.join("، ")}` : (sectorLabel || "جميع المناطق والأقسام");
        const statusHtml = cmd.completed
            ? `<span class="hq-status-done"><i class="fas fa-check-double"></i> منفّذ</span>`
            : (cmd.acknowledged ? `<span class="hq-status-done" style="color:var(--accent);"><i class="fas fa-eye"></i> مستلم</span>` : `<span class="hq-cmd-time">بانتظار الاستلام</span>`);

        const card = document.createElement("div");
        card.className = `hq-cmd-card priority-${E(cmd.priority)} ${cmd.completed ? "is-completed" : ""}`;
        card.innerHTML = `
            <div class="hq-cmd-top"><span class="hq-priority-badge ${badgeClass}">${E(cmd.priorityLabel || "تعميم")}</span><span class="hq-cmd-time"><i class="far fa-clock"></i> ${E(cmd.time)}</span></div>
            <h4 class="hq-cmd-title">${E(cmd.title)}</h4>
            <p class="hq-cmd-body">${E(cmd.body)}</p>
            <div class="hq-cmd-footer" style="flex-wrap:wrap; gap:4px;"><span class="hq-cmd-sender"><i class="fas fa-bullseye"></i> ${E(targetText)}</span>${statusHtml}</div>
        `;
        listEl.appendChild(card);
    });
}

// ---------------- تسجيل الدخول والورديات ----------------
function toggleLoginPassword() {
    const passInput = document.getElementById("officerPasswordInput");
    const icon = document.getElementById("togglePasswordIcon");
    if (!passInput) return;
    const isHidden = passInput.type === "password";
    passInput.type = isHidden ? "text" : "password";
    if (icon) { icon.classList.toggle("fa-eye", !isHidden); icon.classList.toggle("fa-eye-slash", isHidden); }
    playKeyClick();
}

function populateShiftPickerForAccount(account) {
    const pickerBox = document.getElementById("loginShiftPickerBox");
    const banner = document.getElementById("loginShiftOfficerBanner");
    const originHint = document.getElementById("loginShiftOriginHint");
    const govSel = document.getElementById("shiftGovSelect");
    const distSel = document.getElementById("shiftDistrictSelect");
    const subSel = document.getElementById("shiftSubAreaSelect");
    const submitLabel = document.getElementById("loginSubmitLabel");
    if (!pickerBox || !govSel || !distSel || !subSel) return;

    const originParts = [account.govName, account.districtName, account.subAreaName].filter(Boolean).join(" - ");
    if (banner) banner.textContent = `الرقم (${account.id}) — ${account.fullName}`;
    if (originHint) originHint.textContent = `قيده الأصلي: (${originParts}) — اختر منطقة الوردية الحالية:`;

    govSel.innerHTML = '<option value="">اختر المحافظة للوردية</option>';
    Core.Accounts.REGIONS.forEach((reg) => {
        const opt = document.createElement("option");
        opt.value = reg.code; opt.textContent = reg.name;
        govSel.appendChild(opt);
    });
    distSel.innerHTML = '<option value="">اختر المديرية</option>';
    subSel.innerHTML = '<option value="">اختر القسم / العزلة / الحارة</option>';
    document.getElementById("shiftDistrictWrap")?.classList.add("hidden");
    document.getElementById("shiftSubAreaWrap")?.classList.add("hidden");
    pickerBox.classList.remove("hidden");
    if (submitLabel) submitLabel.textContent = "بدء الوردية والدخول";
}

function onShiftGovChange() {
    const govCode = document.getElementById("shiftGovSelect")?.value || "";
    const distWrap = document.getElementById("shiftDistrictWrap");
    const distSel = document.getElementById("shiftDistrictSelect");
    const subSel = document.getElementById("shiftSubAreaSelect");
    if (!distSel || !subSel) return;
    distSel.innerHTML = '<option value="">اختر المديرية</option>';
    subSel.innerHTML = '<option value="">اختر القسم / العزلة / الحارة</option>';
    document.getElementById("shiftSubAreaWrap")?.classList.add("hidden");
    if (!govCode) { distWrap?.classList.add("hidden"); return; }
    Core.Accounts.getDistricts(govCode).forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.code; opt.textContent = d.name;
        distSel.appendChild(opt);
    });
    distWrap?.classList.remove("hidden");
}

function onShiftDistrictChange() {
    const govCode = document.getElementById("shiftGovSelect")?.value || "";
    const distCode = document.getElementById("shiftDistrictSelect")?.value || "";
    const subWrap = document.getElementById("shiftSubAreaWrap");
    const subSel = document.getElementById("shiftSubAreaSelect");
    if (!subSel) return;
    subSel.innerHTML = '<option value="">اختر القسم / العزلة / الحارة</option>';
    if (!govCode || !distCode) { subWrap?.classList.add("hidden"); return; }
    Core.Accounts.getSubAreas(govCode, distCode).forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.code; opt.textContent = s.name;
        subSel.appendChild(opt);
    });
    subWrap?.classList.remove("hidden");
}

function updateProfileSessionUI(sessionData) {
    const originText = sessionData ? [sessionData.govName, sessionData.districtName, sessionData.subAreaName].filter(Boolean).join(" - ") : "—";
    const roleTag = document.getElementById("profileRoleTag");
    if (roleTag) roleTag.textContent = sessionData?.role === "officer" ? "ضابط" : "ميداني";

    document.getElementById("profileOfficerName").textContent = sessionData?.fullName || "—";
    document.getElementById("profileOfficerId").textContent = sessionData?.id || "—";
    document.getElementById("profileOfficerSupervisor").textContent = sessionData?.supervisorName || "—";
    document.getElementById("profileOfficerOrigin").textContent = originText || "—";
    document.getElementById("profileOfficerShift").textContent = sessionData?.shiftLocationLabel || originText || "—";

    document.getElementById("sessionAdminName").textContent = sessionData?.fullName || "—";
    document.getElementById("sessionAdminId").textContent = sessionData?.id || "—";
    document.getElementById("sessionAdminDept").textContent = sessionData?.department || "—";
}

function finalizeSessionLogin(account, shiftInfo, rememberChecked) {
    const sessionData = {
        id: account.id, role: account.role, fullName: account.fullName,
        supervisorName: account.supervisorName || "", department: account.department || "",
        govCode: account.govCode || "", govName: account.govName || "",
        districtCode: account.districtCode || "", districtName: account.districtName || "",
        subAreaCode: account.subAreaCode || "", subAreaName: account.subAreaName || "",
        sector: shiftInfo?.govName || account.govName || "",
        shiftGovCode: shiftInfo?.govCode || account.govCode || "",
        shiftGovName: shiftInfo?.govName || account.govName || "",
        shiftDistrictCode: shiftInfo?.districtCode || account.districtCode || "",
        shiftDistrictName: shiftInfo?.districtName || account.districtName || "",
        shiftSubAreaCode: shiftInfo?.subAreaCode || account.subAreaCode || "",
        shiftSubAreaName: shiftInfo?.subAreaName || account.subAreaName || "",
        shiftLocationLabel: shiftInfo?.label || [account.govName, account.districtName, account.subAreaName].filter(Boolean).join(" - "),
        loggedInAt: new Date().toISOString()
    };

    try {
        localStorage.removeItem(OFFICER_SESSION_KEY);
        sessionStorage.removeItem(OFFICER_SESSION_KEY);
        if (rememberChecked) localStorage.setItem(OFFICER_SESSION_KEY, JSON.stringify(sessionData));
        else sessionStorage.setItem(OFFICER_SESSION_KEY, JSON.stringify(sessionData));
    } catch {}

    recordShiftLog(sessionData);
    pendingFieldAccount = null;
    updateProfileSessionUI(sessionData);
    renderTable(); renderSentReportsTable(); updateServerCategoryCounts();
    playSuccessChime();

    if (account.role === "admin") {
        showMessage(`مرحباً ${account.fullName}`);
        navigateTo("admin-inbox");
    } else if (account.role === "officer") {
        showMessage(`مرحباً ${account.fullName}`);
        initOfficerWorkspace();
        navigateTo("officer-subordinates");
    } else {
        showMessage(`تم بدء الوردية في (${sessionData.shiftLocationLabel})`);
        resetForm();
        navigateTo("add");
    }
}

function handleLoginSubmit(event) {
    event.preventDefault();
    const idInput = document.getElementById("officerIdInput");
    const passInput = document.getElementById("officerPasswordInput");
    const rememberCheck = document.getElementById("rememberOfficerCheck");
    const submitLabel = document.getElementById("loginSubmitLabel");
    const userId = idInput?.value.trim() || "";
    const password = passInput?.value.trim() || "";

    idInput?.classList.remove("input-error"); passInput?.classList.remove("input-error");
    if (!userId) { idInput?.classList.add("input-error"); idInput?.focus(); return showError("أدخل رقم الحساب"); }
    if (!password) { passInput?.classList.add("input-error"); passInput?.focus(); return showError("أدخل رمز المرور"); }

    const account = getSystemAccounts().find((acc) => acc.id === userId && acc.password === password);
    if (!account) {
        pendingFieldAccount = null;
        document.getElementById("loginShiftPickerBox")?.classList.add("hidden");
        if (submitLabel) submitLabel.textContent = "متابعة / تسجيل الدخول";
        idInput?.classList.add("input-error"); passInput?.classList.add("input-error");
        return showError("رقم الحساب أو رمز المرور غير صحيح");
    }
    if (account.active === false) {
        return showError("هذا الحساب معطّل حالياً من قبل الإدارة");
    }

    if (account.role === "admin" || account.role === "officer") {
        finalizeSessionLogin(account, null, !!rememberCheck?.checked);
        return;
    }

    if (!pendingFieldAccount || pendingFieldAccount.id !== account.id) {
        pendingFieldAccount = account;
        populateShiftPickerForAccount(account);
        showMessage("اختر منطقة الوردية الحالية ثم اضغط بدء الوردية");
        return;
    }

    const sGov = document.getElementById("shiftGovSelect")?.value || "";
    const sDist = document.getElementById("shiftDistrictSelect")?.value || "";
    const sSub = document.getElementById("shiftSubAreaSelect")?.value || "";
    if (!sGov || !sDist || !sSub) return showError("اختر المحافظة والمديرية والقسم/العزلة/الحارة للوردية");

    const reg = Core.Accounts.getRegionByCode(sGov);
    const dist = Core.Accounts.getDistrictByCode(sGov, sDist);
    const sub = Core.Accounts.getSubAreaByCode(sGov, sDist, sSub);

    finalizeSessionLogin(account, {
        govCode: sGov, govName: reg?.name || "",
        districtCode: sDist, districtName: dist?.name || "",
        subAreaCode: sSub, subAreaName: sub?.name || "",
        label: [reg?.name, dist?.name, sub?.name].filter(Boolean).join(" - ")
    }, !!rememberCheck?.checked);
}

function loadSavedOfficerSession() {
    try {
        const raw = localStorage.getItem(OFFICER_SESSION_KEY) || sessionStorage.getItem(OFFICER_SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}

function logoutOfficer() {
    try { localStorage.removeItem(OFFICER_SESSION_KEY); sessionStorage.removeItem(OFFICER_SESSION_KEY); } catch {}
    pendingFieldAccount = null;
    const passInput = document.getElementById("officerPasswordInput");
    if (passInput) passInput.value = "";
    document.getElementById("loginShiftPickerBox")?.classList.add("hidden");
    const submitLabel = document.getElementById("loginSubmitLabel");
    if (submitLabel) submitLabel.textContent = "متابعة / تسجيل الدخول";
    updateProfileSessionUI(null); playKeyClick(); showMessage("تم تسجيل الخروج"); navigateTo("login");
}

// ---------------- الثيمات ----------------
const THEME_STORAGE_KEY = "trafficViolationsTheme";
const THEME_NAMES = {
    default: "الافتراضي", ocean: "المحيط", midnight: "الليلي الملكي",
    emerald: "الزمردي", amber: "الكهرمان", light: "النهاري الفاتح"
};

function setTheme(themeName, notify = true) {
    const validTheme = THEME_NAMES[themeName] ? themeName : "default";
    document.documentElement.setAttribute("data-theme", validTheme);
    try { localStorage.setItem(THEME_STORAGE_KEY, validTheme); } catch {}
    document.querySelectorAll(".theme-option").forEach((btn) => btn.classList.toggle("active", btn.dataset.themeValue === validTheme));
    if (notify) { playKeyClick(); showMessage(`تم تفعيل ثيم: ${THEME_NAMES[validTheme]}`); }
}

function loadSavedTheme() {
    let savedTheme = "default";
    try { savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || "default"; } catch {}
    setTheme(savedTheme, false);
}

// ---------------- التهيئة ----------------
document.getElementById("hqCommandsList")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    b.dataset.action === "ack" ? acknowledgeHqCommand(b.dataset.id) : completeHqCommand(b.dataset.id);
});

getSystemAccounts();
loadSavedTheme();
loadMuteState();
loadHqCommands();
loadSentReports();
resetForm();

violations = Core.Repo.list("violations");
renderTable();
updateServerCategoryCounts();

const activeSession = loadSavedOfficerSession();
updateProfileSessionUI(activeSession);

if (!activeSession) navigateTo("login");
else if (activeSession.role === "admin") { initCreateAccountForm(); renderRegisteredAccounts(); navigateTo("admin-inbox"); }
else if (activeSession.role === "officer") { initOfficerWorkspace(); navigateTo("officer-subordinates"); }
else navigateTo("add");

document.addEventListener("input", (e) => { if (e.target.matches("input")) playKeyClick(); });
