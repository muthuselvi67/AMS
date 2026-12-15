import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Search, Upload, FileText, Clock, AlertTriangle, CheckCircle2,
    CalendarDays, IndianRupee, UserCheck, Users, ExternalLink, X,
    ChevronDown, ChevronUp, ShieldAlert, Fingerprint
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/ui/Modal';
import nov2026Seed from '../../data/november2026Biometric.json';
import {
    parseBiometricWorkbook,
    parseBiometricTextFiles,
    isAttendancePunchText,
    resolveKnownEmployeeName,
    mapBiometricEmpId,
    findMatchingAmsUser,
    isSameEmpId,
    normalizeEmpId,
    formatMinutesDuration,
    formatClock12h,
    computeIndicativeSalary,
} from '../../utils/biometricParser';

const formatCurrency = (amount) => {
    if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—';
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
    }).format(Number(amount));
};

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const normalizeMonthDisplay = (raw) => {
    const text = String(raw || '').trim();
    if (!text) return '';
    const match = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    if (match) {
        const canonical = MONTH_NAMES.find((m) => m.toLowerCase() === match[1].toLowerCase());
        return `${canonical} ${match[2]}`;
    }
    return text.replace(/\b([A-Za-z]+)\b/g, (word) => {
        const canonical = MONTH_NAMES.find((m) => m.toLowerCase() === word.toLowerCase());
        return canonical || word;
    });
};

const getMonthSortKey = (label) => {
    const match = String(label || '').match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    if (!match) return Number.MAX_SAFE_INTEGER;
    const monthIdx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
    return Number(match[2]) * 100 + monthIdx;
};

const compareEmpIds = (aId, bId) => {
    const aStr = String(aId ?? '').trim();
    const bStr = String(bId ?? '').trim();
    if (/^\d+$/.test(aStr) && /^\d+$/.test(bStr)) {
        const diff = Number(aStr) - Number(bStr);
        if (diff !== 0) return diff;
        return aStr.length - bStr.length;
    }
    return aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' });
};

const getDefaultWorkingDaysForMonth = (monthLabel) => {
    const match = String(monthLabel || '').match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
    if (!match) return 25;
    const monthIdx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
    const year = Number(match[2]);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    let workingDays = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
        if (new Date(year, monthIdx, d).getDay() !== 0) workingDays += 1;
    }
    return workingDays || 25;
};

const getAmsGrossSalary = (amsUser) => {
    if (!amsUser) return null;
    const base = Number(amsUser.salaryBase ?? amsUser.salary?.base ?? 0) || 0;
    const hra = Number(amsUser.salaryHra ?? amsUser.salary?.allowances?.hra ?? 0) || 0;
    const transport = Number(amsUser.salaryTransport ?? amsUser.salary?.allowances?.transport ?? 0) || 0;
    const other = Number(amsUser.salaryOther ?? amsUser.salary?.allowances?.other ?? 0) || 0;
    const total = base + hra + transport + other;
    return total > 0 ? total : null;
};

const hasNumericValue = (v) => v !== null && v !== '' && v !== undefined && !Number.isNaN(Number(v));

const resolveEffectiveSalaryInputs = (emp, amsUsers, defaultWorkingDays) => {
    const amsMatch = findMatchingAmsUser(emp, amsUsers);
    const amsGross = getAmsGrossSalary(amsMatch);
    const scheduledWorkingDays = hasNumericValue(emp?.scheduledWorkingDays)
        ? Number(emp.scheduledWorkingDays)
        : defaultWorkingDays;
    const approvedPaidLeave = hasNumericValue(emp?.approvedPaidLeave)
        ? Number(emp.approvedPaidLeave)
        : 0;
    const monthlyGrossSalary = hasNumericValue(emp?.monthlyGrossSalary)
        ? Number(emp.monthlyGrossSalary)
        : amsGross;
    return {
        amsMatch,
        scheduledWorkingDays,
        approvedPaidLeave,
        monthlyGrossSalary,
        isAutoSalary: !hasNumericValue(emp?.monthlyGrossSalary) && amsGross !== null,
    };
};

const isExceeded = (emp) =>
    String(emp?.permissionStatus || '').toUpperCase() === 'EXCEEDED' ||
    Number(emp?.excessPermissionMinutes || 0) > 0;

const buildLocalBatch = (seed, id = 'local-nov-2026') => ({
    id,
    label: seed.label,
    monthLabel: seed.monthLabel,
    fileName: seed.fileName,
    createdAt: new Date().toISOString(),
    employees: seed.employees.map((e, idx) => ({ ...e, id: e.id || `local-${idx}` })),
});

const BiometricLookup = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const fileInputRef = useRef(null);
    const grossSalaryInputRef = useRef(null);
    const mappingFileInputRef = useRef(null);
    const attendanceFileInputRef = useRef(null);
    const summaryTableRef = useRef(null);
    const seededOnceRef = useRef(false);

    const rolePrefix = user?.role === 'hr' ? '/hr' : '/admin';

    const [batches, setBatches] = useState([]);
    const [activeBatchId, setActiveBatchId] = useState(null);
    const [selectedMonthLabel, setSelectedMonthLabel] = useState('November 2026');
    const [activeBatchMeta, setActiveBatchMeta] = useState(null);
    const [employees, setEmployees] = useState([]);
    const [amsUsers, setAmsUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadDialog, setUploadDialog] = useState(null); // { mode: 'excel' | 'txt', parsed, fileName, monthLabel, employeeCount, attendanceFile?, mappingFile?, error? }

    const [empIdQuery, setEmpIdQuery] = useState('');
    const [selectedEmpId, setSelectedEmpId] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'within' | 'exceeded' | 'active'
    const [sortConfig, setSortConfig] = useState({ key: 'employeeId', dir: 'asc' });
    const [showDailyLogs, setShowDailyLogs] = useState(true);
    const [centerToast, setCenterToast] = useState(null);

    const showCenterToast = (message, type = 'success', details = {}) => {
        setCenterToast({
            message,
            type,
            title: details.title || (type === 'error' ? 'Notice' : 'Saved Successfully'),
            subjectName: details.subjectName || '',
            subjectDetail: details.subjectDetail || '',
        });
    };

    // Editable salary inputs for the currently inspected employee
    const [salaryDraft, setSalaryDraft] = useState({
        scheduledWorkingDays: '',
        approvedPaidLeave: '',
        monthlyGrossSalary: '',
        salaryNotes: '',
    });

    const enrichRowsWithKnownNames = (rows, usersList = amsUsers) => {
        const knownPool = nov2026Seed?.employees || [];
        return (rows || [])
            .map((row) => {
                const canonicalId = mapBiometricEmpId(row.employeeId);
                const updatedLogs = Array.isArray(row.dailyLogs)
                    ? row.dailyLogs.map((log) => ({
                          ...log,
                          employeeId: mapBiometricEmpId(log.employeeId || canonicalId),
                      }))
                    : row.dailyLogs;
                return {
                    ...row,
                    employeeId: canonicalId,
                    employeeName: resolveKnownEmployeeName({ ...row, employeeId: canonicalId }, usersList, knownPool),
                    dailyLogs: updatedLogs,
                };
            })
            .sort((a, b) => String(a.employeeName || '').localeCompare(String(b.employeeName || '')));
    };

    const applyBatchData = (batchObj, rows, usersList = amsUsers) => {
        const displayMonth = normalizeMonthDisplay(batchObj?.monthLabel);
        const normalizedMeta = batchObj ? { ...batchObj, monthLabel: displayMonth || batchObj.monthLabel } : batchObj;
        setActiveBatchMeta(normalizedMeta);
        setActiveBatchId(batchObj.id);
        if (displayMonth) {
            setSelectedMonthLabel(displayMonth);
        }
        setEmployees(enrichRowsWithKnownNames(rows, usersList));
    };

    useEffect(() => {
        if (!amsUsers.length) return;
        setEmployees((prev) => {
            if (!prev.some((r) => !r.employeeName || /^staff\s+/i.test(String(r.employeeName).trim()))) {
                return prev;
            }
            return enrichRowsWithKnownNames(prev, amsUsers);
        });
    }, [amsUsers]);

    const monthBatchOptions = useMemo(() => {
        const byMonthKey = new Map();

        batches.forEach((b) => {
            const displayMonth = normalizeMonthDisplay(b.monthLabel || b.label) || `Batch #${b.id}`;
            const key = displayMonth.toLowerCase();
            if (!byMonthKey.has(key)) {
                const count = b.employeeCount ?? (String(b.id) === String(activeBatchId) ? employees.length : 0);
                byMonthKey.set(key, {
                    value: String(b.id),
                    label: `${displayMonth} (${count} staff)`,
                    monthLabel: displayMonth,
                });
            }
        });

        return Array.from(byMonthKey.values()).sort(
            (a, b) => getMonthSortKey(a.monthLabel) - getMonthSortKey(b.monthLabel)
        );
    }, [batches, activeBatchId, employees.length]);

    const currentSelectValue = useMemo(() => {
        if (activeBatchId !== null && activeBatchId !== undefined) {
            const direct = String(activeBatchId);
            if (monthBatchOptions.some((o) => o.value === direct)) {
                return direct;
            }
            const byMonth = monthBatchOptions.find(
                (o) => o.monthLabel.toLowerCase() === normalizeMonthDisplay(selectedMonthLabel).toLowerCase()
            );
            if (byMonth) return byMonth.value;
        }
        return monthBatchOptions[0]?.value || '';
    }, [activeBatchId, selectedMonthLabel, monthBatchOptions]);

    const handleMonthOrBatchChange = (val) => {
        setSelectedEmpId('');
        setEmpIdQuery('');
        setStatusFilter('all');

        const matchedBatch = batches.find((b) => String(b.id) === String(val));
        if (matchedBatch && matchedBatch.employees) {
            applyBatchData(matchedBatch, matchedBatch.employees);
        } else {
            loadBatchById(val);
        }
    };

    const isApiOk = (res) => Boolean(res?.status === true || res?.success === true);

    const loadBatchById = async (batchId) => {
        try {
            const { data } = await api.get(`/biometric/batches/${batchId}`);
            if (isApiOk(data) && data?.data) {
                const rows = data.data.employees || [];
                applyBatchData(data.data.batch, rows);
                return rows;
            }
        } catch {
            showCenterToast('Failed to load biometric batch details', 'error', {
                title: 'Load Failed',
                subjectName: 'Biometric Batch',
                subjectDetail: 'Unable to fetch saved attendance summary',
            });
        }
        return [];
    };

    useEffect(() => {
        let mounted = true;
        const loadSeedFallback = () => {
            const fallback = buildLocalBatch(nov2026Seed);
            setBatches([{ ...fallback, employeeCount: fallback.employees.length }]);
            applyBatchData(fallback, fallback.employees);
        };

        const init = async () => {
            setLoading(true);
            try {
                const [usersRes, batchesRes] = await Promise.all([
                    api.get('/users').catch(() => ({ data: { data: [] } })),
                    api.get('/biometric/batches').catch(() => ({ data: { data: null } })),
                ]);
                if (!mounted) return;
                setAmsUsers(usersRes?.data?.data || []);

                const rawBatchList = batchesRes?.data?.data;
                const populatedBatches = Array.isArray(rawBatchList)
                    ? rawBatchList.filter((b) => Number(b.employeeCount) > 0)
                    : null;

                if (Array.isArray(populatedBatches) && populatedBatches.length > 0) {
                    setBatches(populatedBatches);
                    const loadedRows = await loadBatchById(populatedBatches[0].id);
                    if (mounted && loadedRows.length === 0) {
                        loadSeedFallback();
                    }
                } else if (Array.isArray(rawBatchList) && !seededOnceRef.current) {
                    // First run: seed November 2026 ESSL workbook into MySQL so Admin & HR share it
                    seededOnceRef.current = true;
                    try {
                        const importRes = await api.post('/biometric/import', nov2026Seed);
                        if (isApiOk(importRes?.data) && importRes?.data?.data?.batch) {
                            const createdBatch = importRes.data.data.batch;
                            const importedEmployees = importRes.data.data.employees || [];
                            if (importedEmployees.length > 0) {
                                setBatches([{ ...createdBatch, employeeCount: importedEmployees.length }]);
                                applyBatchData(createdBatch, importedEmployees);
                            } else {
                                loadSeedFallback();
                            }
                        } else {
                            loadSeedFallback();
                        }
                    } catch {
                        loadSeedFallback();
                    }
                } else {
                    loadSeedFallback();
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        init();
        return () => {
            mounted = false;
        };
    }, []);

    // Auto-select matching employee when typing an Employee ID or clicking a row
    const matchingSuggestions = useMemo(() => {
        const q = empIdQuery.trim();
        if (!q) return [];
        const { raw, alnum, strippedZero } = normalizeEmpId(q);

        return employees.filter((emp) => {
            if (isSameEmpId(emp.employeeId, q)) return true;
            const amsMatch = findMatchingAmsUser(emp, amsUsers);
            if (amsMatch && isSameEmpId(amsMatch.employeeId, q)) return true;

            const empNorm = normalizeEmpId(emp.employeeId);
            const nameLower = String(emp.employeeName || '').toLowerCase();
            return (
                empNorm.raw.includes(raw) ||
                (alnum && empNorm.alnum.includes(alnum)) ||
                (strippedZero && empNorm.strippedZero.includes(strippedZero)) ||
                nameLower.includes(raw)
            );
        });
    }, [empIdQuery, employees, amsUsers]);

    const exactEmployee = useMemo(() => {
        if (selectedEmpId) {
            const bySel = employees.find((e) => String(e.employeeId) === String(selectedEmpId));
            if (bySel) return bySel;
        }
        const q = empIdQuery.trim();
        if (!q) return null;

        const direct = employees.find((e) => isSameEmpId(e.employeeId, q));
        if (direct) return direct;

        // Check if entered ID matches AMS employee_id (e.g. LL-101022-001) and link to biometric row
        const amsMatchedUser = amsUsers.find((u) => isSameEmpId(u.employeeId, q));
        if (amsMatchedUser) {
            const linked = employees.find((e) => findMatchingAmsUser(e, [amsMatchedUser]));
            if (linked) return linked;
        }

        if (matchingSuggestions.length === 1) return matchingSuggestions[0];
        return null;
    }, [selectedEmpId, empIdQuery, employees, amsUsers, matchingSuggestions]);

    const defaultWorkingDays = useMemo(
        () => getDefaultWorkingDaysForMonth(activeBatchMeta?.monthLabel || selectedMonthLabel),
        [activeBatchMeta?.monthLabel, selectedMonthLabel]
    );

    useEffect(() => {
        if (!exactEmployee) return;
        const resolved = resolveEffectiveSalaryInputs(exactEmployee, amsUsers, defaultWorkingDays);
        setSalaryDraft({
            scheduledWorkingDays: resolved.scheduledWorkingDays ?? '',
            approvedPaidLeave: resolved.approvedPaidLeave ?? '',
            monthlyGrossSalary: resolved.monthlyGrossSalary ?? '',
            salaryNotes: exactEmployee.salaryNotes ?? '',
        });
    }, [exactEmployee, amsUsers, defaultWorkingDays]);

    const matchedAmsUser = useMemo(
        () => (exactEmployee ? findMatchingAmsUser(exactEmployee, amsUsers) : null),
        [exactEmployee, amsUsers]
    );

    const liveCalc = useMemo(() => {
        if (!exactEmployee) return { payableDays: null, perDaySalary: null, indicativeSalary: null };
        return computeIndicativeSalary({
            ...exactEmployee,
            scheduledWorkingDays: salaryDraft.scheduledWorkingDays,
            approvedPaidLeave: salaryDraft.approvedPaidLeave,
            monthlyGrossSalary: salaryDraft.monthlyGrossSalary,
        });
    }, [exactEmployee, salaryDraft]);

    const stats = useMemo(() => {
        const total = employees.length;
        const exceeded = employees.filter(isExceeded).length;
        const within = total - exceeded;
        const activeCheckedIn = employees.filter((e) => Number(e.daysCheckedIn) > 0).length;
        return { total, within, exceeded, activeCheckedIn };
    }, [employees]);

    const handleSortColumn = (key) => {
        setSortConfig((prev) =>
            prev.key === key
                ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                : { key, dir: 'asc' }
        );
    };

    const filteredTableRows = useMemo(() => {
        const base = empIdQuery.trim() ? matchingSuggestions : employees;
        const filtered = base.filter((emp) => {
            if (statusFilter === 'exceeded') return isExceeded(emp);
            if (statusFilter === 'within') return !isExceeded(emp);
            if (statusFilter === 'active') return Number(emp.daysCheckedIn) > 0;
            return true;
        });

        const { key, dir } = sortConfig;
        const sign = dir === 'desc' ? -1 : 1;

        return [...filtered].sort((a, b) => {
            let cmp = 0;
            switch (key) {
                case 'employeeId':
                    cmp = compareEmpIds(a.employeeId, b.employeeId);
                    break;
                case 'employeeName':
                    cmp = String(a.employeeName || '').localeCompare(String(b.employeeName || ''), undefined, { sensitivity: 'base' });
                    break;
                case 'daysCheckedIn':
                    cmp = (Number(a.daysCheckedIn) || 0) - (Number(b.daysCheckedIn) || 0);
                    break;
                case 'late':
                    cmp = (Number(a.totalLateMinutes) || 0) - (Number(b.totalLateMinutes) || 0);
                    break;
                case 'earlyLeave':
                    cmp = (Number(a.totalEarlyMinutes) || 0) - (Number(b.totalEarlyMinutes) || 0);
                    break;
                case 'permission':
                    cmp = (Number(a.totalPermissionMinutes) || 0) - (Number(b.totalPermissionMinutes) || 0);
                    break;
                case 'excessLeft': {
                    const aVal = isExceeded(a) ? Number(a.excessPermissionMinutes || 0) : -Number(a.remainingAllowanceMinutes || 0);
                    const bVal = isExceeded(b) ? Number(b.excessPermissionMinutes || 0) : -Number(b.remainingAllowanceMinutes || 0);
                    cmp = aVal - bVal;
                    break;
                }
                case 'status':
                    cmp = Number(isExceeded(a)) - Number(isExceeded(b));
                    break;
                default:
                    cmp = compareEmpIds(a.employeeId, b.employeeId);
            }
            if (cmp !== 0) return cmp * sign;
            return compareEmpIds(a.employeeId, b.employeeId);
        });
    }, [employees, matchingSuggestions, empIdQuery, statusFilter, sortConfig]);

    const handleSelectEmployee = (emp) => {
        setSelectedEmpId(emp.employeeId);
        setEmpIdQuery(emp.employeeId);
    };

    const handleLookupSubmit = (e) => {
        e.preventDefault();
        const q = empIdQuery.trim();
        if (!q) {
            showCenterToast('Enter an Employee ID or name', 'error', {
                title: 'Search Required',
                subjectName: 'Biometric Lookup',
                subjectDetail: 'Type an Employee ID or staff name to view details',
            });
            return;
        }
        if (exactEmployee) {
            setSelectedEmpId(exactEmployee.employeeId);
        } else if (matchingSuggestions.length > 0) {
            handleSelectEmployee(matchingSuggestions[0]);
        } else {
            showCenterToast(`No biometric record found for "${q}"`, 'error', {
                title: 'No Match Found',
                subjectName: q,
                subjectDetail: selectedMonthLabel || 'Current Batch',
            });
        }
    };

    const openUploadModal = (mode) => {
        setUploadDialog({
            mode,
            parsed: null,
            fileName: '',
            monthLabel: normalizeMonthDisplay(selectedMonthLabel) || 'November 2026',
            employeeCount: 0,
            attendanceFile: null,
            mappingFile: null,
            error: '',
        });
    };

    const importSelectedFiles = async (fileList, forcedMode = null) => {
        const files = Array.from(fileList || []).filter(Boolean);
        if (!files.length) return;

        const excelFile = files.find((f) => /\.(xlsx|xls|csv)$/i.test(f.name));
        const txtFiles = files.filter((f) => /\.txt$/i.test(f.name));
        const mode = forcedMode || (excelFile ? 'excel' : 'txt');

        setUploading(true);
        try {
            if (mode === 'excel' && excelFile) {
                const parsed = await parseBiometricWorkbook(excelFile);
                const detectedMonth = normalizeMonthDisplay(parsed.monthLabel) || selectedMonthLabel;
                setUploadDialog({
                    mode: 'excel',
                    parsed,
                    fileName: excelFile.name,
                    monthLabel: detectedMonth,
                    employeeCount: parsed.employees.length,
                    attendanceFile: null,
                    mappingFile: null,
                    error: '',
                });
                return;
            }

            if (txtFiles.length > 0) {
                let attendanceFile = uploadDialog?.mode === 'txt' ? uploadDialog.attendanceFile : null;
                let mappingFile = uploadDialog?.mode === 'txt' ? uploadDialog.mappingFile : null;

                for (const f of txtFiles) {
                    const text = await f.text();
                    if (isAttendancePunchText(text)) {
                        attendanceFile = f;
                    } else {
                        mappingFile = f;
                    }
                }

                if (!attendanceFile && mappingFile) {
                    setUploadDialog({
                        mode: 'txt',
                        parsed: null,
                        fileName: mappingFile.name,
                        monthLabel: selectedMonthLabel,
                        employeeCount: 0,
                        attendanceFile: null,
                        mappingFile,
                        error: '',
                    });
                    return;
                }

                const parsed = await parseBiometricTextFiles({
                    attendanceFile,
                    mappingFile,
                    amsUsers,
                    knownEmployees: [...employees, ...(nov2026Seed?.employees || [])],
                    fallbackMonthLabel: selectedMonthLabel,
                });
                const detectedMonth = normalizeMonthDisplay(parsed.monthLabel) || selectedMonthLabel;
                setUploadDialog({
                    mode: 'txt',
                    parsed,
                    fileName: parsed.fileName,
                    monthLabel: detectedMonth,
                    employeeCount: parsed.employees.length,
                    attendanceFile,
                    mappingFile,
                    error: '',
                });
            }
        } catch (err) {
            const isLockedError =
                err?.name === 'NotReadableError' ||
                /could not be read|permission|in use|lock/i.test(String(err?.message || ''));
            setUploadDialog({
                mode,
                parsed: null,
                fileName: files.map((f) => f.name).join(', '),
                monthLabel: uploadDialog?.monthLabel || selectedMonthLabel,
                employeeCount: 0,
                attendanceFile: null,
                mappingFile: null,
                error: isLockedError
                    ? 'This file is currently open in Excel or locked by Windows. Please close it in Excel and try again.'
                    : err?.message || 'This file does not match the required ESSL format',
            });
        } finally {
            setUploading(false);
        }
    };

    const attachCompanionTextFile = async (file, role) => {
        if (!file) return;
        const base = uploadDialog || {
            mode: 'txt',
            monthLabel: selectedMonthLabel,
            attendanceFile: null,
            mappingFile: null,
        };
        const nextAttendance = role === 'attendance' ? file : base.attendanceFile;
        const nextMapping = role === 'mapping' ? file : base.mappingFile;

        if (!nextAttendance) {
            setUploadDialog({
                mode: 'txt',
                parsed: null,
                fileName: nextMapping?.name || '',
                monthLabel: base.monthLabel || selectedMonthLabel,
                employeeCount: 0,
                attendanceFile: null,
                mappingFile: nextMapping,
                error: '',
            });
            return;
        }

        setUploading(true);
        try {
            const parsed = await parseBiometricTextFiles({
                attendanceFile: nextAttendance,
                mappingFile: nextMapping,
                amsUsers,
                knownEmployees: [...employees, ...(nov2026Seed?.employees || [])],
                fallbackMonthLabel: base.monthLabel || selectedMonthLabel,
            });
            const detectedMonth = normalizeMonthDisplay(parsed.monthLabel) || base.monthLabel || selectedMonthLabel;
            setUploadDialog({
                mode: 'txt',
                parsed,
                fileName: parsed.fileName,
                monthLabel: detectedMonth,
                employeeCount: parsed.employees.length,
                attendanceFile: nextAttendance,
                mappingFile: nextMapping,
                error: '',
            });
        } catch (err) {
            setUploadDialog({
                mode: 'txt',
                parsed: null,
                fileName: file.name,
                monthLabel: base.monthLabel || selectedMonthLabel,
                employeeCount: 0,
                attendanceFile: role === 'attendance' ? file : base.attendanceFile,
                mappingFile: role === 'mapping' ? file : base.mappingFile,
                error: err?.message || 'Failed to parse biometric .txt file',
            });
        } finally {
            setUploading(false);
        }
    };

    const confirmImportWorkbook = async (e) => {
        e?.preventDefault?.();
        if (!uploadDialog?.parsed) return;
        const { parsed, monthLabel, mode } = uploadDialog;
        const fileKindLabel = mode === 'txt' ? 'TXT file' : 'Excel file';
        const finalMonthLabel = normalizeMonthDisplay(monthLabel) || monthLabel;
        const payload = {
            ...parsed,
            monthLabel: finalMonthLabel,
            label: parsed.label || `${finalMonthLabel} – Biometric Attendance & Salary`,
        };
        const monthKey = finalMonthLabel.toLowerCase();

        setUploading(true);
        try {
            const { data } = await api.post('/biometric/import', payload);
            if (isApiOk(data) && data?.data?.batch) {
                const newBatch = {
                    ...data.data.batch,
                    monthLabel: normalizeMonthDisplay(data.data.batch.monthLabel) || finalMonthLabel,
                };
                const newEmployees = data.data.employees || [];
                setBatches((prev) => [
                    { ...newBatch, employeeCount: newEmployees.length },
                    ...prev.filter(
                        (b) =>
                            String(b.id) !== String(newBatch.id) &&
                            normalizeMonthDisplay(b.monthLabel || b.label).toLowerCase() !== monthKey
                    ),
                ]);
                applyBatchData(newBatch, newEmployees);
                setSelectedEmpId('');
                setUploadDialog(null);
                showCenterToast(`${fileKindLabel} uploaded (${newEmployees.length} staff · ${newBatch.monthLabel})`, 'success', {
                    title: `${fileKindLabel} Uploaded`,
                    subjectName: newBatch.monthLabel,
                    subjectDetail: `${newEmployees.length} employees imported cleanly`,
                });
                return;
            }
            throw new Error('Backend import returned unexpected payload');
        } catch {
            // Local fallback if backend persistence is unavailable
            const local = buildLocalBatch(payload, `local-${Date.now()}`);
            setBatches((prev) => [
                { ...local, employeeCount: local.employees.length },
                ...prev.filter(
                    (b) => normalizeMonthDisplay(b.monthLabel || b.label).toLowerCase() !== monthKey
                ),
            ]);
            applyBatchData(local, local.employees);
            setSelectedEmpId('');
            setUploadDialog(null);
            showCenterToast(`${fileKindLabel} uploaded (${local.employees.length} staff · ${finalMonthLabel})`, 'success', {
                title: `${fileKindLabel} Uploaded`,
                subjectName: finalMonthLabel,
                subjectDetail: `${local.employees.length} employees imported cleanly`,
            });
        } finally {
            setUploading(false);
        }
    };

    const handleDropWorkbook = async (e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer?.files || []).filter((f) => /\.(xlsx|xls|csv|txt)$/i.test(f.name));
        if (files.length > 0) {
            await importSelectedFiles(files);
        }
    };

    const handleKpiCardClick = (filterKey) => {
        setStatusFilter((prev) => (filterKey !== 'all' && prev === filterKey ? 'all' : filterKey));
        setSelectedEmpId('');
        setEmpIdQuery('');
        setTimeout(() => {
            summaryTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 40);
    };

    const kpiCards = [
        {
            key: 'all',
            title: 'Total Records',
            value: stats.total,
            subtitle: activeBatchMeta?.monthLabel || 'Current Batch',
            subtitleColor: 'var(--text-muted)',
            color: 'var(--primary)',
            iconBg: 'var(--primary-light)',
            shadow: 'rgba(155, 124, 253, 0.24)',
            Icon: Users,
        },
        {
            key: 'within',
            title: 'Within Allowance',
            value: stats.within,
            subtitle: '≤ 120 mins permission',
            subtitleColor: 'var(--success)',
            color: 'var(--success)',
            iconBg: 'var(--success-light)',
            shadow: 'rgba(16, 185, 129, 0.24)',
            Icon: CheckCircle2,
        },
        {
            key: 'exceeded',
            title: 'Exceeded Allowance',
            value: stats.exceeded,
            subtitle: '> 120 mins used',
            subtitleColor: 'var(--danger)',
            color: 'var(--danger)',
            iconBg: 'var(--danger-light)',
            shadow: 'rgba(239, 68, 68, 0.24)',
            Icon: AlertTriangle,
        },
        {
            key: 'active',
            title: 'Checked-In Staff',
            value: stats.activeCheckedIn,
            subtitle: 'With punch logs',
            subtitleColor: '#3B82F6',
            color: '#3B82F6',
            iconBg: 'rgba(59, 130, 246, 0.12)',
            shadow: 'rgba(59, 130, 246, 0.24)',
            Icon: UserCheck,
        },
    ];

    const allowancePct = exactEmployee
        ? Math.min(
            100,
            Math.round(
                ((Number(exactEmployee.totalPermissionMinutes) || 0) /
                    (Number(exactEmployee.monthlyAllowanceMinutes) || 120)) *
                100
            )
        )
        : 0;

    return (
        <div className="fade-in">
            {/* Header Card */}
            <div className="profile-header-card bio-header-card">
                <div className="bio-header-info">
                    <div className="profile-header-badge" aria-hidden="true">
                        <Fingerprint size={21} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Biometric & Employee ID Lookup
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Search by Employee ID to inspect ESSL biometric attendance, 120-min permission allowance, and indicative salary
                        </p>
                        <div className="bio-file-status-group" style={{ marginTop: 8 }} aria-live="polite">
                            {/\.txt\b/i.test(activeBatchMeta?.fileName || '') ? (
                                <span className="bio-file-status-pill is-uploaded" title={activeBatchMeta.fileName}>
                                    <CheckCircle2 size={13} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        TXT Uploaded: {activeBatchMeta.fileName}
                                    </span>
                                </span>
                            ) : (
                                <>
                                    {activeBatchMeta?.fileName && (
                                        <span className="bio-file-status-pill is-excel" title={activeBatchMeta.fileName}>
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                Excel: {activeBatchMeta.fileName}
                                            </span>
                                        </span>
                                    )}
                                    <span className="bio-file-status-pill is-pending">
                                        TXT: Not uploaded
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="bio-header-actions">
                    {monthBatchOptions.length > 0 && (
                        <select
                            className="form-control bio-batch-select"
                            value={currentSelectValue}
                            onChange={(e) => handleMonthOrBatchChange(e.target.value)}
                            aria-label="Select Uploaded Biometric Month"
                        >
                            {monthBatchOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    )}

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            e.target.value = '';
                            importSelectedFiles(files, 'excel');
                        }}
                        style={{ display: 'none' }}
                    />
                    <input
                        ref={attendanceFileInputRef}
                        type="file"
                        accept=".txt"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) attachCompanionTextFile(f, 'attendance');
                        }}
                        style={{ display: 'none' }}
                    />
                    <input
                        ref={mappingFileInputRef}
                        type="file"
                        accept=".txt"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) attachCompanionTextFile(f, 'mapping');
                        }}
                        style={{ display: 'none' }}
                    />
                    <button
                        type="button"
                        className="btn btn-secondary bio-upload-btn"
                        disabled={uploading}
                        onClick={() => openUploadModal('txt')}
                    >
                        <FileText size={15} />
                        Upload TXT
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary bio-upload-btn"
                        disabled={uploading}
                        onClick={() => openUploadModal('excel')}
                    >
                        <Upload size={15} />
                        {uploading ? 'Importing...' : 'Upload Excel'}
                    </button>
                </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="emp-stat-cards-row" style={{ marginBottom: 24 }}>
                {kpiCards.map(({ key, title, value, subtitle, subtitleColor, color, iconBg, shadow, Icon }) => {
                    const active = statusFilter === key;
                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => handleKpiCardClick(key)}
                            className={`emp-stat-card bio-kpi-card ${active ? 'is-selected' : ''}`}
                            aria-pressed={active}
                            style={{
                                border: active ? `2.5px solid ${color}` : `2px solid ${color}`,
                                boxShadow: active ? `0 8px 22px ${shadow}` : 'var(--shadow-sm)',
                            }}
                        >
                            <div className="emp-stat-icon-wrapper" style={{ background: iconBg, color }}>
                                <Icon size={22} />
                            </div>
                            <div className="emp-stat-content">
                                <div className="emp-stat-title">{title}</div>
                                <div className="emp-stat-value">{value}</div>
                                <div className="emp-stat-subtitle" style={{ color: subtitleColor }}>
                                    {subtitle}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Unified Single Card: Search, Employee Details & Consolidated Salary Summary */}
            <div className="emp-content-card bio-unified-card">
                <div
                    className="bio-unified-search"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDropWorkbook}
                >
                    <form onSubmit={handleLookupSubmit} className="bio-search-form">
                        <div className="bio-search-input-wrap">
                            <Search size={18} className="bio-search-icon" />
                            <input
                                type="text"
                                className="form-control bio-search-input"
                                placeholder="Search by Employee ID or Name..."
                                value={empIdQuery}
                                onChange={(e) => {
                                    setEmpIdQuery(e.target.value);
                                    setSelectedEmpId('');
                                }}
                            />
                            {empIdQuery && (
                                <button
                                    type="button"
                                    className="bio-clear-btn"
                                    onClick={() => {
                                        setEmpIdQuery('');
                                        setSelectedEmpId('');
                                    }}
                                    title="Clear search"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>
                        <button type="submit" className="btn btn-primary bio-lookup-btn">
                            <Search size={15} /> Show Details
                        </button>
                    </form>

                    {empIdQuery && !exactEmployee && matchingSuggestions.length > 1 && (
                        <div className="bio-suggestions-row">
                            <span className="bio-suggestions-label">Matches:</span>
                            {matchingSuggestions.slice(0, 8).map((emp) => (
                                <button
                                    key={emp.employeeId}
                                    type="button"
                                    className="bio-suggestion-chip"
                                    onClick={() => handleSelectEmployee(emp)}
                                >
                                    <strong>{emp.employeeId}</strong> — {emp.employeeName}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Selected / Matched Employee Detailed Breakdown */}
                {exactEmployee && (
                    <div className="bio-detail-embedded fade-in">
                        {/* Detail Top Banner */}
                        <div className="bio-detail-banner">
                            <div className="bio-detail-identity">
                                <div className="bio-avatar">
                                    {(matchedAmsUser?.name || exactEmployee.employeeName || '?').slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <div className="bio-detail-title-row">
                                        <h2>{matchedAmsUser?.name || exactEmployee.employeeName}</h2>
                                        <span className="bio-id-pill">ID: {exactEmployee.employeeId}</span>
                                        {matchedAmsUser?.employeeId && !isSameEmpId(matchedAmsUser.employeeId, exactEmployee.employeeId) && (
                                            <span className="bio-id-pill bio-id-pill-ams">AMS: {matchedAmsUser.employeeId}</span>
                                        )}
                                        <span className={`bio-status-pill ${isExceeded(exactEmployee) ? 'is-exceeded' : 'is-within'}`}>
                                            {isExceeded(exactEmployee) ? (
                                                <><ShieldAlert size={13} /> EXCEEDED (&gt; 120m)</>
                                            ) : (
                                                <><CheckCircle2 size={13} /> Within Allowance</>
                                            )}
                                        </span>
                                    </div>
                                    <div className="bio-detail-subrow">
                                        {matchedAmsUser ? (
                                            <>
                                                <span>{matchedAmsUser.department || 'General'}</span>
                                                {matchedAmsUser.position && <><span>·</span><span>{matchedAmsUser.position}</span></>}
                                                {matchedAmsUser.email && <><span>·</span><span>{matchedAmsUser.email}</span></>}
                                            </>
                                        ) : (
                                            <span style={{ color: 'var(--text-muted)' }}>
                                                Biometric Record ({exactEmployee.employeeName} · {exactEmployee.employeeId})
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {matchedAmsUser && (
                                <div className="bio-detail-actions">
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={() => navigate(`${rolePrefix}/employees/${matchedAmsUser.id}`)}
                                    >
                                        <ExternalLink size={14} /> Open AMS Profile
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Policy Rule & Allowance Progress */}
                        <div className="bio-allowance-bar-wrap">
                            <div className="bio-allowance-bar-top">
                                <div>
                                    <div className="bio-allowance-title">
                                        Monthly Permission Allowance
                                        <span className="bio-allowance-limit-tag">120 mins / 2h 00m</span>
                                    </div>
                                    <span className="bio-policy-note">
                                        Shift window: 09:30–09:45 AM check-in · 05:30 PM checkout
                                    </span>
                                </div>
                                <div className="bio-allowance-numbers">
                                    <span className="bio-allowance-stat">
                                        Used: <strong>{formatMinutesDuration(exactEmployee.totalPermissionMinutes)}</strong> ({Math.round(exactEmployee.totalPermissionMinutes || 0)}m)
                                    </span>
                                    {isExceeded(exactEmployee) ? (
                                        <span className="bio-allowance-stat is-exceeded">
                                            Excess: <strong>+{formatMinutesDuration(exactEmployee.excessPermissionMinutes)}</strong>
                                        </span>
                                    ) : (
                                        <span className="bio-allowance-stat is-within">
                                            Remaining: <strong>{formatMinutesDuration(exactEmployee.remainingAllowanceMinutes)}</strong>
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="bio-progress-track">
                                {(() => {
                                    const exceeded = isExceeded(exactEmployee);
                                    const usedMins = Number(exactEmployee.totalPermissionMinutes) || 0;
                                    const allowMins = Number(exactEmployee.monthlyAllowanceMinutes) || 120;
                                    const greenStop = exceeded && usedMins > 0
                                        ? Math.max(10, Math.min(72, Math.round((allowMins / usedMins) * 100)))
                                        : 100;
                                    const amberStop = Math.min(94, greenStop + 12);
                                    const fillBg = exceeded
                                        ? `linear-gradient(90deg, #10B981 0%, #10B981 ${greenStop}%, #F59E0B ${amberStop}%, #EF4444 100%)`
                                        : allowancePct >= 80
                                            ? 'linear-gradient(90deg, #10B981 0%, #34D399 65%, #F59E0B 100%)'
                                            : 'linear-gradient(90deg, #10B981 0%, #34D399 100%)';
                                    return (
                                        <div
                                            className={`bio-progress-fill ${exceeded ? 'is-exceeded' : 'is-within'}`}
                                            style={{
                                                width: `${exceeded ? 100 : Math.max(3, allowancePct)}%`,
                                                background: fillBg,
                                            }}
                                        />
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Core Metrics Grid */}
                        <div className="bio-metrics-grid">
                            <div className="bio-metric-box is-blue">
                                <div className="bio-metric-head">
                                    <span className="bio-metric-label">Days Checked In</span>
                                    <span className="bio-metric-icon is-blue"><UserCheck size={14} /></span>
                                </div>
                                <span className="bio-metric-value bio-text-blue">{exactEmployee.daysCheckedIn}</span>
                                <span className="bio-metric-sub">Biometric punch days</span>
                            </div>
                            <div className="bio-metric-box is-amber">
                                <div className="bio-metric-head">
                                    <span className="bio-metric-label">Late Arrivals (&gt; 09:45)</span>
                                    <span className="bio-metric-icon is-amber"><Clock size={14} /></span>
                                </div>
                                <span className={`bio-metric-value ${exactEmployee.lateDays > 0 ? 'bio-text-amber' : ''}`}>
                                    {exactEmployee.lateDays} {exactEmployee.lateDays === 1 ? 'day' : 'days'}
                                </span>
                                <span className="bio-metric-sub">Total: {formatMinutesDuration(exactEmployee.totalLateMinutes)}</span>
                            </div>
                            <div className="bio-metric-box is-purple">
                                <div className="bio-metric-head">
                                    <span className="bio-metric-label">Early Leaves (&lt; 05:30)</span>
                                    <span className="bio-metric-icon is-purple"><CalendarDays size={14} /></span>
                                </div>
                                <span className={`bio-metric-value ${exactEmployee.earlyLeaveDays > 0 ? 'bio-text-purple' : ''}`}>
                                    {exactEmployee.earlyLeaveDays} {exactEmployee.earlyLeaveDays === 1 ? 'day' : 'days'}
                                </span>
                                <span className="bio-metric-sub">Total: {formatMinutesDuration(exactEmployee.totalEarlyMinutes)}</span>
                            </div>
                            <div className={`bio-metric-box ${isExceeded(exactEmployee) ? 'is-danger' : 'is-success'}`}>
                                <div className="bio-metric-head">
                                    <span className="bio-metric-label">Permission Balance</span>
                                    <span className={`bio-metric-icon ${isExceeded(exactEmployee) ? 'is-danger' : 'is-success'}`}>
                                        {isExceeded(exactEmployee) ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                                    </span>
                                </div>
                                <span className={`bio-metric-value ${isExceeded(exactEmployee) ? 'bio-text-danger' : 'bio-text-success'}`}>
                                    {isExceeded(exactEmployee)
                                        ? `+${formatMinutesDuration(exactEmployee.excessPermissionMinutes)} Excess`
                                        : `${formatMinutesDuration(exactEmployee.remainingAllowanceMinutes)} Left`}
                                </span>
                                <span className="bio-metric-sub">Allowance: 2h 00m</span>
                            </div>
                        </div>

                        {/* Late & Early Dates Chips */}
                        {(exactEmployee.lateDates || exactEmployee.earlyLeaveDates) && (
                            <div className="bio-dates-grid">
                                <div className="bio-dates-box is-late">
                                    <div className="bio-dates-heading">
                                        <span className="bio-dates-heading-left">
                                            <Clock size={14} style={{ color: '#D97706' }} /> Late Dates (after 9:45 AM)
                                        </span>
                                        {exactEmployee.lateDays > 0 && (
                                            <span className="bio-dates-count is-late">{exactEmployee.lateDays}</span>
                                        )}
                                    </div>
                                    {exactEmployee.lateDates ? (
                                        <div className="bio-dates-chips">
                                            {exactEmployee.lateDates.split(',').map((item) => item.trim()).filter(Boolean).map((item, idx) => (
                                                <span key={idx} className="bio-date-chip is-late">{item}</span>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="bio-dates-text">No late arrivals recorded.</div>
                                    )}
                                </div>
                                <div className="bio-dates-box is-early">
                                    <div className="bio-dates-heading">
                                        <span className="bio-dates-heading-left">
                                            <CalendarDays size={14} style={{ color: 'var(--primary-dark)' }} /> Early Leave Dates (before 5:30 PM)
                                        </span>
                                        {exactEmployee.earlyLeaveDays > 0 && (
                                            <span className="bio-dates-count is-early">{exactEmployee.earlyLeaveDays}</span>
                                        )}
                                    </div>
                                    {exactEmployee.earlyLeaveDates ? (
                                        <div className="bio-dates-chips">
                                            {exactEmployee.earlyLeaveDates.split(',').map((item) => item.trim()).filter(Boolean).map((item, idx) => (
                                                <span key={idx} className="bio-date-chip is-early">{item}</span>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="bio-dates-text">No early leaves recorded.</div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Indicative Salary Calculator */}
                        <div className="bio-salary-panel">
                            <div className="bio-salary-header">
                                <h3>
                                    <IndianRupee size={16} /> Indicative Salary Processing
                                </h3>
                            </div>

                            <div className="bio-salary-inputs-grid">
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label">Scheduled Working Days</label>
                                    <input
                                        type="number"
                                        min="1"
                                        step="0.5"
                                        className="form-control"
                                        placeholder="e.g. 25"
                                        value={salaryDraft.scheduledWorkingDays}
                                        onChange={(e) => setSalaryDraft((d) => ({ ...d, scheduledWorkingDays: e.target.value }))}
                                    />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label">Approved Paid Leave / Holidays</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        className="form-control"
                                        placeholder="e.g. 2"
                                        value={salaryDraft.approvedPaidLeave}
                                        onChange={(e) => setSalaryDraft((d) => ({ ...d, approvedPaidLeave: e.target.value }))}
                                    />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label">Monthly Gross Salary (₹)</label>
                                    <input
                                        ref={grossSalaryInputRef}
                                        type="number"
                                        min="0"
                                        step="100"
                                        className="form-control"
                                        placeholder="e.g. 25000"
                                        value={salaryDraft.monthlyGrossSalary}
                                        onChange={(e) => setSalaryDraft((d) => ({ ...d, monthlyGrossSalary: e.target.value }))}
                                    />
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label">Salary / HR Notes</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Add HR remarks..."
                                        value={salaryDraft.salaryNotes}
                                        onChange={(e) => setSalaryDraft((d) => ({ ...d, salaryNotes: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <div className="bio-salary-results-row">
                                <div className="bio-salary-result-item">
                                    <span>Payable Days (Indicative)</span>
                                    <strong>{liveCalc.payableDays !== null ? liveCalc.payableDays : '—'}</strong>
                                </div>
                                <div className="bio-salary-result-item">
                                    <span>Per Day Salary (Calculated)</span>
                                    {liveCalc.perDaySalary !== null ? (
                                        <strong>{formatCurrency(liveCalc.perDaySalary)}</strong>
                                    ) : (
                                        <button
                                            type="button"
                                            className="bio-set-salary-link"
                                            onClick={() => grossSalaryInputRef.current?.focus()}
                                        >
                                            Set Monthly Gross Salary
                                        </button>
                                    )}
                                </div>
                                <div className="bio-salary-result-item is-highlight">
                                    <span>Indicative Salary Payable</span>
                                    {liveCalc.indicativeSalary !== null ? (
                                        <strong>{formatCurrency(liveCalc.indicativeSalary)}</strong>
                                    ) : (
                                        <button
                                            type="button"
                                            className="bio-set-salary-link"
                                            onClick={() => grossSalaryInputRef.current?.focus()}
                                        >
                                            Set Monthly Gross Salary
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Daily Punch Logs from Employee's Sheet */}
                        <div className="bio-daily-section">
                            <button
                                type="button"
                                className="bio-daily-toggle"
                                onClick={() => setShowDailyLogs((v) => !v)}
                            >
                                <span>
                                    Daily Biometric Punch Logs ({exactEmployee.dailyLogs?.length || 0} days recorded)
                                </span>
                                {showDailyLogs ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </button>

                            {showDailyLogs && (
                                <div className="table-container" style={{ marginTop: 12 }}>
                                    {exactEmployee.dailyLogs?.length > 0 ? (
                                        <table>
                                            <thead>
                                                <tr>
                                                    <th>DATE</th>
                                                    <th>DAY</th>
                                                    <th>FIRST IN</th>
                                                    <th>FINAL OUT</th>
                                                    <th>PRESENCE</th>
                                                    <th>LATE</th>
                                                    <th>EARLY LEAVE</th>
                                                    <th>PERMISSION</th>
                                                    <th>PUNCH SEQUENCE &amp; REMARKS</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {exactEmployee.dailyLogs.map((log, idx) => (
                                                    <tr key={`${log.date}-${idx}`}>
                                                        <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{log.date}</td>
                                                        <td>{log.day}</td>
                                                        <td>{formatClock12h(log.firstIn)}</td>
                                                        <td>{formatClock12h(log.finalOut)}</td>
                                                        <td>{formatMinutesDuration(log.presenceMinutes)}</td>
                                                        <td style={{ color: log.lateMinutes > 0 ? '#D97706' : 'var(--text-muted)', fontWeight: log.lateMinutes > 0 ? 700 : 500 }}>
                                                            {log.lateMinutes > 0 ? formatMinutesDuration(log.lateMinutes) : '—'}
                                                        </td>
                                                        <td style={{ color: log.earlyLeaveMinutes > 0 ? '#EA580C' : 'var(--text-muted)', fontWeight: log.earlyLeaveMinutes > 0 ? 700 : 500 }}>
                                                            {log.earlyLeaveMinutes > 0 ? formatMinutesDuration(log.earlyLeaveMinutes) : '—'}
                                                        </td>
                                                        <td style={{ fontWeight: 700 }}>
                                                            {log.permissionMinutes > 0 ? formatMinutesDuration(log.permissionMinutes) : '0h 00m'}
                                                        </td>
                                                        <td style={{ maxWidth: 340 }}>
                                                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                                                                {log.punchSequence || '—'}
                                                            </div>
                                                            {log.reviewRemarks && (
                                                                <div className="bio-remark-tag">
                                                                    <AlertTriangle size={12} /> {log.reviewRemarks}
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    ) : (
                                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
                                            No biometric punch logs recorded for {exactEmployee.employeeName} in this batch.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {statusFilter !== 'all' && (
                    <div style={{ padding: '12px 22px 10px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStatusFilter('all')}>
                            Show All ({employees.length})
                        </button>
                    </div>
                )}

                <div ref={summaryTableRef} className="table-container bio-summary-table-wrap">
                    <table className="bio-summary-table">
                        <thead>
                            <tr>
                                {[
                                    { key: 'employeeId', label: 'EMPLOYEE ID' },
                                    { key: 'employeeName', label: 'EMPLOYEE NAME' },
                                    { key: 'daysCheckedIn', label: 'DAYS IN' },
                                    { key: 'late', label: 'LATE' },
                                    { key: 'earlyLeave', label: 'EARLY LEAVE' },
                                    { key: 'permission', label: 'PERMISSION' },
                                    { key: 'excessLeft', label: 'EXCESS / LEFT' },
                                    { key: 'status', label: 'STATUS' },
                                ].map((col) => {
                                    const isActive = sortConfig.key === col.key;
                                    return (
                                        <th key={col.key}>
                                            <button
                                                type="button"
                                                className={`bio-sort-th ${isActive ? 'is-active' : ''}`}
                                                onClick={() => handleSortColumn(col.key)}
                                            >
                                                <span>{col.label}</span>
                                            </button>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                Array(6).fill(0).map((_, i) => (
                                    <tr key={i}>
                                        {Array(8).fill(0).map((__, j) => (
                                            <td key={j}><div className="skeleton skeleton-text" style={{ width: j === 1 ? '120px' : '70px' }} /></td>
                                        ))}
                                    </tr>
                                ))
                            ) : filteredTableRows.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                                        {employees.length === 0 ? (
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                                                <span>No biometric Excel uploaded for <strong>{selectedMonthLabel}</strong> yet.</span>
                                                <button
                                                    type="button"
                                                    className="btn btn-primary btn-sm"
                                                    disabled={uploading}
                                                    onClick={() => openUploadModal('excel')}
                                                >
                                                    <Upload size={14} /> Upload {selectedMonthLabel} Excel
                                                </button>
                                            </div>
                                        ) : (
                                            'No employees match your filter.'
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                filteredTableRows.map((emp) => {
                                    const exceeded = isExceeded(emp);
                                    const isSelected = exactEmployee?.employeeId === emp.employeeId;
                                    return (
                                        <tr
                                            key={emp.employeeId}
                                            onClick={() => handleSelectEmployee(emp)}
                                            className={`bio-summary-row ${isSelected ? 'is-active' : ''}`}
                                        >
                                            <td>
                                                <span className="bio-id-pill">{emp.employeeId}</span>
                                            </td>
                                            <td style={{ fontWeight: 700 }}>{emp.employeeName}</td>
                                            <td>{emp.daysCheckedIn}</td>
                                            <td>
                                                <span>{emp.lateDays}d</span>
                                                <span style={{ color: 'var(--text-muted)', fontSize: 12 }}> · {formatMinutesDuration(emp.totalLateMinutes)}</span>
                                            </td>
                                            <td>
                                                <span>{emp.earlyLeaveDays}d</span>
                                                <span style={{ color: 'var(--text-muted)', fontSize: 12 }}> · {formatMinutesDuration(emp.totalEarlyMinutes)}</span>
                                            </td>
                                            <td style={{ fontWeight: 700 }}>{formatMinutesDuration(emp.totalPermissionMinutes)}</td>
                                            <td className={exceeded ? 'bio-text-danger' : 'bio-text-success'} style={{ fontWeight: 700 }}>
                                                {exceeded
                                                    ? `+${formatMinutesDuration(emp.excessPermissionMinutes)}`
                                                    : `${formatMinutesDuration(emp.remainingAllowanceMinutes)} left`}
                                            </td>
                                            <td>
                                                <span className={`bio-status-pill ${exceeded ? 'is-exceeded' : 'is-within'}`}>
                                                    {exceeded ? 'EXCEEDED' : 'Within allowance'}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Upload Excel / TXT Modal (matches Add Leave Type modal style) */}
            <Modal
                isOpen={Boolean(uploadDialog)}
                onClose={() => {
                    if (!uploading) setUploadDialog(null);
                }}
                title={uploadDialog?.mode === 'txt' ? 'Upload Biometric TXT' : 'Upload Biometric Excel'}
                size="md"
            >
                {uploadDialog && (
                    <form onSubmit={confirmImportWorkbook}>
                        {uploadDialog.mode === 'excel' ? (
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label required">Excel File</label>
                                    <button
                                        type="button"
                                        className={`bio-modal-file-picker ${uploadDialog.fileName ? 'has-file' : ''}`}
                                        disabled={uploading}
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            const dropped = e.dataTransfer?.files;
                                            if (dropped?.length) importSelectedFiles(dropped, 'excel');
                                        }}
                                    >
                                        <Upload size={16} style={{ flexShrink: 0 }} />
                                        <span className="bio-modal-file-name">
                                            {uploadDialog.fileName || 'Choose .xlsx / .xls / .csv file...'}
                                        </span>
                                    </button>
                                </div>
                                <div className="form-group">
                                    <label className="form-label required" htmlFor="bio-upload-month-select">Month</label>
                                    <select
                                        id="bio-upload-month-select"
                                        className="form-control"
                                        value={uploadDialog.monthLabel}
                                        disabled={uploading}
                                        onChange={(e) =>
                                            setUploadDialog((prev) => (prev ? { ...prev, monthLabel: e.target.value } : prev))
                                        }
                                    >
                                        {!MONTH_NAMES.some(
                                            (m) => `${m} ${(uploadDialog.monthLabel.match(/\b20\d{2}\b/)?.[0] || '2026')}` === uploadDialog.monthLabel
                                        ) && (
                                            <option value={uploadDialog.monthLabel}>{uploadDialog.monthLabel}</option>
                                        )}
                                        {MONTH_NAMES.map((m) => {
                                            const yr = uploadDialog.monthLabel.match(/\b(20\d{2})\b/)?.[1] || '2026';
                                            const label = `${m} ${yr}`;
                                            return (
                                                <option key={label} value={label}>
                                                    {label}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label required">Attendance Log (.txt)</label>
                                        <button
                                            type="button"
                                            className={`bio-modal-file-picker ${uploadDialog.attendanceFile ? 'has-file' : ''}`}
                                            disabled={uploading}
                                            onClick={() => attendanceFileInputRef.current?.click()}
                                        >
                                            <FileText size={16} style={{ flexShrink: 0 }} />
                                            <span className="bio-modal-file-name">
                                                {uploadDialog.attendanceFile?.name || 'Select Nov-2026-Attendance.txt'}
                                            </span>
                                        </button>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Employee ID &amp; Name (.txt)</label>
                                        <button
                                            type="button"
                                            className={`bio-modal-file-picker ${uploadDialog.mappingFile ? 'has-file' : ''}`}
                                            disabled={uploading}
                                            onClick={() => mappingFileInputRef.current?.click()}
                                        >
                                            <FileText size={16} style={{ flexShrink: 0 }} />
                                            <span className="bio-modal-file-name">
                                                {uploadDialog.mappingFile?.name || 'Optional: Username_with-id.txt'}
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label required" htmlFor="bio-upload-month-select">Month</label>
                                    <select
                                        id="bio-upload-month-select"
                                        className="form-control"
                                        value={uploadDialog.monthLabel}
                                        disabled={uploading}
                                        onChange={(e) =>
                                            setUploadDialog((prev) => (prev ? { ...prev, monthLabel: e.target.value } : prev))
                                        }
                                    >
                                        {!MONTH_NAMES.some(
                                            (m) => `${m} ${(uploadDialog.monthLabel.match(/\b20\d{2}\b/)?.[0] || '2026')}` === uploadDialog.monthLabel
                                        ) && (
                                            <option value={uploadDialog.monthLabel}>{uploadDialog.monthLabel}</option>
                                        )}
                                        {MONTH_NAMES.map((m) => {
                                            const yr = uploadDialog.monthLabel.match(/\b(20\d{2})\b/)?.[1] || '2026';
                                            const label = `${m} ${yr}`;
                                            return (
                                                <option key={label} value={label}>
                                                    {label}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                            </>
                        )}

                        {(uploadDialog.error || uploadDialog.parsed) && (
                            <div
                                className={`bio-modal-verify-box ${uploadDialog.error ? 'is-error' : 'is-valid'}`}
                            >
                                {uploadDialog.error ? (
                                    <>
                                        <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                                        <span>Cannot upload this file: {uploadDialog.error}</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                                        <span>
                                            Can upload this file — <strong>{uploadDialog.employeeCount} employees</strong> ready for <strong>{uploadDialog.monthLabel}</strong>.
                                        </span>
                                    </>
                                )}
                            </div>
                        )}

                        <div className="form-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={uploading}
                                onClick={() => setUploadDialog(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={!uploadDialog.parsed || uploading}
                                style={
                                    !uploadDialog.parsed || uploading
                                        ? { opacity: 0.5, cursor: 'not-allowed' }
                                        : undefined
                                }
                            >
                                {uploading
                                    ? 'Uploading...'
                                    : uploadDialog.mode === 'txt'
                                        ? 'Upload TXT'
                                        : 'Upload Excel'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            <Modal
                isOpen={Boolean(centerToast)}
                onClose={() => setCenterToast(null)}
                title={centerToast?.title || 'Notification'}
                size="sm"
            >
                {centerToast && (
                    <div className="confirm-modal-body">
                        <div
                            className={`confirm-modal-icon ${centerToast.type === 'error' ? '' : 'primary'}`}
                            aria-hidden="true"
                        >
                            {centerToast.type === 'error' ? (
                                <AlertTriangle size={24} strokeWidth={2.2} />
                            ) : (
                                <CheckCircle2 size={24} strokeWidth={2.2} />
                            )}
                        </div>

                        {centerToast.subjectName && (
                            <div className="confirm-modal-target">
                                <div className="confirm-modal-name">{centerToast.subjectName}</div>
                                {centerToast.subjectDetail && (
                                    <div className="confirm-modal-detail">{centerToast.subjectDetail}</div>
                                )}
                            </div>
                        )}

                        <div className={`confirm-modal-warning ${centerToast.type === 'error' ? '' : 'primary'}`}>
                            {centerToast.type === 'error' ? (
                                <AlertTriangle size={15} className="confirm-modal-warn-icon" />
                            ) : (
                                <CheckCircle2 size={15} className="confirm-modal-warn-icon" />
                            )}
                            <span>{centerToast.message}</span>
                        </div>

                        <div className="confirm-modal-actions" style={{ justifyContent: 'center' }}>
                            <button
                                type="button"
                                className={`btn ${centerToast.type === 'error' ? 'btn-danger' : 'btn-primary'}`}
                                onClick={() => setCenterToast(null)}
                                style={{ minWidth: 140, justifyContent: 'center' }}
                            >
                                <CheckCircle2 size={15} />
                                OK
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default BiometricLookup;
