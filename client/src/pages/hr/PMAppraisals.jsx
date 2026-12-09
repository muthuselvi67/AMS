import React, { useEffect, useState } from 'react';
import { ClipboardList, CheckCircle, XCircle, Search, Clock, Award, TrendingUp } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';

const LEVEL_MAP = {
    1: { label: 'Outstanding', color: '#10B981', bg: '#ECFDF5' },
    2: { label: 'Exceeds Expectations', color: '#4F9CF9', bg: '#EFF6FF' },
    3: { label: 'Meets Expectations', color: '#F59E0B', bg: '#FFFBEB' },
    4: { label: 'Needs Improvement', color: '#EF4444', bg: '#FEF2F2' }
};
const STATUS_META = { draft: { label: 'Draft', color: '#94A3B8' }, submitted: { label: 'Submitted', color: '#F59E0B' }, 'under-review': { label: 'Under Review', color: '#4F9CF9' }, 'hr-review': { label: 'HR Review', color: '#8B5CF6' }, approved: { label: 'Approved', color: '#10B981' }, rejected: { label: 'Rejected', color: '#EF4444' } };

const HRPMAppraisals = () => {
    const [appraisals, setAppraisals] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [filterStatus, setFilterStatus] = useState('');
    const [search, setSearch] = useState('');
    const [hrForm, setHrForm] = useState({ finalCategoryLevel: null, hrRemarks: '' });
    const [processing, setProcessing] = useState(false);

    const fetchData = async () => {
        setLoading(true);
        try {
            const params = {};
            if (filterStatus) params.status = filterStatus;
            const [aRes, sRes] = await Promise.all([api.get('/pmappraisals', { params }), api.get('/pmappraisals/stats').catch(() => ({ data: { stats: {} } }))]);
            setAppraisals(aRes.data.appraisals || []);
            setStats(sRes.data.data);
        } catch { toast.error('Failed to load'); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchData(); }, [filterStatus]);

    const openModal = (a) => {
        setSelected(a);
        setHrForm({ finalCategoryLevel: a.hrReview?.finalCategoryLevel || a.managerReview?.categoryLevel || null, hrRemarks: a.hrReview?.hrRemarks || '' });
    };

    const handleApprove = async () => {
        if (!hrForm.finalCategoryLevel) { toast.error('Select final category level'); return; }
        setProcessing(true);
        try {
            await api.post(`/pmappraisals/${selected.id}/approve`, hrForm);
            toast.success('Appraisal approved!');
            setSelected(null);
            fetchData();
        } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
        finally { setProcessing(false); }
    };

    const handleReject = async () => {
        if (!confirm('Reject this appraisal?')) return;
        setProcessing(true);
        try {
            await api.post(`/pmappraisals/${selected.id}/reject`, { reason: hrForm.hrRemarks || 'Rejected by HR' });
            toast.success('Appraisal rejected');
            setSelected(null);
            fetchData();
        } catch { toast.error('Failed'); }
        finally { setProcessing(false); }
    };

    const levelCounts = [1, 2, 3, 4].map(l => appraisals.filter(a => (a.hrReview?.finalCategoryLevel || a.managerReview?.categoryLevel) === l).length);

    const filteredAppraisals = appraisals.filter(a => {
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        return (
            a.appraisalId?.toLowerCase().includes(q) ||
            a.employee?.name?.toLowerCase().includes(q) ||
            a.employee?.department?.toLowerCase().includes(q) ||
            a.projectName?.toLowerCase().includes(q) ||
            a.appraisalPeriod?.toLowerCase().includes(q)
        );
    });

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <ClipboardList size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            PM Appraisal Records
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Final review and approval of all performance appraisals
                        </p>
                    </div>
                </div>
            </div>

            {/* Stats */}
            <div className="stats-grid pm-stats-grid" style={{ marginBottom: 16 }}>
                {[
                    { key: '', label: 'Total', value: stats?.total ?? '', color: '#4F9CF9', icon: ClipboardList },
                    { key: 'hr-review', label: 'Pending HR Review', value: stats?.hr_review ?? '', color: '#8B5CF6', icon: Clock },
                    { key: 'approved', label: 'Approved', value: stats?.approved ?? '', color: '#10B981', icon: CheckCircle },
                    { key: 'rejected', label: 'Rejected', value: stats?.rejected ?? '', color: '#EF4444', icon: XCircle },
                ].map((s, i) => {
                    const Icon = s.icon;
                    return (
                        <div
                            key={s.label}
                            className="card pm-stat-card"
                            onClick={() => setFilterStatus(s.key === '' ? '' : (filterStatus === s.key ? '' : s.key))}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setFilterStatus(s.key === '' ? '' : (filterStatus === s.key ? '' : s.key));
                                }
                            }}
                            style={{
                                '--pm-accent': s.color,
                                border: `2px solid ${s.color}`,
                                boxShadow: `0 6px 18px ${s.color}1F`,
                                animationDelay: `${i * 0.05}s`,
                                cursor: 'pointer',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                                <div>
                                    <div className="pm-card-val" style={{ fontSize: 28, fontWeight: 900, color: s.color, lineHeight: 1.1 }}>
                                        {loading ? '...' : s.value}
                                    </div>
                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginTop: 6 }}>{s.label}</div>
                                </div>
                                <div
                                    className="pm-card-icon"
                                    style={{
                                        width: 42, height: 42, borderRadius: 12,
                                        background: `${s.color}18`, border: `1.5px solid ${s.color}40`,
                                        color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                    }}
                                >
                                    <Icon size={20} />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Category distribution */}
            <div className="pm-level-grid" style={{ marginBottom: 24 }}>
                {[1, 2, 3, 4].map((l, idx) => (
                    <div
                        key={l}
                        className="card pm-level-card"
                        style={{
                            '--pm-accent': LEVEL_MAP[l].color,
                            textAlign: 'center',
                            padding: '16px 12px',
                            border: `2px solid ${LEVEL_MAP[l].color}`,
                            boxShadow: `0 6px 18px ${LEVEL_MAP[l].color}1F`,
                            animationDelay: `${(idx + 4) * 0.05}s`,
                        }}
                    >
                        <div className="pm-card-val" style={{ fontSize: 28, fontWeight: 900, color: LEVEL_MAP[l].color, lineHeight: 1.1 }}>
                            {loading ? '...' : levelCounts[l - 1]}
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 800, color: LEVEL_MAP[l].color, marginTop: 4 }}>Level {l}</div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginTop: 2 }}>{LEVEL_MAP[l].label}</div>
                    </div>
                ))}
            </div>

            {/* Filter & Search Toolbar */}
            <div className="directory-toolbar" style={{ marginBottom: 16 }}>
                <div className="directory-search-wrap">
                    <Search size={15} className="directory-search-icon" />
                    <input
                        className="form-control directory-input"
                        placeholder="Search by employee, project, period, or ID..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
                <select className="form-control directory-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                    <option value="">All Status</option>
                    {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
            </div>

            {/* Table */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="table-container">
                    <table>
                        <thead><tr><th>ID</th><th>Employee</th><th>Period</th><th>Project</th><th>Status</th><th>Mgr Level</th><th>Final Level</th><th>Promotion</th><th>Action</th></tr></thead>
                        <tbody>
                            {loading ? Array(5).fill(0).map((_, i) => <tr key={i}>{Array(9).fill(0).map((_, j) => <td key={j}><div className="skeleton skeleton-text" /></td>)}</tr>) :
                                filteredAppraisals.length === 0 ? <tr><td colSpan={9}><div className="empty-state"><div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><ClipboardList size={48} /></div><h3>No appraisals</h3></div></td></tr> :
                                    filteredAppraisals.map(a => {
                                        const sm = STATUS_META[a.status];
                                        const mgrL = a.managerReview?.categoryLevel;
                                        const finalL = a.hrReview?.finalCategoryLevel;
                                        return (
                                            <tr key={a.id}>
                                                <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.appraisalId}</td>
                                                <td>
                                                    <div style={{ fontWeight: 600, fontSize: 13 }}>{a.employee?.name || ''}</div>
                                                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{a.employee?.department}</div>
                                                </td>
                                                <td style={{ fontSize: 12 }}>{a.appraisalPeriod || ''}</td>
                                                <td style={{ fontSize: 12 }}>{a.projectName || ''}</td>
                                                <td><span style={{ fontSize: 11, fontWeight: 700, color: sm?.color, background: `${sm?.color}18`, padding: '3px 8px', borderRadius: 6 }}>{sm?.label}</span></td>
                                                <td>{mgrL ? <span style={{ fontSize: 11, fontWeight: 700, color: LEVEL_MAP[mgrL]?.color }}>{`L${mgrL} ${LEVEL_MAP[mgrL]?.label}`}</span> : ''}</td>
                                                <td>{finalL ? <span style={{ fontSize: 11, fontWeight: 700, color: LEVEL_MAP[finalL]?.color, background: LEVEL_MAP[finalL]?.bg, padding: '2px 8px', borderRadius: 5 }}>{`L${finalL} ${LEVEL_MAP[finalL]?.label}`}</span> : ''}</td>
                                                <td style={{ fontSize: 12 }}>{a.managerReview?.promotionRecommended ? <span style={{ color: '#10B981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}><TrendingUp size={14} /> Yes</span> : <span style={{ color: '#94A3B8' }}>—</span>}</td>
                                                <td>
                                                    {a.status === 'hr-review' ? (
                                                        <button className="btn btn-primary btn-sm" onClick={() => openModal(a)}>Finalize</button>
                                                    ) : (
                                                        <button className="btn btn-secondary btn-sm" onClick={() => openModal(a)}>View</button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* HR Review modal */}
            <Modal
                isOpen={!!selected}
                onClose={() => setSelected(null)}
                title={`HR Final Review — ${selected?.employee?.name || ''}`}
                size="md"
            >
                {selected && (
                    <div>
                        {/* Manager review summary */}
                        <div style={{ background: 'var(--bg-light)', borderRadius: 12, padding: 14, marginBottom: 16, border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>Manager Review Summary</div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                                {Object.entries(selected.managerReview?.criteriaRatings || {}).filter(([, v]) => v).map(([k, v]) => (
                                    <div key={k} style={{ fontSize: 12 }}>
                                        <span style={{ color: 'var(--text-muted)' }}>{k.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}: </span>
                                        <b style={{ color: 'var(--text-primary)' }}>L{v}</b>
                                    </div>
                                ))}
                            </div>
                            {Object.entries(selected.managerReview?.criteriaRatings || {}).filter(([, v]) => v).length === 0 && !selected.managerReview?.strengths && !selected.managerReview?.areasForImprovement && (
                                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No manager evaluation recorded yet.</div>
                            )}
                            {selected.managerReview?.strengths && <div style={{ marginTop: 8, fontSize: 12.5 }}><b>Strengths:</b> {selected.managerReview.strengths}</div>}
                            {selected.managerReview?.areasForImprovement && <div style={{ marginTop: 4, fontSize: 12.5 }}><b>Improvement:</b> {selected.managerReview.areasForImprovement}</div>}
                        </div>

                        {/* HR inputs */}
                        <div className="form-group">
                            <label className="form-label">Final Category Level</label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                {[1, 2, 3, 4].map(l => {
                                    const active = hrForm.finalCategoryLevel === l;
                                    return (
                                        <button
                                            key={l}
                                            type="button"
                                            onClick={() => setHrForm(f => ({ ...f, finalCategoryLevel: l }))}
                                            style={{
                                                textAlign: 'left',
                                                border: `2px solid ${active ? LEVEL_MAP[l].color : 'var(--border)'}`,
                                                borderRadius: 10,
                                                padding: '10px 12px',
                                                cursor: 'pointer',
                                                background: active ? `${LEVEL_MAP[l].color}18` : 'var(--bg-light)',
                                                transition: 'all 0.2s ease',
                                                fontFamily: 'inherit',
                                            }}
                                        >
                                            <span style={{ fontWeight: 700, color: LEVEL_MAP[l].color, fontSize: 13 }}>
                                                L{l} • {LEVEL_MAP[l].label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">HR Remarks</label>
                            <textarea
                                className="form-control"
                                rows={3}
                                placeholder="Add final HR comments or remarks..."
                                value={hrForm.hrRemarks}
                                onChange={e => setHrForm(f => ({ ...f, hrRemarks: e.target.value }))}
                            />
                        </div>

                        {!['approved', 'rejected'].includes(selected.status) && (
                            <div className="form-actions">
                                <button type="button" className="btn btn-danger" onClick={handleReject} disabled={processing}>
                                    <XCircle size={16} /> Reject
                                </button>
                                <button type="button" className="btn btn-primary" onClick={handleApprove} disabled={processing}>
                                    <CheckCircle size={16} /> {processing ? 'Processing...' : 'Approve'}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default HRPMAppraisals;
