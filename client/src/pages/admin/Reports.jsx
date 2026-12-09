import React, { useState } from 'react';
import { FileSpreadsheet, BarChart3, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';


const Reports = () => {
    const today = new Date().toISOString().split('T')[0];
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    const [attFilter, setAttFilter] = useState({ startDate: monthStart, endDate: today, status: '' });
    const [leaveFilter, setLeaveFilter] = useState({ startDate: monthStart, endDate: today, status: '' });
    const [exporting, setExporting] = useState('');
    const [formatModalOpen, setFormatModalOpen] = useState(false);

    const exportReport = async (type) => {
        setExporting(type);
        try {
            const params = type === 'attendance'
                ? { ...attFilter, format: 'json' }
                : { ...leaveFilter, format: 'json' };
            const res = await api.get(`/reports/${type}`, { params });
            const data = res.data?.data || res.data;
            
            if (!data || data.length === 0) {
                toast.error('No data found for the selected period.');
                return;
            }

            const worksheet = XLSX.utils.json_to_sheet(data);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
            XLSX.writeFile(workbook, `${type}_report_${Date.now()}.xlsx`);
            

            toast.success(`${type} report exported!`);
        } catch { toast.error('Export failed. Please try again.'); }
        finally { setExporting(''); }
    };

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <BarChart3 size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Reports & Analytics
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Export attendance and leave reports as Excel-compatible CSV files
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid-2" style={{ gap: 20, alignItems: 'stretch' }}>
                {/* Attendance Report */}
                <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                    <div className="card-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <BarChart3 size={20} color="var(--primary)" />
                            </div>
                            <div><div className="card-title">Attendance Report</div><p style={{ fontSize: 12, margin: 0 }}>Check-in/check-out with location</p></div>
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">From Date</label>
                            <input type="date" className="form-control" value={attFilter.startDate} onChange={e => setAttFilter(f => ({ ...f, startDate: e.target.value }))} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">To Date</label>
                            <input type="date" className="form-control" value={attFilter.endDate} onChange={e => setAttFilter(f => ({ ...f, endDate: e.target.value }))} />
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Status Filter</label>
                        <select className="form-control" value={attFilter.status} onChange={e => setAttFilter(f => ({ ...f, status: e.target.value }))}>
                            <option value="">All Status</option>
                            <option value="present">Present</option>
                            <option value="late">Late</option>
                            <option value="half-day">Half Day</option>
                            <option value="absent">Absent</option>
                        </select>
                    </div>
                    <button className="btn btn-primary w-full" onClick={() => exportReport('attendance')} disabled={exporting === 'attendance'} style={{ width: '100%', marginTop: 'auto' }}>
                        {exporting === 'attendance' ? 'Exporting...' : <><FileSpreadsheet size={16} /> Export Attendance (.xlsx)</>}
                    </button>
                </div>

                {/* Leave Report */}
                <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                    <div className="card-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--secondary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <FileSpreadsheet size={20} color="var(--secondary)" />
                            </div>
                            <div><div className="card-title">Leave Report</div><p style={{ fontSize: 12, margin: 0 }}>Leave applications with status</p></div>
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">From Date</label>
                            <input type="date" className="form-control" value={leaveFilter.startDate} onChange={e => setLeaveFilter(f => ({ ...f, startDate: e.target.value }))} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">To Date</label>
                            <input type="date" className="form-control" value={leaveFilter.endDate} onChange={e => setLeaveFilter(f => ({ ...f, endDate: e.target.value }))} />
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Status Filter</label>
                        <select className="form-control" value={leaveFilter.status} onChange={e => setLeaveFilter(f => ({ ...f, status: e.target.value }))}>
                            <option value="">All Status</option>
                            <option value="pending">Pending</option><option value="approved">Approved</option>
                            <option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
                        </select>
                    </div>
                    <button className="btn btn-success w-full" onClick={() => exportReport('leaves')} disabled={exporting === 'leaves'} style={{ width: '100%', marginTop: 'auto' }}>
                        {exporting === 'leaves' ? 'Exporting...' : <><FileSpreadsheet size={16} /> Export Leaves (.xlsx)</>}
                    </button>
                </div>
            </div>

            <div className="card" style={{ marginTop: 20 }}>
                <div className="card-title" style={{ marginBottom: 16 }}>Export Tips</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                    {[
                        {
                            key: 'attendance',
                            icon: '📊',
                            title: 'Attendance Report',
                            desc: 'Includes check-in/out times, locations, hours worked, and status for each day',
                            actionLabel: exporting === 'attendance' ? 'Exporting...' : 'Export .xlsx',
                            accent: '#7C5CFC',
                            onClick: () => exportReport('attendance'),
                        },
                        {
                            key: 'leaves',
                            icon: '📋',
                            title: 'Leave Report',
                            desc: 'Includes employee details, leave type, dates, duration, reason, status, and admin remarks',
                            actionLabel: exporting === 'leaves' ? 'Exporting...' : 'Export .xlsx',
                            accent: '#10B981',
                            onClick: () => exportReport('leaves'),
                        },
                        {
                            key: 'format',
                            icon: '📁',
                            title: 'Excel Format',
                            desc: 'Reports are exported as Excel-compatible (.xlsx) files, fully readable in Microsoft Excel and Google Sheets',
                            actionLabel: 'Format Info',
                            accent: '#F59E0B',
                            onClick: () => setFormatModalOpen(true),
                        },
                    ].map(tip => (
                        <button
                            key={tip.key}
                            type="button"
                            className="report-tip-card"
                            onClick={tip.onClick}
                            disabled={tip.key !== 'format' && exporting === tip.key}
                            style={{ '--tip-accent': tip.accent }}
                        >
                            <div className="report-tip-top">
                                <span className="report-tip-icon" aria-hidden="true">{tip.icon}</span>
                                <span className="report-tip-action">
                                    {tip.actionLabel} <ArrowUpRight size={13} />
                                </span>
                            </div>
                            <div className="report-tip-title">{tip.title}</div>
                            <p className="report-tip-desc">{tip.desc}</p>
                        </button>
                    ))}
                </div>
            </div>

            <Modal
                isOpen={formatModalOpen}
                onClose={() => setFormatModalOpen(false)}
                title="Excel Export Format (.xlsx)"
                size="sm"
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                        All reports are generated as standard <strong>.xlsx</strong> spreadsheets ready to open in Microsoft Excel, Google Sheets, or LibreOffice Calc.
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {[
                            'Preserves date formatting, durations, and employee codes',
                            'Includes active date-range and status filters applied above',
                            'Instant client-side workbook generation with zero extra setup',
                        ].map((point) => (
                            <div key={point} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                                <CheckCircle2 size={15} color="#10B981" style={{ flexShrink: 0 }} />
                                <span>{point}</span>
                            </div>
                        ))}
                    </div>
                    <div className="form-actions" style={{ marginTop: 6 }}>
                        <button type="button" className="btn btn-secondary" onClick={() => setFormatModalOpen(false)}>Close</button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                                setFormatModalOpen(false);
                                exportReport('attendance');
                            }}
                        >
                            <FileSpreadsheet size={15} /> Export Attendance
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default Reports;
