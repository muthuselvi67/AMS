import React, { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Star, Search, Filter, Check } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

const CRITERIA = ['performance', 'communication', 'teamwork', 'leadership', 'innovation'];
const CRITERIA_LABELS = { performance: 'Performance', communication: 'Communication', teamwork: 'Teamwork', leadership: 'Leadership', innovation: 'Innovation' };

const defaultRatings = { performance: 3, communication: 3, teamwork: 3, leadership: 3, innovation: 3 };
const defaultForm = { employee: '', period: '', ratings: defaultRatings, comments: '', status: 'draft' };

const StarInput = ({ value, onChange }) => (
    <div className="appraisal-star-group">
        {[1, 2, 3, 4, 5].map(n => (
            <button
                key={n}
                type="button"
                className={`appraisal-star-btn ${n <= value ? 'filled' : ''}`}
                onClick={() => onChange(n)}
                title={`${n} / 5`}
            >
                <Star size={21} fill={n <= value ? '#F59E0B' : 'none'} color={n <= value ? '#F59E0B' : '#CBD5E1'} />
            </button>
        ))}
        <span className="appraisal-star-score">{value} / 5</span>
    </div>
);

const statusBadge = { draft: 'badge-cancelled', submitted: 'badge-pending', acknowledged: 'badge-approved' };

const Appraisal = () => {
    const { user } = useAuth();
    const [appraisals, setAppraisals] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState({ open: false, mode: 'create', item: null });
    const [form, setForm] = useState(defaultForm);
    const [saving, setSaving] = useState(false);
    const [filterStatus, setFilterStatus] = useState('');

    const fetchAppraisals = async () => {
        setLoading(true);
        try {
            const params = {};
            if (filterStatus) params.status = filterStatus;
            const res = await api.get('/appraisals', { params });
            // API returns { status: true, message: "...", data: { appraisals: [...] } }
            setAppraisals(res.data?.data?.appraisals || []);
        } catch (err) { 
            console.error(err);
            toast.error('Failed to load appraisals'); 
        } finally { 
            setLoading(false); 
        }
    };

    const fetchEmployees = async () => {
        try {
            const res = await api.get('/users');
            if (res.data?.data) {
                setEmployees(res.data.data.filter(u => u.role === 'employee'));
            }
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => { fetchAppraisals(); fetchEmployees(); }, []);
    useEffect(() => { fetchAppraisals(); }, [filterStatus]);

    const openCreate = () => { setForm(defaultForm); setModal({ open: true, mode: 'create', item: null }); };
    const openEdit = (item) => {
        setForm({
            employee: item.employee?.id || '',
            period: item.period || '',
            ratings: { ...defaultRatings, ...item.ratings },
            comments: item.comments || '',
            status: item.status || 'draft'
        });
        setModal({ open: true, mode: 'edit', item });
    };
    const closeModal = () => setModal({ open: false, mode: 'create', item: null });

    const handleRating = (criterion, val) => {
        setForm(f => ({ ...f, ratings: { ...f.ratings, [criterion]: val } }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.employee || !form.period) { toast.error('Employee and period are required'); return; }
        setSaving(true);
        try {
            if (modal.mode === 'create') {
                await api.post('/appraisals', form);
                toast.success('Appraisal created!');
            } else {
                await api.put(`/appraisals/${modal.item.id}`, form);
                toast.success('Appraisal updated!');
            }
            closeModal();
            fetchAppraisals();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Operation failed');
        } finally { setSaving(false); }
    };

    const handleDelete = async (id) => {
        if (!confirm('Delete this appraisal?')) return;
        try { 
            await api.delete(`/appraisals/${id}`); 
            toast.success('Appraisal deleted'); 
            fetchAppraisals(); 
        } catch { 
            toast.error('Failed to delete'); 
        }
    };

    const avgRating = (ratings) => {
        if (!ratings) return 0;
        const vals = Object.values(ratings);
        if (!vals.length) return 0;
        return parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
    };

    return (
        <div className="fade-in">
            <div className="emp-summary-card emp-unified-hero-card lh-unified-card">
                <div className="profile-header-card ts-hero-header-inline lh-header-inline">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div className="profile-header-badge" aria-hidden="true">
                            <Star size={21} />
                        </div>
                        <div>
                            <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                                Employee Appraisals
                            </h1>
                            <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                                Manage performance reviews and ratings for your team
                            </p>
                        </div>
                    </div>
                    <button type="button" className="btn btn-primary" onClick={openCreate}>
                        <Plus size={15} /> New Appraisal
                    </button>
                </div>

                <div style={{ padding: '8px 24px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>Filter by Status:</span>
                        <select
                            className="form-control"
                            style={{ width: 200 }}
                            value={filterStatus}
                            onChange={e => setFilterStatus(e.target.value)}
                        >
                            <option value="">All Status</option>
                            <option value="draft">Draft</option>
                            <option value="submitted">Submitted</option>
                            <option value="acknowledged">Acknowledged</option>
                        </select>
                    </div>
                    <span className="meeting-header-pill">
                        {appraisals.length} {appraisals.length === 1 ? 'Review' : 'Reviews'}
                    </span>
                </div>

                <div className="table-container appraisal-desktop-card" style={{ overflowX: 'auto' }}>
                    <table style={{ minWidth: 850 }}>
                        <thead>
                            <tr>
                                <th style={{ minWidth: 150 }}>Employee</th>
                                <th style={{ minWidth: 100 }}>Period</th>
                                <th style={{ minWidth: 220 }}>Ratings Breakdown</th>
                                <th style={{ minWidth: 100 }}>Avg Rating</th>
                                <th style={{ minWidth: 100 }}>Status</th>
                                <th style={{ minWidth: 100 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i}>{Array(6).fill(0).map((_, j) => <td key={j}><div className="skeleton skeleton-text" /></td>)}</tr>
                                ))
                            ) : appraisals.length === 0 ? (
                                <tr><td colSpan={6}><div className="empty-state"><div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><Star size={48} /></div><h3>No appraisals found</h3><p>Create the first appraisal for your team</p></div></td></tr>
                            ) : (
                                appraisals.map(a => (
                                    <tr key={a.id} className="appraisal-row">
                                        <td>
                                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 13, whiteSpace: 'nowrap' }}>{a.employee?.name || 'Unknown'}</div>
                                            <div style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{a.employee?.department || ''}</div>
                                        </td>
                                        <td style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap' }}>{a.period}</td>
                                        <td>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 200 }}>
                                                {CRITERIA.map(c => {
                                                    const val = (a.ratings && a.ratings[c]) ? a.ratings[c] : 0;
                                                    const pct = (val / 5) * 100;
                                                    return (
                                                        <div key={c}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, gap: 12 }}>
                                                                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'capitalize', whiteSpace: 'nowrap' }}>
                                                                    {CRITERIA_LABELS[c]}
                                                                </span>
                                                                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>{val}/5</span>
                                                            </div>
                                                            <div style={{ height: 5, background: 'var(--border-subtle, rgba(148, 163, 184, 0.22))', borderRadius: 3, overflow: 'hidden' }}>
                                                                <div className="appraisal-bar-fill" style={{ width: `${pct}%`, height: '100%', background: val >= 4 ? '#10B981' : val >= 3 ? '#4F9CF9' : '#F59E0B', borderRadius: 3 }} />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700, color: '#F59E0B', fontSize: 16, whiteSpace: 'nowrap' }}>
                                                <Star size={14} fill="#F59E0B" color="#F59E0B" className="appraisal-avg-star" />
                                                {a.avgRating ? Number(a.avgRating).toFixed(1) : avgRating(a.ratings).toFixed(1)}
                                                <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: 12 }}>/5</span>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`badge ${statusBadge[a.status] || 'badge-pending'}`}>
                                                <span className="badge-dot" />{a.status}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="leave-type-action-group">
                                                <button type="button" className="leave-type-action-btn edit" onClick={() => openEdit(a)} title="Edit Appraisal" aria-label={`Edit ${a.employee?.name || 'appraisal'}`}><Edit size={15} /></button>
                                                <button type="button" className="leave-type-action-btn delete" onClick={() => handleDelete(a.id)} title="Delete Appraisal" aria-label={`Delete ${a.employee?.name || 'appraisal'}`}><Trash2 size={15} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

            {/* Mobile Card View (<= 768px) */}
            <div className="appraisal-mobile-list" style={{ padding: '0 20px 20px' }}>
                {loading ? (
                    Array(3).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-card" />)
                ) : appraisals.length === 0 ? (
                    <div className="card">
                        <div className="empty-state">
                            <div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><Star size={48} /></div>
                            <h3>No appraisals found</h3>
                            <p>Create the first appraisal for your team</p>
                        </div>
                    </div>
                ) : (
                    appraisals.map(a => (
                        <div key={a.id} className="card appraisal-mobile-card">
                            <div className="appraisal-mobile-top">
                                <div>
                                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 15 }}>{a.employee?.name || 'Unknown'}</div>
                                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                                        {a.employee?.department || 'Employee'} • <strong style={{ color: 'var(--text-secondary)' }}>{a.period}</strong>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 800, color: '#F59E0B', fontSize: 16 }}>
                                    <Star size={15} fill="#F59E0B" color="#F59E0B" />
                                    {a.avgRating ? Number(a.avgRating).toFixed(1) : avgRating(a.ratings).toFixed(1)}
                                    <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: 12 }}>/5</span>
                                </div>
                            </div>

                            <div className="appraisal-mobile-bars">
                                {CRITERIA.map(c => {
                                    const val = (a.ratings && a.ratings[c]) ? a.ratings[c] : 0;
                                    const pct = (val / 5) * 100;
                                    return (
                                        <div key={c}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                                                    {CRITERIA_LABELS[c]}
                                                </span>
                                                <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>{val}/5</span>
                                            </div>
                                            <div style={{ height: 6, background: 'var(--border-subtle, rgba(148, 163, 184, 0.22))', borderRadius: 4, overflow: 'hidden' }}>
                                                <div style={{ width: `${pct}%`, height: '100%', background: val >= 4 ? '#10B981' : val >= 3 ? '#4F9CF9' : '#F59E0B', borderRadius: 4, transition: 'width 0.3s' }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="appraisal-mobile-footer">
                                <span className={`badge ${statusBadge[a.status] || 'badge-pending'}`}>
                                    <span className="badge-dot" />{a.status}
                                </span>
                                <div className="leave-type-action-group">
                                    <button type="button" className="leave-type-action-btn edit" onClick={() => openEdit(a)} title="Edit Appraisal" aria-label={`Edit ${a.employee?.name || 'appraisal'}`}><Edit size={15} /></button>
                                    <button type="button" className="leave-type-action-btn delete" onClick={() => handleDelete(a.id)} title="Delete Appraisal" aria-label={`Delete ${a.employee?.name || 'appraisal'}`}><Trash2 size={15} /></button>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
            </div>

            {/* Create/Edit Modal */}
            <Modal isOpen={modal.open} onClose={closeModal} title={modal.mode === 'create' ? 'Create Appraisal' : 'Edit Appraisal'} size="lg">
                <form onSubmit={handleSave}>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Employee</label>
                            <select className="form-control" value={form.employee} onChange={e => setForm(f => ({ ...f, employee: e.target.value }))} required disabled={modal.mode === 'edit'}>
                                <option value="">Select Employee</option>
                                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name} — {emp.department || 'N/A'}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label required">Appraisal Period</label>
                            <input className="form-control" placeholder="e.g. Q1 2025, Annual 2025" value={form.period} onChange={e => setForm(f => ({ ...f, period: e.target.value }))} required />
                        </div>
                    </div>

                    <div className="appraisal-ratings-box">
                        <div className="appraisal-ratings-title">Performance Ratings</div>
                        {CRITERIA.map((c, idx) => (
                            <div key={c} className="appraisal-criteria-row" style={{ animationDelay: `${0.06 + idx * 0.04}s` }}>
                                <span className="appraisal-criteria-label">{CRITERIA_LABELS[c]}</span>
                                <StarInput value={form.ratings[c]} onChange={val => handleRating(c, val)} />
                            </div>
                        ))}
                        <div className="appraisal-avg-row">
                            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Average Rating</span>
                            <span className="appraisal-avg-value">
                                {avgRating(form.ratings).toFixed(1)} / 5
                            </span>
                        </div>
                    </div>

                    <div className="appraisal-bottom-row">
                        <div className="form-group">
                            <label className="form-label">Status</label>
                            <select className="form-control" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                                <option value="draft">Draft</option>
                                <option value="submitted">Submitted</option>
                                <option value="acknowledged">Acknowledged</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Comments / Feedback</label>
                            <textarea className="form-control" rows={2} placeholder="Add reviewer comments or feedback..." value={form.comments} onChange={e => setForm(f => ({ ...f, comments: e.target.value }))} />
                        </div>
                    </div>

                    <div className="appraisal-modal-bar-wrap">
                        <div className="card profile-edit-action-card">
                            <div className="profile-edit-bar-status">
                                <span className="meeting-live-dot" aria-hidden="true" />
                                <span>{modal.mode === 'create' ? 'Creating appraisal' : 'Editing appraisal'}</span>
                            </div>
                            <div className="profile-header-actions">
                                <button type="button" className="btn btn-secondary" onClick={closeModal}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {!saving && (modal.mode === 'create' ? <Plus size={15} /> : <Check size={15} />)}
                                    {saving ? 'Saving...' : (modal.mode === 'create' ? 'Create Appraisal' : 'Save Changes')}
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default Appraisal;
