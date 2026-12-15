import * as XLSX from 'xlsx';

const BIOMETRIC_TO_AMS_ID_MAP = {
    '400001': '051026001',
    'LL-051026-001': '051026001',
    '400002': '051026002',
    'LL-051026-002': '051026002',
    '400003': '051026003',
    'LL-051026-003': '051026003',
    '5': '020926001',
    'LL-020926-001': '020926001',
    'LL-020926001': '020926001',
};

export const mapBiometricEmpId = (rawId) => {
    const trimmed = String(rawId ?? '').trim();
    if (!trimmed) return '';
    return BIOMETRIC_TO_AMS_ID_MAP[trimmed] || trimmed;
};

/**
 * Normalize an employee ID string for flexible comparison (handles leading zeros, hyphens, LL- prefixes).
 */
export const normalizeEmpId = (val) => {
    const raw = String(val ?? '').trim().toLowerCase();
    const alnum = raw.replace(/[^a-z0-9]/g, '');
    const strippedZero = alnum.replace(/^0+/, '') || alnum;
    const digitsOnly = raw.replace(/\D/g, '').replace(/^0+/, '');
    return { raw, alnum, strippedZero, digitsOnly };
};

export const isSameEmpId = (a, b) => {
    if (!a || !b) return false;
    const ma = mapBiometricEmpId(a);
    const mb = mapBiometricEmpId(b);
    const na = normalizeEmpId(ma);
    const nb = normalizeEmpId(mb);
    if (!na.alnum || !nb.alnum) return false;
    if (na.raw === nb.raw || na.alnum === nb.alnum || na.strippedZero === nb.strippedZero) return true;
    // Also match numeric-only equivalence when AMS prefixes IDs like "LL-101022-001" vs biometric "101022001"
    if (na.digitsOnly && nb.digitsOnly && na.digitsOnly === nb.digitsOnly) return true;
    return false;
};

export const findMatchingAmsUser = (biometricEmp, amsUsers = []) => {
    if (!biometricEmp || !amsUsers.length) return null;
    const byId = amsUsers.find((u) => isSameEmpId(u.employeeId, biometricEmp.employeeId));
    if (byId) return byId;

    const bioName = String(biometricEmp.employeeName || '').trim().toLowerCase().replace(/[^a-z]/g, '');
    if (!bioName) return null;
    const exactOrPrefix = amsUsers.find((u) => {
        const uName = String(u.name || '').trim().toLowerCase().replace(/[^a-z]/g, '');
        return uName === bioName || uName.startsWith(bioName) || bioName.startsWith(uName);
    });
    if (exactOrPrefix) return exactOrPrefix;

    // Fallback for minor trailing spelling differences (e.g. JaffarsadiqK vs Jaffarsadie)
    if (bioName.length >= 9) {
        return (
            amsUsers.find((u) => {
                const uName = String(u.name || '').trim().toLowerCase().replace(/[^a-z]/g, '');
                return uName.length >= 9 && uName.slice(0, 9) === bioName.slice(0, 9);
            }) || null
        );
    }
    return null;
};

export const formatMinutesDuration = (minutes) => {
    const total = Math.round(Number(minutes) || 0);
    if (total <= 0) return '0h 00m';
    const hrs = Math.floor(total / 60);
    const mins = total % 60;
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
};

export const formatClock12h = (hhmmss) => {
    if (!hhmmss) return '—';
    const parts = String(hhmmss).split(':');
    if (parts.length < 2) return hhmmss;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmmss;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
};

export const computeIndicativeSalary = (emp) => {
    const checkedIn = Number(emp?.daysCheckedIn) || 0;
    const sched = emp?.scheduledWorkingDays !== null && emp?.scheduledWorkingDays !== '' && emp?.scheduledWorkingDays !== undefined
        ? Number(emp.scheduledWorkingDays)
        : null;
    const paidLeave = emp?.approvedPaidLeave !== null && emp?.approvedPaidLeave !== '' && emp?.approvedPaidLeave !== undefined
        ? Number(emp.approvedPaidLeave)
        : 0;
    const gross = emp?.monthlyGrossSalary !== null && emp?.monthlyGrossSalary !== '' && emp?.monthlyGrossSalary !== undefined
        ? Number(emp.monthlyGrossSalary)
        : null;

    if (!sched || sched <= 0) {
        return { payableDays: null, perDaySalary: null, indicativeSalary: null };
    }

    const payableDays = Math.min(sched, checkedIn + Math.max(0, paidLeave));
    if (!gross || gross <= 0) {
        return { payableDays, perDaySalary: null, indicativeSalary: null };
    }

    const perDaySalary = gross / sched;
    const indicativeSalary = payableDays * perDaySalary;
    return {
        payableDays: Number(payableDays.toFixed(2)),
        perDaySalary: Number(perDaySalary.toFixed(2)),
        indicativeSalary: Number(indicativeSalary.toFixed(2)),
    };
};

const excelSerialToIsoDate = (val) => {
    if (val === null || val === undefined || val === '') return '';
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return val.toISOString().slice(0, 10);
    }
    if (typeof val === 'number') {
        const utcDays = Math.round(val) - 25569;
        const dt = new Date(utcDays * 86400 * 1000);
        return Number.isNaN(dt.getTime()) ? String(val) : dt.toISOString().slice(0, 10);
    }
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime()) && /^\d{4}-\d{2}-\d{2}/.test(String(val))) {
        return String(val).slice(0, 10);
    }
    return String(val).trim();
};

const excelFractionToClock = (val) => {
    if (val === null || val === undefined || val === '') return '';
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return val.toTimeString().slice(0, 8);
    }
    if (typeof val === 'number') {
        let secs = Math.round((val % 1) * 86400);
        if (secs < 0) secs += 86400;
        if (secs >= 86400) secs -= 86400;
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = secs % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return String(val).trim();
};

const excelFractionToMinutes = (val) => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') {
        return Number((val * 1440).toFixed(2));
    }
    const str = String(val).trim();
    if (!str) return 0;
    if (!Number.isNaN(Number(str))) {
        return Number((Number(str) * 1440).toFixed(2));
    }
    const hm = str.match(/(\d+)\s*h\s*(\d+)\s*m/i);
    if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
    const hhmm = str.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
    if (hhmm) return Number(hhmm[1]) * 60 + Number(hhmm[2]) + (hhmm[3] ? Number(hhmm[3]) / 60 : 0);
    return 0;
};

const parseOptionalNumber = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : Number(n.toFixed(2));
};

/**
 * Parse an uploaded ESSL Attendance & Salary Summary workbook (.xlsx/.xls) into structured batch payload.
 */
const FULL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const detectMonthLabel = (titleBanner, fileName, employees = [], fallbackMonthLabel = '') => {
    const exactBanner = titleBanner.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    if (exactBanner) {
        const m = FULL_MONTHS.find((name) => name.toLowerCase() === exactBanner[1].toLowerCase());
        return `${m} ${exactBanner[2]}`;
    }

    const sourceText = `${titleBanner} ${fileName}`;
    const yearMatch = sourceText.match(/\b(20\d{2})\b/) || fallbackMonthLabel.match(/\b(20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

    const foundMonth = FULL_MONTHS.find((m) =>
        new RegExp(`\\b${m}\\b`, 'i').test(sourceText) ||
        new RegExp(`\\b${m.slice(0, 3)}\\b`, 'i').test(sourceText)
    );
    if (foundMonth) return `${foundMonth} ${year}`;

    for (const emp of employees) {
        for (const log of emp?.dailyLogs || []) {
            const iso = String(log?.date || '').match(/^(20\d{2})-(\d{2})-\d{2}/);
            if (iso) {
                const idx = Number(iso[2]) - 1;
                if (idx >= 0 && idx < 12) return `${FULL_MONTHS[idx]} ${iso[1]}`;
            }
        }
        const dateHint = `${emp?.lateDates || ''} ${emp?.earlyLeaveDates || ''}`;
        const abbr = FULL_MONTHS.find((m) => new RegExp(`\\b\\d{1,2}[-\\s]${m.slice(0, 3)}\\b`, 'i').test(dateHint));
        if (abbr) return `${abbr} ${year}`;
    }

    if (fallbackMonthLabel) return fallbackMonthLabel;
    return fileName.replace(/\.(xlsx|xls|csv)$/i, '');
};

export const parseBiometricWorkbook = async (file, fallbackMonthLabel = '') => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

    const summarySheetName = workbook.SheetNames.find((n) => n.toLowerCase().includes('salary summary')) || workbook.SheetNames[0];
    if (!summarySheetName) {
        throw new Error('Could not find "Salary Summary" sheet in workbook');
    }

    const dailyByEmpId = {};
    workbook.SheetNames.forEach((sheetName) => {
        const lower = sheetName.toLowerCase();
        if (lower === summarySheetName.toLowerCase() || lower === 'instructions') return;

        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (!rows.length) return;

        const title = String(rows[0]?.[0] || '');
        const titleMatch = title.match(/\(([^)]+)\)\s*$/);
        const sheetEmpId = titleMatch ? titleMatch[1].trim() : '';
        const headerIdx = rows.findIndex((r) => String(r?.[0] || '').trim().toLowerCase() === 'employee id');
        const dataStart = headerIdx >= 0 ? headerIdx + 1 : 3;

        const logs = [];
        for (let i = dataStart; i < rows.length; i++) {
            const r = rows[i];
            const empIdCell = String(r?.[0] ?? '').trim();
            if (!empIdCell || empIdCell.toUpperCase() === 'MONTHLY TOTAL') continue;
            logs.push({
                employeeId: mapBiometricEmpId(empIdCell),
                employeeName: String(r[1] ?? '').trim(),
                date: excelSerialToIsoDate(r[2]),
                day: String(r[3] ?? '').trim(),
                firstIn: excelFractionToClock(r[4]),
                finalOut: excelFractionToClock(r[5]),
                in1: excelFractionToClock(r[6]),
                out1: excelFractionToClock(r[7]),
                in2: excelFractionToClock(r[8]),
                out2: excelFractionToClock(r[9]),
                in3: excelFractionToClock(r[10]),
                out3: excelFractionToClock(r[11]),
                in4: excelFractionToClock(r[12]),
                out4: excelFractionToClock(r[13]),
                presenceMinutes: excelFractionToMinutes(r[14]),
                lateMinutes: excelFractionToMinutes(r[15]),
                earlyLeaveMinutes: excelFractionToMinutes(r[16]),
                permissionMinutes: excelFractionToMinutes(r[17]),
                punchCount: Number(r[18]) || 0,
                punchSequence: String(r[19] ?? '').trim(),
                reviewRemarks: String(r[20] ?? '').trim(),
            });
        }

        const key = mapBiometricEmpId(sheetEmpId || logs[0]?.employeeId || sheetName);
        dailyByEmpId[key] = logs;
    });

    const summarySheet = workbook.Sheets[summarySheetName];
    const summaryRows = XLSX.utils.sheet_to_json(summarySheet, { header: 1, defval: '' });
    const titleBanner = String(summaryRows[0]?.[0] || '').trim();
    const headerRowIdx = summaryRows.findIndex((r) => String(r?.[0] || '').trim().toLowerCase() === 'employee id');
    if (headerRowIdx < 0) {
        throw new Error('Salary Summary sheet is missing the "Employee ID" header row');
    }

    const employees = [];
    for (let i = headerRowIdx + 1; i < summaryRows.length; i++) {
        const r = summaryRows[i];
        const rawEmpId = String(r?.[0] ?? '').trim();
        if (!rawEmpId) continue;
        const empId = mapBiometricEmpId(rawEmpId);

        const monthlyAllowance = excelFractionToMinutes(r[10]) || 120;
        const totalPerm = excelFractionToMinutes(r[9]);
        const remaining = r[11] !== '' ? excelFractionToMinutes(r[11]) : Math.max(0, monthlyAllowance - totalPerm);
        const excess = r[12] !== '' ? excelFractionToMinutes(r[12]) : Math.max(0, totalPerm - monthlyAllowance);

        employees.push({
            employeeId: empId,
            employeeName: String(r[1] ?? '').trim(),
            daysCheckedIn: Number(r[2]) || 0,
            lateDays: Number(r[3]) || 0,
            lateDates: String(r[4] ?? '').trim(),
            totalLateMinutes: excelFractionToMinutes(r[5]),
            earlyLeaveDays: Number(r[6]) || 0,
            earlyLeaveDates: String(r[7] ?? '').trim(),
            totalEarlyMinutes: excelFractionToMinutes(r[8]),
            totalPermissionMinutes: totalPerm,
            monthlyAllowanceMinutes: monthlyAllowance,
            remainingAllowanceMinutes: remaining,
            excessPermissionMinutes: excess,
            permissionStatus: String(r[13] ?? (excess > 0 ? 'EXCEEDED' : 'Within allowance')).trim(),
            scheduledWorkingDays: parseOptionalNumber(r[14]),
            approvedPaidLeave: parseOptionalNumber(r[15]),
            monthlyGrossSalary: parseOptionalNumber(r[17]),
            salaryNotes: String(r[20] ?? '').trim(),
            dailyLogs: dailyByEmpId[empId] || [],
        });
    }

    if (!employees.length) {
        throw new Error('No employee attendance rows found in Salary Summary sheet');
    }

    const monthGuess = detectMonthLabel(titleBanner, file.name, employees, fallbackMonthLabel);
    return {
        label: titleBanner || `${monthGuess} – Biometric Attendance & Salary`,
        monthLabel: monthGuess,
        fileName: file.name,
        employees,
    };
};

const clockToSeconds = (clock) => {
    const m = String(clock || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return null;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] || 0);
};

const formatDateShort = (isoDate) => {
    const m = String(isoDate || '').match(/^20\d{2}-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    const monthName = FULL_MONTHS[Number(m[1]) - 1];
    return monthName ? `${m[2]}-${monthName.slice(0, 3)}` : isoDate;
};

const parseIsoDateToken = (token) => {
    const s = String(token || '').trim();
    let m = s.match(/^(20\d{2})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m) {
        return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    }
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](20\d{2})$/);
    if (m) {
        return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    }
    m = s.match(/^(\d{1,2})[-/]([A-Za-z]{3})[-/](20\d{2})$/);
    if (m) {
        const idx = FULL_MONTHS.findIndex((mon) => mon.slice(0, 3).toLowerCase() === m[2].toLowerCase());
        if (idx >= 0) return `${m[3]}-${String(idx + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    }
    return '';
};

const parseClockToken = (timeStr, meridiem = '') => {
    const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return '';
    let h = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3] || 0);
    const ap = String(meridiem || '').toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    if (h > 23 || min > 59 || sec > 59) return '';
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

export const isAttendancePunchText = (text) => {
    const lines = String(text || '').split(/\r?\n/);
    for (const line of lines) {
        if (/(20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2}|\d{1,2}[-/][A-Za-z]{3}[-/]20\d{2})/.test(line) && /\d{1,2}:\d{2}/.test(line)) {
            return true;
        }
    }
    return false;
};

export const parseUserMappingText = (text) => {
    const map = new Map();
    const list = [];
    const lines = String(text || '').split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || /^[-=_\s]+$/.test(line)) continue;
        if (/^(emp|employee|user|pin|sl\.?|s\.?no)\b/i.test(line) && /\b(name|id|user)\b/i.test(line)) continue;

        let parts = null;
        if (line.includes('\t')) {
            parts = line.split('\t').map((s) => s.trim()).filter(Boolean);
        } else if (line.includes('|')) {
            parts = line.split('|').map((s) => s.trim()).filter(Boolean);
        } else if (line.includes(',')) {
            parts = line.split(',').map((s) => s.trim()).filter(Boolean);
        } else if (line.includes(';')) {
            parts = line.split(';').map((s) => s.trim()).filter(Boolean);
        } else if (/\s+[-–:]\s+/.test(line)) {
            parts = line.split(/\s+[-–:]\s+/).map((s) => s.trim()).filter(Boolean);
        } else {
            const ws = line.match(/^(\S+)\s+(.+)$/);
            if (ws) parts = [ws[1].trim(), ws[2].trim()];
        }

        if (!parts || parts.length < 2) continue;
        let empId = parts[0];
        let empName = parts[1];
        // Handle "S.No | ID | Name" 3+ column lists cleanly
        if (parts.length >= 3 && /^\d{1,3}$/.test(parts[0]) && /\d/.test(parts[1]) && /[A-Za-z]/.test(parts[2])) {
            empId = parts[1];
            empName = parts[2];
        } else if (!/\d/.test(empId) && /\d/.test(empName)) {
            empId = parts[1];
            empName = parts[0];
        }

        empId = String(empId || '').trim();
        empName = String(empName || '').trim();
        if (!empId || !empName) continue;

        const norm = normalizeEmpId(empId);
        const entry = { employeeId: empId, employeeName: empName };
        if (norm.alnum && !map.has(norm.alnum)) map.set(norm.alnum, entry);
        if (norm.strippedZero && !map.has(norm.strippedZero)) map.set(norm.strippedZero, entry);
        list.push(entry);
    }

    return { map, list };
};

const resolveMappedEmployee = (rawId, userMap, amsUsers = [], knownEmployees = []) => {
    const canonicalId = mapBiometricEmpId(rawId);
    const norm = normalizeEmpId(rawId);
    const fromTxt = userMap?.get(norm.alnum) || (norm.strippedZero ? userMap?.get(norm.strippedZero) : null);
    if (fromTxt) return { ...fromTxt, employeeId: mapBiometricEmpId(fromTxt.employeeId || canonicalId) };

    const fromAms = amsUsers.find((u) => isSameEmpId(u.employeeId, canonicalId));
    if (fromAms) return { employeeId: canonicalId, employeeName: fromAms.name || canonicalId };

    const fromKnown = knownEmployees.find(
        (e) =>
            isSameEmpId(e.employeeId, canonicalId) &&
            e.employeeName &&
            !/^staff\s+/i.test(String(e.employeeName).trim())
    );
    if (fromKnown) {
        return { employeeId: canonicalId, employeeName: String(fromKnown.employeeName).trim() };
    }
    return null;
};

export const resolveKnownEmployeeName = (emp, amsUsers = [], knownEmployees = []) => {
    const currentName = String(emp?.employeeName || '').trim();
    if (currentName && !/^staff\s+/i.test(currentName)) {
        return currentName;
    }
    const mapped = resolveMappedEmployee(emp?.employeeId, null, amsUsers, knownEmployees);
    return mapped?.employeeName || currentName || `Staff ${emp?.employeeId || ''}`.trim();
};

export const parseBiometricTextFiles = async ({
    attendanceFile,
    mappingFile = null,
    amsUsers = [],
    knownEmployees = [],
    fallbackMonthLabel = '',
}) => {
    if (!attendanceFile) {
        throw new Error('Attendance .txt file is required');
    }

    const attText = await attendanceFile.text();
    const mapText = mappingFile ? await mappingFile.text() : '';
    const { map: userMap, list: mappedList } = parseUserMappingText(mapText);

    const punchesByEmp = new Map();
    const lines = attText.split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const tsMatch = line.match(
            /(20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2}|\d{1,2}[-/][A-Za-z]{3}[-/]20\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*(AM|PM))?/i
        );
        if (!tsMatch) continue;

        const isoDate = parseIsoDateToken(tsMatch[1]);
        const clock = parseClockToken(tsMatch[2], tsMatch[3]);
        if (!isoDate || !clock) continue;

        const beforeTs = line.slice(0, tsMatch.index).trim();
        const afterTs = line.slice(tsMatch.index + tsMatch[0].length).trim();
        const beforeTokens = beforeTs.split(/[\t,|;\s]+/).filter(Boolean);
        const afterTokens = afterTs.split(/[\t,|;\s]+/).filter(Boolean);

        // Pick employee ID from before-timestamp tokens (matches userMap if available, else last/first ID token)
        let rawEmpId = '';
        if (beforeTokens.length === 1) {
            rawEmpId = beforeTokens[0];
        } else if (beforeTokens.length > 1) {
            const matchedTok = beforeTokens.find((t) => resolveMappedEmployee(t, userMap, amsUsers, knownEmployees));
            rawEmpId = matchedTok || beforeTokens[0];
        } else {
            rawEmpId = afterTokens.find((t) => /^[A-Za-z0-9_-]{1,20}$/.test(t) && !/^(in|out|0|1|2|3|4|5)$/i.test(t)) || '';
        }
        if (!rawEmpId) continue;

        // Extract optional inline employee name if present before timestamp
        let inlineName = '';
        if (beforeTokens.length > 1) {
            const nameTokens = beforeTokens.filter((t) => t !== rawEmpId && /[A-Za-z]{2,}/.test(t) && !/^\d+$/.test(t));
            if (nameTokens.length) inlineName = nameTokens.join(' ');
        }

        // Detect IN / OUT state cleanly
        let direction = null;
        if (/\b(in|check[\s_-]*in|c\/in)\b/i.test(afterTs) || /\b(in|check[\s_-]*in)\b/i.test(beforeTs)) {
            direction = 'IN';
        } else if (/\b(out|check[\s_-]*out|c\/out)\b/i.test(afterTs) || /\b(out|check[\s_-]*out)\b/i.test(beforeTs)) {
            direction = 'OUT';
        } else if (afterTokens.length >= 2 && /^(0|1|4|5)$/.test(afterTokens[1])) {
            direction = afterTokens[1] === '1' || afterTokens[1] === '5' ? 'OUT' : 'IN';
        } else if (afterTokens.length >= 1 && /^(0|1)$/.test(afterTokens[0])) {
            direction = afterTokens[0] === '1' ? 'OUT' : 'IN';
        }

        const normKey = normalizeEmpId(rawEmpId).alnum || rawEmpId;
        if (!punchesByEmp.has(normKey)) {
            punchesByEmp.set(normKey, {
                rawId: rawEmpId,
                inlineName,
                punches: [],
            });
        }
        punchesByEmp.get(normKey).punches.push({ isoDate, clock, direction });
    }

    if (punchesByEmp.size === 0) {
        throw new Error(`No timestamped punch logs found in ${attendanceFile.name}`);
    }

    const addZeroPunchIfMissing = (candidateId, candidateName) => {
        const cleanId = mapBiometricEmpId(candidateId);
        if (!cleanId) return;
        const cleanNameKey = String(candidateName || '').trim().toLowerCase().replace(/[^a-z]/g, '');
        const alreadyPresent = Array.from(punchesByEmp.values()).some((entry) => {
            if (isSameEmpId(entry.rawId, cleanId)) return true;
            const resolvedEntryName =
                entry.inlineName || resolveMappedEmployee(entry.rawId, userMap, amsUsers, knownEmployees)?.employeeName || '';
            if (cleanNameKey && resolvedEntryName) {
                const entryNameKey = String(resolvedEntryName).trim().toLowerCase().replace(/[^a-z]/g, '');
                if (entryNameKey && (entryNameKey === cleanNameKey || entryNameKey.startsWith(cleanNameKey) || cleanNameKey.startsWith(entryNameKey))) {
                    return true;
                }
            }
            return false;
        });
        if (!alreadyPresent) {
            const key = normalizeEmpId(cleanId).alnum || cleanId;
            punchesByEmp.set(key, { rawId: cleanId, inlineName: candidateName || '', punches: [] });
        }
    };

    // Ensure employees present in Username_with-id.txt with 0 punches are also included
    mappedList.forEach(({ employeeId, employeeName }) => {
        addZeroPunchIfMissing(employeeId, employeeName);
    });

    // When uploading raw .txt without a companion mapping file, preserve known 0-punch staff
    if (mappedList.length === 0) {
        (knownEmployees || []).forEach((emp) => {
            addZeroPunchIfMissing(emp.employeeId, emp.employeeName);
        });
        (amsUsers || [])
            .filter((u) => u.isActive !== false && u.isActive !== 0)
            .forEach((u) => {
                if (u.employeeId) addZeroPunchIfMissing(u.employeeId, u.name);
            });
    }

    const SHIFT_IN_LIMIT = 9 * 3600 + 45 * 60;  // 09:45:00
    const SHIFT_OUT_TARGET = 17 * 3600 + 30 * 60; // 17:30:00
    const MONTHLY_ALLOWANCE = 120;

    const employees = [];
    punchesByEmp.forEach(({ rawId, inlineName, punches }) => {
        const mapped = resolveMappedEmployee(rawId, userMap, amsUsers, knownEmployees);
        const employeeId = mapBiometricEmpId(mapped?.employeeId || rawId);
        const employeeName = mapped?.employeeName || inlineName || `Staff ${employeeId}`;

        const byDate = new Map();
        punches.forEach((p) => {
            if (!byDate.has(p.isoDate)) byDate.set(p.isoDate, []);
            byDate.get(p.isoDate).push(p);
        });

        const sortedDates = Array.from(byDate.keys()).sort();
        const dailyLogs = [];
        const lateDateNotes = [];
        const earlyDateNotes = [];
        let totalLateMinutes = 0;
        let totalEarlyMinutes = 0;

        sortedDates.forEach((isoDate) => {
            const dayPunches = byDate.get(isoDate).sort((a, b) => a.clock.localeCompare(b.clock));
            const dtObj = new Date(`${isoDate}T00:00:00`);
            const dayName = Number.isNaN(dtObj.getTime())
                ? ''
                : dtObj.toLocaleDateString('en-US', { weekday: 'long' });

            const ins = [];
            const outs = [];
            const seqParts = [];
            const remarks = [];
            let openInSec = null;
            let presenceSecs = 0;
            let lastWasIn = false;

            dayPunches.forEach((p, idx) => {
                const dir = p.direction || (idx % 2 === 0 ? 'IN' : 'OUT');
                const sec = clockToSeconds(p.clock);
                seqParts.push(`${dir} ${p.clock}`);

                if (dir === 'IN') {
                    ins.push(p.clock);
                    if (lastWasIn) {
                        remarks.push(`Repeated IN at ${p.clock}`);
                    }
                    if (openInSec === null && sec !== null) {
                        openInSec = sec;
                    }
                    lastWasIn = true;
                } else {
                    outs.push(p.clock);
                    if (openInSec !== null && sec !== null && sec >= openInSec) {
                        presenceSecs += sec - openInSec;
                        openInSec = null;
                    } else if (!lastWasIn) {
                        remarks.push(`OUT without prior IN at ${p.clock}`);
                    }
                    lastWasIn = false;
                }
            });

            if (lastWasIn && ins.length > 0 && outs.length === 0) {
                remarks.push(`IN without following OUT at ${ins[0]}`);
            }

            const firstIn = ins[0] || '';
            const finalOut = outs[outs.length - 1] || '';
            const firstInSec = clockToSeconds(firstIn);
            const finalOutSec = clockToSeconds(finalOut);

            const lateMins = firstInSec !== null && firstInSec > SHIFT_IN_LIMIT
                ? Number(((firstInSec - SHIFT_IN_LIMIT) / 60).toFixed(2))
                : 0;
            const earlyMins = finalOutSec !== null && finalOutSec < SHIFT_OUT_TARGET
                ? Number(((SHIFT_OUT_TARGET - finalOutSec) / 60).toFixed(2))
                : 0;
            const permMins = Number((lateMins + earlyMins).toFixed(2));

            if (lateMins > 0) {
                totalLateMinutes += lateMins;
                lateDateNotes.push(`${formatDateShort(isoDate)} (${formatMinutesDuration(lateMins)})`);
            }
            if (earlyMins > 0) {
                totalEarlyMinutes += earlyMins;
                earlyDateNotes.push(`${formatDateShort(isoDate)} (${formatMinutesDuration(earlyMins)})`);
            }

            dailyLogs.push({
                employeeId,
                employeeName,
                date: isoDate,
                day: dayName,
                firstIn,
                finalOut,
                in1: ins[0] || '',
                out1: outs[0] || '',
                in2: ins[1] || '',
                out2: outs[1] || '',
                in3: ins[2] || '',
                out3: outs[2] || '',
                in4: ins[3] || '',
                out4: outs[3] || '',
                presenceMinutes: Number((presenceSecs / 60).toFixed(2)),
                lateMinutes: lateMins,
                earlyLeaveMinutes: earlyMins,
                permissionMinutes: permMins,
                punchCount: dayPunches.length,
                punchSequence: seqParts.join(' | '),
                reviewRemarks: remarks.join('; '),
            });
        });

        totalLateMinutes = Number(totalLateMinutes.toFixed(2));
        totalEarlyMinutes = Number(totalEarlyMinutes.toFixed(2));
        const totalPermissionMinutes = Number((totalLateMinutes + totalEarlyMinutes).toFixed(2));
        const remainingAllowanceMinutes = Number(Math.max(0, MONTHLY_ALLOWANCE - totalPermissionMinutes).toFixed(2));
        const excessPermissionMinutes = Number(Math.max(0, totalPermissionMinutes - MONTHLY_ALLOWANCE).toFixed(2));

        employees.push({
            employeeId,
            employeeName,
            daysCheckedIn: sortedDates.length,
            lateDays: lateDateNotes.length,
            lateDates: lateDateNotes.join(', '),
            totalLateMinutes,
            earlyLeaveDays: earlyDateNotes.length,
            earlyLeaveDates: earlyDateNotes.join(', '),
            totalEarlyMinutes,
            totalPermissionMinutes,
            monthlyAllowanceMinutes: MONTHLY_ALLOWANCE,
            remainingAllowanceMinutes,
            excessPermissionMinutes,
            permissionStatus: excessPermissionMinutes > 0 ? 'EXCEEDED' : 'Within allowance',
            scheduledWorkingDays: null,
            approvedPaidLeave: null,
            monthlyGrossSalary: null,
            salaryNotes: 'Enter scheduled working days, approved paid leave/holidays and gross salary to estimate pay.',
            dailyLogs,
        });
    });

    employees.sort((a, b) => a.employeeName.localeCompare(b.employeeName));

    const monthGuess = detectMonthLabel('', attendanceFile.name, employees, fallbackMonthLabel);
    const combinedNames = mappingFile ? `${attendanceFile.name} + ${mappingFile.name}` : attendanceFile.name;
    return {
        label: `${monthGuess} – Biometric Attendance & Salary`,
        monthLabel: monthGuess,
        fileName: combinedNames,
        employees,
    };
};
