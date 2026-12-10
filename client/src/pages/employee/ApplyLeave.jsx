import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/axios';
import toast from 'react-hot-toast';
import { useNavigate, useLocation } from 'react-router-dom';
import { Send, CalendarRange, Clock, CheckSquare, Wallet, Search, Calendar, User, FileText, CalendarDays, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './ApplyLeave.css';

const ApplyLeave = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const initialDate = location.state?.startDate || '';
    const [leaveTypes, setLeaveTypes] = useState([]);
    const [users, setUsers] = useState([]);
    const [handoverSearch, setHandoverSearch] = useState('');

    const [form, setForm] = useState({
        leaveType: '',
        startDate: initialDate,
        endDate: initialDate,
        reason: '',
        isHalfDay: false,
        handoverAssignees: []
    });

    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState({});

    // Default stats to show on cards immediately
    const [stats, setStats] = useState({
        available: 18,
        pending: 0,
        approved: 4,
        balance: 24
    });

    const [showAddTypeModal, setShowAddTypeModal] = useState(false);
    const [newTypeForm, setNewTypeForm] = useState({
        name: '',
        code: '',
        defaultDays: 12,
        color: '#8b5cf6',
        description: ''
    });

    const handleCreateLeaveType = async (e) => {
        e.preventDefault();
        if (!newTypeForm.name.trim() || !newTypeForm.code.trim()) {
            toast.error("Please fill in Name and Code.");
            return;
        }
        try {
            await api.post('/leave-types', {
                name: newTypeForm.name.trim(),
                code: newTypeForm.code.trim().toUpperCase(),
                default_days: newTypeForm.defaultDays,
                color: newTypeForm.color,
                description: newTypeForm.description
            });
            toast.success("Leave type added successfully!");
            setShowAddTypeModal(false);
            setNewTypeForm({
                name: '',
                code: '',
                defaultDays: 12,
                color: '#8b5cf6',
                description: ''
            });
            const { data } = await api.get('/leaves/types');
            setLeaveTypes(data.data || []);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to add leave type.");
        }
    };

    useEffect(() => {
        api.get('/leaves/types').then(({ data }) => setLeaveTypes(data.data || []));
        api.get('/users').then(({ data }) => setUsers(Array.isArray(data.data) ? data.data : (data.data?.users || [])));

        // Try fetching actual stats if endpoint exists, fallback gracefully
        api.get('/leaves/stats/summary').then(({ data }) => {
            if (data?.status && data?.data) {
                setStats({
                    available: data.data.available_leaves ?? stats.available,
                    pending: data.data.pending_requests ?? stats.pending,
                    approved: data.data.approved_leaves ?? stats.approved,
                    balance: data.data.total_allowance ?? stats.balance
                });
            }
        }).catch(() => { /* ignore, use defaults */ });
    }, []);

    const validate = () => {
        const e = {};
        if (!form.leaveType) e.leaveType = 'Please select a leave type';
        if (!form.startDate) e.startDate = 'Start date is required';
        if (!form.endDate) e.endDate = 'End date is required';
        if (form.startDate && form.endDate && form.startDate > form.endDate) e.endDate = 'End date must be after start date';
        if (!form.reason.trim()) e.reason = 'Please provide a reason';
        if (form.reason.trim().length < 10) e.reason = 'Reason must be at least 10 characters';
        if (form.handoverAssignees.length === 0) {
            e.handover = 'Please select at least one colleague for task handover';
        } else if (form.handoverAssignees.some(a => !a.task || !a.task.trim())) {
            e.handover = 'Please describe the handover task for each selected colleague';
        }
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const numDays = form.startDate && form.endDate
        ? form.isHalfDay ? 0.5 : Math.ceil((new Date(form.endDate) - new Date(form.startDate)) / (1000 * 60 * 60 * 24)) + 1
        : 0;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) {
            toast.error("Please fill in all required fields correctly.");
            return;
        }
        setSubmitting(true);
        try {
            await api.post('/leaves', {
                leave_type_id: form.leaveType,
                start_date: form.startDate,
                end_date: form.endDate,
                reason: form.reason,
                is_half_day: form.isHalfDay ? 1 : 0,
                handover_user_ids: form.handoverAssignees.map(a => a.id),
                handover_tasks: form.handoverAssignees.map(a => ({ user_id: a.id, task: a.task }))
            });

            toast.success('Leave application submitted successfully!');
            navigate('/employee/leave-history');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Submission failed');
        } finally { setSubmitting(false); }
    };

    const selectedType = leaveTypes.find(lt => lt.id === form.leaveType);

    const filteredUsers = useMemo(() => {
        return users.filter(u =>
            u.id !== user?.id &&
            u.role === 'employee' &&
            u.name.toLowerCase().includes(handoverSearch.toLowerCase())
        );
    }, [users, handoverSearch, user]);

    // Map backend leave type names to aesthetic icons
    const getLeaveIcon = (name) => {
        const n = name.toLowerCase();
        if (n.includes('sick')) return <CalendarDays size={20} color="#f59e0b" />;
        if (n.includes('casual')) return <CalendarRange size={20} color="#10b981" />;
        if (n.includes('vacation')) return <Calendar size={20} color="#3b82f6" />;
        if (n.includes('maternity')) return <User size={20} color="#ec4899" />;
        return <FileText size={20} color="#8b5cf6" />;
    };

    return (
        <div className="apply-leave-page fade-in">
            {/* Background Blobs */}
            <div className="apply-leave-bg">
                <div className="apply-leave-blob al-blob-1"></div>
                <div className="apply-leave-blob al-blob-2"></div>
                <div className="apply-leave-blob al-blob-3"></div>
            </div>

            <div className="apply-leave-content">
                {/* Unified Header + Summary Card */}
                <div className="emp-summary-card emp-unified-hero-card al-hero-unified">
                    <div className="al-header al-header-inline">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                            <div className="profile-header-badge" aria-hidden="true">
                                <CalendarDays size={22} />
                            </div>
                            <div className="al-title-area">
                                <h1>Apply for Leave</h1>
                                <p>Submit your leave request quickly and track approval status with ease.</p>
                            </div>
                        </div>
                        <div className="meeting-header-pill">
                            <span className="meeting-live-dot" aria-hidden="true" />
                            <span>{stats.available} Days Available</span>
                        </div>
                    </div>

                    {/* Summary Metrics Row */}
                    <div className="al-summary-grid al-summary-inline">
                        <button
                            type="button"
                            className="al-summary-card al-summary-clickable al-box-orange"
                            onClick={() => document.getElementById('select-leave-type')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                            title="Choose a leave type below"
                        >
                            <div className="al-summary-icon" style={{ background: 'var(--warning-light)', color: 'var(--warning)' }}>
                                <CalendarRange size={24} />
                            </div>
                            <div className="al-summary-info">
                                <h4>Available Leave</h4>
                                <p>{stats.available} Days</p>
                            </div>
                        </button>
                        <button
                            type="button"
                            className="al-summary-card al-summary-clickable al-box-rose"
                            onClick={() => navigate('/employee/leave-status', { state: { filter: 'pending_manager' } })}
                            title="View pending leave requests"
                        >
                            <div className="al-summary-icon" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                                <Clock size={24} />
                            </div>
                            <div className="al-summary-info">
                                <h4>Pending Requests</h4>
                                <p>{stats.pending}</p>
                            </div>
                        </button>
                        <button
                            type="button"
                            className="al-summary-card al-summary-clickable al-box-emerald"
                            onClick={() => navigate('/employee/leave-history', { state: { filter: 'approved' } })}
                            title="View approved leaves"
                        >
                            <div className="al-summary-icon" style={{ background: 'var(--success-light)', color: 'var(--success)' }}>
                                <CheckSquare size={24} />
                            </div>
                            <div className="al-summary-info">
                                <h4>Approved Leaves</h4>
                                <p>{stats.approved}</p>
                            </div>
                        </button>
                        <button
                            type="button"
                            className="al-summary-card al-summary-clickable al-box-violet"
                            onClick={() => navigate('/employee/leave-history', { state: { filter: 'all' } })}
                            title="View leave history & annual balance"
                        >
                            <div className="al-summary-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
                                <Wallet size={24} />
                            </div>
                            <div className="al-summary-info">
                                <h4>Annual Balance</h4>
                                <p>{stats.balance} Days</p>
                            </div>
                        </button>
                    </div>
                </div>

                        {/* 1. Leave Type Card */}
                <form onSubmit={handleSubmit} className="al-sections-stack">
                    <div className="al-form-card al-section-card" id="select-leave-type" style={{ animationDelay: '0.06s' }}>
                        <div className="al-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <FileText size={18} color="#7c3aed" /> Select Leave Type
                            </span>
                        </div>

                        <div className="al-leave-types" style={{ marginBottom: 0 }}>
                            {leaveTypes.map((lt, idx) => (
                                <div
                                    key={lt.id}
                                    className={`al-type-card ${form.leaveType === lt.id ? 'active' : ''}`}
                                    style={{ animationDelay: `${0.08 + Math.min(idx * 0.04, 0.36)}s`, '--lt-color': lt.color || '#7c3aed' }}
                                    onClick={() => setForm(f => ({ ...f, leaveType: lt.id }))}
                                >
                                    <div className="al-type-icon" style={{ background: `${lt.color}20` }}>
                                        {getLeaveIcon(lt.name)}
                                    </div>
                                    <div className="al-type-info">
                                        <h5>{lt.name}</h5>
                                        <p>{lt.defaultDays} days/year</p>
                                    </div>
                                    {form.leaveType === lt.id && (
                                        <span className="al-type-selected-dot" aria-hidden="true">
                                            <CheckSquare size={14} />
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                        {errors.leaveType && <div className="al-error-text" style={{ marginTop: '14px' }}>{errors.leaveType}</div>}
                    </div>

                    {/* 2 & 3. Duration & Dates + Leave Details Card */}
                    <div className="al-form-card al-section-card" style={{ animationDelay: '0.12s' }}>
                        <div className="al-section-title">
                            <CalendarRange size={18} color="#7c3aed" /> Duration & Dates
                        </div>

                        <label className="al-toggle-wrap">
                            <input
                                type="checkbox"
                                checked={form.isHalfDay}
                                onChange={e => setForm(f => ({ ...f, isHalfDay: e.target.checked }))}
                            />
                            <span>Half Day Leave (0.5 days)</span>
                        </label>

                        <div className="al-form-row" style={{ marginBottom: numDays > 0 ? '20px' : 0 }}>
                            <div className="al-input-group">
                                <label className="required">Start Date</label>
                                <div className="al-input-wrapper">
                                    <CalendarDays className="al-input-icon" size={18} />
                                    <input
                                        type="date"
                                        className={`al-input ${errors.startDate ? 'error' : ''}`}
                                        value={form.startDate}
                                        min={new Date().toISOString().split('T')[0]}
                                        onChange={e => setForm(f => ({ ...f, startDate: e.target.value, endDate: f.endDate < e.target.value ? e.target.value : f.endDate }))}
                                    />
                                </div>
                                {errors.startDate && <div className="al-error-text">{errors.startDate}</div>}
                            </div>

                            <div className="al-input-group">
                                <label className="required">End Date</label>
                                <div className="al-input-wrapper">
                                    <CalendarDays className="al-input-icon" size={18} />
                                    <input
                                        type="date"
                                        className={`al-input ${errors.endDate ? 'error' : ''}`}
                                        value={form.endDate}
                                        min={form.startDate || new Date().toISOString().split('T')[0]}
                                        disabled={form.isHalfDay}
                                        onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                                    />
                                </div>
                                {errors.endDate && <div className="al-error-text">{errors.endDate}</div>}
                            </div>
                        </div>

                        {numDays > 0 && (
                            <div className="al-days-banner" style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '12px', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span style={{ fontSize: '20px' }}>💡</span>
                                <span style={{ fontSize: '14.5px', color: '#4c1d95' }}>
                                    You are applying for <strong>{numDays} {numDays === 1 ? 'day' : 'days'}</strong> of {selectedType?.name || 'leave'}.
                                </span>
                            </div>
                        )}

                        <div className="al-card-subsection">
                            <div className="al-section-title">
                                <FileText size={18} color="#7c3aed" /> Leave Details
                            </div>
                            <div className="al-input-group" style={{ marginBottom: 0 }}>
                                <label className="required">Reason for Leave</label>
                                <textarea
                                    className={`al-input ${errors.reason ? 'error' : ''}`}
                                    rows={4}
                                    placeholder="Please describe the reason for your leave (at least 10 characters)..."
                                    value={form.reason}
                                    onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                                    style={{ paddingLeft: '16px', resize: 'vertical' }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                                    {errors.reason ? <span className="al-error-text">{errors.reason}</span> : <span />}
                                    <span style={{ fontSize: '12px', color: '#94a3b8' }}>{form.reason.length} chars</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 4. Task Handover & Submit Card */}
                    <div className="al-form-card al-section-card" style={{ animationDelay: '0.24s' }}>
                        <div className="al-section-title">
                            <User size={18} color="#7c3aed" /> Task Handover <span style={{ color: '#ef4444' }}>*</span>
                        </div>
                        <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '16px' }}>Assign tasks to at least one colleague while you are away.</p>

                        <div className={`al-handover-box ${errors.handover ? 'error' : ''}`}>
                            <div className="al-handover-search">
                                <Search className="icon" size={16} />
                                <input
                                    type="text"
                                    placeholder="Search colleague by name..."
                                    value={handoverSearch}
                                    onChange={(e) => setHandoverSearch(e.target.value)}
                                />
                            </div>
                            <div className="al-handover-list">
                                {filteredUsers.length === 0 ? (
                                    <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                                        No colleagues found.
                                    </div>
                                ) : (
                                    filteredUsers.map(u => {
                                        const assignee = form.handoverAssignees.find(a => a.id === u.id);
                                        const isSelected = !!assignee;
                                        return (
                                            <div key={u.id}>
                                                <div
                                                    className={`al-handover-item ${isSelected ? 'selected' : ''}`}
                                                    onClick={() => {
                                                        setErrors(prev => ({ ...prev, handover: undefined }));
                                                        if (isSelected) {
                                                            setForm(f => ({ ...f, handoverAssignees: f.handoverAssignees.filter(a => a.id !== u.id) }));
                                                        } else {
                                                            setForm(f => ({ ...f, handoverAssignees: [...f.handoverAssignees, { id: u.id, name: u.name, task: '' }] }));
                                                        }
                                                    }}
                                                >
                                                    <div className="al-h-avatar">
                                                        {u.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                                    </div>
                                                    <div className="al-h-info">
                                                        <div className="al-h-name" style={{ color: isSelected ? '#7c3aed' : '#1e293b' }}>{u.name}</div>
                                                        <div className="al-h-dept">{u.department || u.position || 'Employee'}</div>
                                                    </div>
                                                    {isSelected && (
                                                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                                                            <CheckSquare size={12} />
                                                        </div>
                                                    )}
                                                </div>
                                                {isSelected && (
                                                    <div className="al-h-task-input">
                                                        <textarea
                                                            rows={2}
                                                            placeholder={`Describe the task(s) for ${u.name} (required)...`}
                                                            value={assignee.task}
                                                            onClick={e => e.stopPropagation()}
                                                            onChange={e => {
                                                                const val = e.target.value;
                                                                setErrors(prev => ({ ...prev, handover: undefined }));
                                                                setForm(f => ({ ...f, handoverAssignees: f.handoverAssignees.map(a => a.id === u.id ? { ...a, task: val } : a) }));
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                        {errors.handover && <div className="al-error-text" style={{ marginTop: '10px' }}>{errors.handover}</div>}
                        {form.handoverAssignees.length > 0 && (
                            <div style={{ marginTop: '12px', fontSize: '13px', color: '#6366f1', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <CheckSquare size={14} /> {form.handoverAssignees.length} colleague(s) selected for task handover
                            </div>
                        )}

                        {/* Actions */}
                        <div className="al-actions">
                            <button type="button" className="al-btn al-btn-secondary" onClick={() => navigate('/employee/dashboard')}>
                                Cancel
                            </button>
                            <button type="button" className="al-btn al-btn-secondary" onClick={() => { setForm({ leaveType: '', startDate: initialDate, endDate: initialDate, reason: '', isHalfDay: false, handoverAssignees: [] }); setErrors({}); }}>
                                Reset
                            </button>
                            <button type="submit" className="al-btn al-btn-primary" disabled={submitting}>
                                {submitting ? 'Submitting...' : <><Send size={18} /> Submit Request</>}
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {showAddTypeModal && createPortal(
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(15, 23, 42, 0.6)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 99999,
                    animation: 'fadeIn 0.2s ease-out'
                }}>
                    <div style={{
                        background: 'var(--bg-white)',
                        borderRadius: 24,
                        width: '90%',
                        maxWidth: 460,
                        padding: 32,
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2)',
                        border: '1px solid var(--border-light)',
                        position: 'relative'
                    }}>
                        <button
                            type="button"
                            onClick={() => setShowAddTypeModal(false)}
                            style={{
                                position: 'absolute',
                                top: 24,
                                right: 24,
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                padding: 4,
                                borderRadius: '50%',
                                transition: 'all 0.2s'
                            }}
                            onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                        >
                            <X size={20} />
                        </button>
                        <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 6 }}>Add New Leave Type</h3>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24 }}>Create a new leave category to be available in the system.</p>
                        
                        <form onSubmit={handleCreateLeaveType} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Leave Type Name</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Marriage Leave"
                                    value={newTypeForm.name}
                                    onChange={e => setNewTypeForm(f => ({ ...f, name: e.target.value }))}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-primary)', fontSize: 14 }}
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Code (2-4 letters)</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. MRL"
                                        value={newTypeForm.code}
                                        onChange={e => setNewTypeForm(f => ({ ...f, code: e.target.value }))}
                                        style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-primary)', fontSize: 14 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Default Days / Year</label>
                                    <input
                                        type="number"
                                        required
                                        min={1}
                                        value={newTypeForm.defaultDays}
                                        onChange={e => setNewTypeForm(f => ({ ...f, defaultDays: parseInt(e.target.value) || 0 }))}
                                        style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-primary)', fontSize: 14 }}
                                    />
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Theme Color</label>
                                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                    {['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#14B8A6'].map(col => (
                                        <button
                                            key={col}
                                            type="button"
                                            onClick={() => setNewTypeForm(f => ({ ...f, color: col }))}
                                            style={{
                                                width: 32,
                                                height: 32,
                                                borderRadius: '50%',
                                                background: col,
                                                border: newTypeForm.color === col ? '3px solid var(--text-primary)' : '1px solid rgba(0,0,0,0.1)',
                                                cursor: 'pointer',
                                                padding: 0
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Description (Optional)</label>
                                <textarea
                                    rows={2}
                                    placeholder="Brief description of this leave type..."
                                    value={newTypeForm.description}
                                    onChange={e => setNewTypeForm(f => ({ ...f, description: e.target.value }))}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-primary)', fontSize: 14, resize: 'none' }}
                                />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 10 }}>
                                <button
                                    type="button"
                                    onClick={() => setShowAddTypeModal(false)}
                                    style={{ padding: '10px 18px', borderRadius: 12, border: '1px solid var(--border-light)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    style={{ padding: '10px 18px', borderRadius: 12, border: 'none', background: '#7C3AED', color: '#FFFFFF', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                                >
                                    Add Type
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default ApplyLeave;
