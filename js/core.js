// ======================================================
// CORE INFRASTRUCTURE: Repo, Timers, Rules, Accounts, UI
// ======================================================
(function (global) {
    "use strict";

    // ---------------- Repo ----------------
    const Repo = {
        get(key, fallback = null) {
            try {
                const raw = localStorage.getItem(key);
                return raw !== null ? JSON.parse(raw) : fallback;
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                return true;
            } catch {
                return false;
            }
        },
        list(key) {
            const data = this.get(key, []);
            return Array.isArray(data) ? data : [];
        },
        exportAll(keys) {
            const payload = {};
            keys.forEach((k) => { payload[k] = this.get(k, null); });
            return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        }
    };

    // ---------------- Timers ----------------
    const Timers = (() => {
        const buckets = new Map();

        function ensure(bucket) {
            if (!buckets.has(bucket)) buckets.set(bucket, new Set());
            return buckets.get(bucket);
        }

        return {
            set(bucket, fn, delay) {
                const id = setInterval(fn, delay);
                ensure(bucket).add(id);
                return id;
            },
            timeout(bucket, fn, delay) {
                const id = setTimeout(() => {
                    ensure(bucket).delete(id);
                    fn();
                }, delay);
                ensure(bucket).add(id);
                return id;
            },
            clear(bucket) {
                const set = buckets.get(bucket);
                if (!set) return;
                set.forEach((id) => clearInterval(id));
                set.forEach((id) => clearTimeout(id));
                set.clear();
            },
            clearAll() {
                buckets.forEach((set) => {
                    set.forEach((id) => clearInterval(id));
                    set.forEach((id) => clearTimeout(id));
                    set.clear();
                });
            }
        };
    })();

    // ---------------- Domain Rules ----------------
    const EDIT_WINDOW_MS = 5 * 60 * 1000;
    const ARABIC_LETTER_RE = /^[\u0621-\u063A\u0641-\u064A]$/;

    const Rules = {
        EDIT_WINDOW_MS,

        canEdit(createdAt, now = Date.now()) {
            return (now - new Date(createdAt).getTime()) < EDIT_WINDOW_MS;
        },

        remaining(createdAt, now = Date.now()) {
            return Math.max(0, EDIT_WINDOW_MS - (now - new Date(createdAt).getTime()));
        },

        fmtRemaining(ms) {
            const totalSeconds = Math.ceil(ms / 1000);
            const mins = Math.floor(totalSeconds / 60);
            const secs = totalSeconds % 60;
            return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
        },

        carPlate({ sep, num, government }) {
            if (!government) {
                const n = parseInt(sep, 10);
                if (!sep || isNaN(n) || n < 1 || n > 23) return { ok: false, field: "sep" };
            }
            if (!num || !/^\d{1,6}$/.test(num)) return { ok: false, field: "num" };
            return { ok: true, plate: government ? num : `${num} | ${sep}` };
        },

        bikePlate({ letter, num }) {
            if (!letter || !ARABIC_LETTER_RE.test(letter)) return { ok: false, field: "letter" };
            if (!num || !/^\d{1,5}$/.test(num)) return { ok: false, field: "num" };
            return { ok: true, plate: `${num} | ${letter}` };
        },

        isDuplicateToday(violations, { plate, vehicle }, excludeId = null, now = new Date()) {
            const today = now.toDateString();
            return violations.some((v) =>
                v.id !== excludeId &&
                v.status !== "Cancelled" &&
                v.plate === plate &&
                v.vehicle === vehicle &&
                new Date(v.createdAt).toDateString() === today
            );
        }
    };

    // ---------------- Regions & 5 HQ Accounts + Officers + Field Personnel ----------------
    const REGIONS = [
        {
            code: "01",
            name: "الامانة",
            districts: [
                {
                    code: "1",
                    name: "السبعين",
                    subAreas: [
                        { code: "1", name: "الشهداء" },
                        { code: "2", name: "بيت سبطان" },
                        { code: "3", name: "حدة" }
                    ]
                },
                {
                    code: "2",
                    name: "التحرير",
                    subAreas: [
                        { code: "1", name: "التحرير المركزي" },
                        { code: "2", name: "باب اليمن" }
                    ]
                }
            ]
        },
        {
            code: "02",
            name: "صنعاء",
            districts: [
                {
                    code: "1",
                    name: "خولان",
                    subAreas: [
                        { code: "1", name: "الطيال" },
                        { code: "2", name: "بني شداد" }
                    ]
                },
                {
                    code: "2",
                    name: "سنحان",
                    subAreas: [
                        { code: "1", name: "بيت بوس" },
                        { code: "2", name: "وادي ظهر" }
                    ]
                }
            ]
        },
        {
            code: "03",
            name: "عدن",
            districts: [
                {
                    code: "2",
                    name: "خور مكسر",
                    subAreas: [
                        { code: "1", name: "العريش" },
                        { code: "2", name: "ساحل أبين" }
                    ]
                },
                {
                    code: "4",
                    name: "الشيخ عثمان",
                    subAreas: [
                        { code: "1", name: "الممدارة" },
                        { code: "2", name: "الهاشمي" }
                    ]
                }
            ]
        },
        {
            code: "04",
            name: "تعز",
            districts: [
                {
                    code: "1",
                    name: "القاهرة",
                    subAreas: [
                        { code: "1", name: "المسبح" },
                        { code: "2", name: "عصيفرة" }
                    ]
                }
            ]
        },
        {
            code: "05",
            name: "حضرموت",
            districts: [
                {
                    code: "1",
                    name: "الوادي",
                    subAreas: [
                        { code: "1", name: "دوعن" },
                        { code: "2", name: "سيئون" }
                    ]
                }
            ]
        }
    ];

    const DEFAULT_ACCOUNTS = [
        // 5 حسابات للإدارة العامة للمرور بصلاحيات كاملة
        {
            id: "011201",
            password: "1234",
            role: "admin",
            active: true,
            fullName: "عقيد / طارق عبدالله محمد الحمادي",
            supervisorName: "القيادة العامة للمرور",
            department: "غرفة العمليات المركزية — الإدارة العامة",
            govCode: "01",
            govName: "الامانة",
            districtCode: "2",
            districtName: "التحرير",
            subAreaCode: "1",
            subAreaName: "التحرير المركزي",
            sector: "الامانة"
        },
        {
            id: "011202",
            password: "1234",
            role: "admin",
            active: true,
            fullName: "مقدم / رشاد سعيد علي الشامي",
            supervisorName: "القيادة العامة للمرور",
            department: "إدارة الرقابة والتفتيش الميداني",
            govCode: "01",
            govName: "الامانة",
            districtCode: "1",
            districtName: "السبعين",
            subAreaCode: "1",
            subAreaName: "الشهداء",
            sector: "الامانة"
        },
        {
            id: "021102",
            password: "1234",
            role: "admin",
            active: true,
            fullName: "عقيد / نبيل حسين صالح الهمداني",
            supervisorName: "القيادة العامة للمرور",
            department: "مكتب المتابعة والتنسيق — صنعاء",
            govCode: "02",
            govName: "صنعاء",
            districtCode: "1",
            districtName: "خولان",
            subAreaCode: "1",
            subAreaName: "الطيال",
            sector: "صنعاء"
        },
        {
            id: "032402",
            password: "1234",
            role: "admin",
            active: true,
            fullName: "مقدم / وليد محمود أحمد العدني",
            supervisorName: "القيادة العامة للمرور",
            department: "إدارة العمليات — القطاع الجنوبي",
            govCode: "03",
            govName: "عدن",
            districtCode: "2",
            districtName: "خور مكسر",
            subAreaCode: "1",
            subAreaName: "العريش",
            sector: "عدن"
        },
        {
            id: "051102",
            password: "1234",
            role: "admin",
            active: true,
            fullName: "رائد / سالم عوض مبارك الكندي",
            supervisorName: "القيادة العامة للمرور",
            department: "إدارة العمليات — حضرموت",
            govCode: "05",
            govName: "حضرموت",
            districtCode: "1",
            districtName: "الوادي",
            subAreaCode: "1",
            subAreaName: "دوعن",
            sector: "حضرموت"
        },

        // حسابات الضباط المسؤولين
        {
            id: "011190",
            password: "1234",
            role: "officer",
            active: true,
            fullName: "الرائد / عادل منصور علي السبعيني",
            supervisorName: "غرفة العمليات المركزية",
            department: "ضابط قطاع السبعين — الأمانة",
            govCode: "01",
            govName: "الامانة",
            districtCode: "1",
            districtName: "السبعين",
            subAreaCode: "1",
            subAreaName: "الشهداء",
            sector: "الامانة"
        },
        {
            id: "051190",
            password: "1234",
            role: "officer",
            active: true,
            fullName: "النقيب / فهد محسن سعيد الحضرمي",
            supervisorName: "غرفة العمليات المركزية",
            department: "ضابط منطقة الوادي — حضرموت",
            govCode: "05",
            govName: "حضرموت",
            districtCode: "1",
            districtName: "الوادي",
            subAreaCode: "1",
            subAreaName: "دوعن",
            sector: "حضرموت"
        },

        // حسابات الأفراد الميدانيين
        {
            id: "011101",
            password: "1234",
            role: "field",
            active: true,
            fullName: "صالح محمد حسن علي السبعيني",
            supervisorId: "011190",
            supervisorName: "الرائد / عادل منصور علي السبعيني",
            govCode: "01",
            govName: "الامانة",
            districtCode: "1",
            districtName: "السبعين",
            subAreaCode: "1",
            subAreaName: "الشهداء",
            sector: "الامانة"
        },
        {
            id: "011102",
            password: "1234",
            role: "field",
            active: true,
            fullName: "ماجد عبده أحمد يحيى السبعيني",
            supervisorId: "011190",
            supervisorName: "الرائد / عادل منصور علي السبعيني",
            govCode: "01",
            govName: "الامانة",
            districtCode: "1",
            districtName: "السبعين",
            subAreaCode: "2",
            subAreaName: "بيت سبطان",
            sector: "الامانة"
        },
        {
            id: "051316",
            password: "1234",
            role: "field",
            active: true,
            fullName: "أحمد علي سالم عمر الحضرمي",
            supervisorId: "051190",
            supervisorName: "النقيب / فهد محسن سعيد الحضرمي",
            govCode: "05",
            govName: "حضرموت",
            districtCode: "1",
            districtName: "الوادي",
            subAreaCode: "3",
            subAreaName: "دوعن",
            sector: "حضرموت"
        }
    ];

    const Accounts = {
        REGIONS,
        DEFAULT_ACCOUNTS,

        getRegionByCode(govCode) {
            return REGIONS.find((r) => r.code === String(govCode || "")) || null;
        },

        getDistricts(govCode) {
            return this.getRegionByCode(govCode)?.districts || [];
        },

        getDistrictByCode(govCode, districtCode) {
            return this.getDistricts(govCode).find((d) => d.code === String(districtCode || "")) || null;
        },

        getSubAreas(govCode, districtCode) {
            return this.getDistrictByCode(govCode, districtCode)?.subAreas || [];
        },

        getSubAreaByCode(govCode, districtCode, subAreaCode) {
            return this.getSubAreas(govCode, districtCode).find((s) => s.code === String(subAreaCode || "")) || null;
        },

        buildAccountNumber({ govCode, districtCode, subAreaCode, officerSeq }) {
            const g = String(govCode || "").replace(/\D/g, "").padStart(2, "0").slice(0, 2);
            const d = String(districtCode || "").replace(/\D/g, "").slice(0, 1);
            const s = String(subAreaCode || "").replace(/\D/g, "").slice(0, 1);
            const seq = String(officerSeq || "").replace(/\D/g, "").padStart(2, "0").slice(-2);
            if (g.length !== 2 || !d || !s || seq.length !== 2) return "";
            return `${g}${d}${s}${seq}`;
        },

        nextSequenceForPrefix(accounts, prefix4) {
            const used = new Set(
                (accounts || [])
                    .map((a) => String(a.id || ""))
                    .filter((id) => id.startsWith(prefix4) && id.length === 6)
                    .map((id) => parseInt(id.slice(4, 6), 10))
                    .filter((n) => !isNaN(n))
            );
            for (let i = 1; i <= 99; i++) {
                if (!used.has(i)) return String(i).padStart(2, "0");
            }
            return "99";
        },

        formatDateDDMMYY(dateInput = new Date()) {
            const d = new Date(dateInput);
            const dd = String(d.getDate()).padStart(2, "0");
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const yy = String(d.getFullYear()).slice(-2);
            return `${dd}${mm}${yy}`;
        },

        buildReferenceCode({ kind, accountId, existingRecords = [], dateInput = new Date() }) {
            const prefixChar = kind === "report" ? "r" : "v";
            const acc = String(accountId || "000000").padStart(6, "0");
            const dateStamp = this.formatDateDDMMYY(dateInput);
            const sameAccountCount = (existingRecords || []).filter(
                (item) => String(item.createdById || "") === acc
            ).length;
            const actionSeq = String(sameAccountCount + 1).padStart(2, "0");
            return `${prefixChar}-${actionSeq}#${acc}-${dateStamp}`;
        },

        getSubordinatesForOfficer(officerSession, allAccounts = []) {
            if (!officerSession) return [];
            const oid = String(officerSession.id || "");
            const oname = String(officerSession.fullName || "").trim();
            return (allAccounts || []).filter((acc) =>
                acc.id !== oid && (
                    (acc.supervisorId && String(acc.supervisorId) === oid) ||
                    (acc.supervisorName && oname && acc.supervisorName.trim() === oname)
                )
            );
        },

        canViewRecord(record, session, allAccounts = []) {
            if (!session) return false;
            if (session.role === "admin") return true;

            const ownerId = String(record.createdById || "");
            const currentId = String(session.id || "");
            if (ownerId && ownerId === currentId) return true;

            if (session.role === "officer") {
                const subs = this.getSubordinatesForOfficer(session, allAccounts);
                return subs.some((s) => String(s.id) === ownerId);
            }
            return false;
        }
    };

    // ---------------- Utilities ----------------
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));

    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    function createDelegate(root, selector, handler) {
        if (!root) return;
        root.addEventListener("click", (e) => {
            const target = e.target.closest(selector);
            if (target && root.contains(target)) handler(e, target);
        });
    }

    global.Core = { Repo, Timers, Rules, Accounts, esc, uid, createDelegate };
})(window);
