import React, { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, CalendarCheck, X, CheckCircle2, ShieldCheck } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import toast from 'react-hot-toast';

const defaultForm = { name: '', code: '', defaultDays: 0, color: '#4F9CF9', carryForward: false, maxCarryForward: 0, isPaid: true, requiresApproval: true, description: '' };

const LEAVE_CARD_PALETTE = [
    '#8B5CF6', // Violet
    '#0EA5E9', // Sky Blue
    '#14B8A6', // Teal
    '#F97316', // Orange
    '#6366F1', // Indigo
    '#EC4899', // Pink
    '#10B981', // Emerald
    '#F59E0B', // Amber
    '#06B6D4', // Cyan
    '#EF4444', // Coral Red
    '#84CC16', // Lime
    '#D946EF', // Fuchsia
];

/**
 * Ensures every leave type card receives a unique border/accent color even when
 * multiple database records share the same default color value.
 */
const resolveLeaveColors = (items) => {
    const usedColors = new Set();
    const assigned = new Array(items.length);
    const needsDistinct = [];

    items.forEach((item, idx) => {
        const raw = typeof item?.color === 'string' ? item.color.trim().toUpperCase() : '';
        if (/^#[0-9A-F]{6}$/.test(raw) && !usedColors.has(raw)) {
            usedColors.add(raw);
            assigned[idx] = raw;
        } else {
            needsDistinct.push(idx);
        }
    });

    let fallbackCursor = 0;
    needsDistinct.forEach((idx) => {
        const nextUnused = LEAVE_CARD_PALETTE.find(c => !usedColors.has(c.toUpperCase()));
        const chosen = nextUnused || LEAVE_CARD_PALETTE[fallbackCursor++ % LEAVE_CARD_PALETTE.length];
        usedColors.add(chosen.toUpperCase());
        assigned[idx] = chosen;
    });

    return assigned;
};

const LeaveTypes = () => {
    const [types, setTypes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState({ open: false, mode: 'create', item: null });
    const [form, setForm] = useState(defaultForm);
    const [saving, setSaving] = useState(false);
    const [zoomedItem, setZoomedItem] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!zoomedItem) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setZoomedItem(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [zoomedItem]);

    const fetch = async () => {
        setLoading(true);
        try { 
            const { data } = await api.get('/leave-types'); 
            setTypes(data.data || []); 
        }

        catch { toast.error('Failed to load leave types'); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetch(); }, []);

    const cardColors = resolveLeaveColors(types);

    const openCreate = () => {
        const used = new Set(cardColors.map(c => c.toUpperCase()));
        const suggested = LEAVE_CARD_PALETTE.find(c => !used.has(c.toUpperCase())) || defaultForm.color;
        setForm({ ...defaultForm, color: suggested });
        setModal({ open: true, mode: 'create', item: null });
    };
    const openEdit = (item) => { setForm({ ...defaultForm, ...item }); setModal({ open: true, mode: 'edit', item }); };
    const close = () => setModal({ open: false, mode: 'create', item: null });

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
    };

    const handleSave = async (e) => {
        e.preventDefault(); setSaving(true);
        try {
            const payload = {
                ...form,
                default_days: form.defaultDays,
                carry_forward: form.carryForward,
                max_carry_forward: form.maxCarryForward,
                is_paid: form.isPaid,
                requires_approval: form.requiresApproval
            };
            if (modal.mode === 'create') { await api.post('/leave-types', payload); toast.success('Leave type created!'); }
            else { await api.put(`/leave-types/${modal.item.id}`, payload); toast.success('Leave type updated!'); }
            close(); fetch();
        } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }

        finally { setSaving(false); }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await api.delete(`/leave-types/${deleteTarget.id}`);
            toast.success(`"${deleteTarget.name}" deleted successfully`);
            setDeleteTarget(null);
            fetch();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to delete leave type');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <CalendarCheck size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Leave Types & Policies
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Configure leave categories, days, and carry-forward rules
                        </p>
                    </div>
                </div>
                <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add Leave Type</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 16 }}>
                {loading ? Array(6).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-card" />) :
                    types.length === 0 ? <div className="empty-state"><div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><CalendarCheck size={48} /></div><h3>No leave types</h3></div> :
                        types.map((lt, idx) => {
                            const accentColor = cardColors[idx] || lt.color || '#8B5CF6';
                            const isHex = /^#[0-9A-Fa-f]{6}$/.test(accentColor);
                            return (
                            <div
                                key={lt.id}
                                className="card leave-type-card"
                                onClick={() => setZoomedItem({ ...lt, resolvedColor: accentColor })}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setZoomedItem({ ...lt, resolvedColor: accentColor });
                                    }
                                }}
                                style={{
                                    '--lt-accent': accentColor,
                                    border: `2px solid ${accentColor}`,
                                    boxShadow: isHex ? `0 6px 18px ${accentColor}1F` : 'var(--shadow-md)',
                                    animationDelay: `${idx * 0.04}s`,
                                    cursor: 'pointer'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                                        <div className="leave-type-icon-box" style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12, background: `${accentColor}20`, border: `1.5px solid ${accentColor}45`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            <div className="leave-type-icon-dot" style={{ width: 16, height: 16, flexShrink: 0, borderRadius: '50%', background: accentColor }} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div className="leave-type-title" style={{ fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3 }}>{lt.name}</div>
                                            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>{lt.code}</div>
                                        </div>
                                    </div>
                                    <div className="leave-type-action-group">
                                        <button
                                            type="button"
                                            className="leave-type-action-btn edit"
                                            onClick={(e) => { e.stopPropagation(); openEdit(lt); }}
                                            title="Edit leave type"
                                            aria-label={`Edit ${lt.name}`}
                                        >
                                            <Edit size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            className="leave-type-action-btn delete"
                                            onClick={(e) => { e.stopPropagation(); setDeleteTarget(lt); }}
                                            title="Delete leave type"
                                            aria-label={`Delete ${lt.name}`}
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: 13 }}>
                                    <div className="leave-type-stat" style={{ background: 'var(--bg-light)', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                                        <div style={{ color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase' }}>Days</div>
                                        <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--text-primary)' }}>{lt.defaultDays}</div>
                                    </div>
                                    <div className="leave-type-stat" style={{ background: 'var(--bg-light)', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                                        <div style={{ color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase' }}>Type</div>
                                        <div style={{ fontWeight: 600, color: lt.isPaid ? 'var(--secondary)' : 'var(--text-muted)' }}>{lt.isPaid ? 'Paid' : 'Unpaid'}</div>
                                    </div>
                                </div>
                                {lt.carryForward && (
                                    <div style={{ marginTop: 8, fontSize: 12, color: 'var(--primary)', background: 'var(--primary-light)', padding: '4px 10px', borderRadius: 'var(--radius-sm)' }}>
                                        Carry forward up to {lt.maxCarryForward} days
                                    </div>
                                )}
                                {lt.description && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>{lt.description}</p>}
                            </div>
                            );
                        })}
            </div>

            <Modal isOpen={modal.open} onClose={close} title={modal.mode === 'create' ? 'Add Leave Type' : 'Edit Leave Type'} size="md">
                <form onSubmit={handleSave}>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Name</label>
                            <input name="name" className="form-control" value={form.name} onChange={handleChange} placeholder="Annual Leave" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label required">Code</label>
                            <input name="code" className="form-control" value={form.code} onChange={handleChange} placeholder="ANNUAL" required />
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Default Days</label>
                            <input name="defaultDays" type="number" min="0" className="form-control" value={form.defaultDays} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Color</label>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <input type="color" value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} style={{ width: 44, height: 38, border: '1.5px solid var(--border)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', padding: 2 }} />
                                <input name="color" className="form-control" value={form.color} onChange={handleChange} style={{ flex: 1 }} />
                            </div>
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <textarea name="description" className="form-control" rows={2} value={form.description} onChange={handleChange} placeholder="Brief description..." />
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', margin: '4px 0 16px' }}>
                        {[{ name: 'isPaid', label: 'Paid Leave' }, { name: 'carryForward', label: 'Allow Carry Forward' }, { name: 'requiresApproval', label: 'Requires Approval' }].map(cb => (
                            <label key={cb.name} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14 }}>
                                <input type="checkbox" name={cb.name} checked={!!form[cb.name]} onChange={handleChange} style={{ width: 16, height: 16, accentColor: 'var(--primary)' }} />
                                {cb.label}
                            </label>
                        ))}
                    </div>
                    {form.carryForward && (
                        <div className="form-group">
                            <label className="form-label">Max Carry Forward Days</label>
                            <input name="maxCarryForward" type="number" min="0" className="form-control" value={form.maxCarryForward} onChange={handleChange} />
                        </div>
                    )}
                    <div className="form-actions">
                        <button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Leave Type'}</button>
                    </div>
                </form>
            </Modal>

            {/* Click-to-Zoom Leave Type Preview */}
            {zoomedItem && (() => {
                const zColor = zoomedItem.resolvedColor || zoomedItem.color || '#8B5CF6';
                const zIsHex = /^#[0-9A-Fa-f]{6}$/.test(zColor);
                return (
                    <div
                        className="leave-zoom-overlay"
                        onClick={() => setZoomedItem(null)}
                        role="dialog"
                        aria-modal="true"
                    >
                        <div
                            className="leave-zoom-card"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                                border: `2.5px solid ${zColor}`,
                                boxShadow: zIsHex ? `0 28px 68px ${zColor}33, 0 12px 32px rgba(15, 23, 42, 0.2)` : 'var(--shadow-hover)',
                            }}
                        >
                            <div className="leave-zoom-header">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                    <div
                                        className="leave-zoom-badge"
                                        style={{
                                            background: zIsHex ? `${zColor}22` : 'var(--primary-light)',
                                            border: zIsHex ? `2px solid ${zColor}55` : '1.5px solid var(--border)',
                                        }}
                                    >
                                        <div style={{ width: 20, height: 20, borderRadius: '50%', background: zColor }} />
                                    </div>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>
                                            {zoomedItem.name}
                                        </h3>
                                        <span className="leave-zoom-code" style={{ color: zColor, background: zIsHex ? `${zColor}18` : 'var(--bg-light)' }}>
                                            {zoomedItem.code}
                                        </span>
                                    </div>
                                </div>
                                <button type="button" className="modal-close" onClick={() => setZoomedItem(null)} aria-label="Close">
                                    <X size={17} strokeWidth={2.4} />
                                </button>
                            </div>

                            <div className="leave-zoom-stats">
                                <div className="leave-zoom-stat">
                                    <span className="leave-zoom-stat-label">Annual Days</span>
                                    <span className="leave-zoom-stat-val">{zoomedItem.defaultDays}</span>
                                </div>
                                <div className="leave-zoom-stat">
                                    <span className="leave-zoom-stat-label">Pay Type</span>
                                    <span className="leave-zoom-stat-val" style={{ fontSize: 16, color: zoomedItem.isPaid ? 'var(--secondary)' : 'var(--text-muted)' }}>
                                        {zoomedItem.isPaid ? 'Paid Leave' : 'Unpaid Leave'}
                                    </span>
                                </div>
                                <div className="leave-zoom-stat">
                                    <span className="leave-zoom-stat-label">Approval</span>
                                    <span className="leave-zoom-stat-val" style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        <ShieldCheck size={15} color={zColor} />
                                        {zoomedItem.requiresApproval !== false ? 'Required' : 'Auto'}
                                    </span>
                                </div>
                                <div className="leave-zoom-stat">
                                    <span className="leave-zoom-stat-label">Carry Forward</span>
                                    <span className="leave-zoom-stat-val" style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        <CheckCircle2 size={15} color={zoomedItem.carryForward ? '#10B981' : '#94A3B8'} />
                                        {zoomedItem.carryForward ? `Up to ${zoomedItem.maxCarryForward}d` : 'No'}
                                    </span>
                                </div>
                            </div>

                            {zoomedItem.description && (
                                <p className="leave-zoom-desc">{zoomedItem.description}</p>
                            )}

                            <div className="form-actions" style={{ marginTop: 18 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setZoomedItem(null)}>Close</button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => {
                                        const target = zoomedItem;
                                        setZoomedItem(null);
                                        openEdit(target);
                                    }}
                                >
                                    <Edit size={15} /> Edit Policy
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}
            <ConfirmModal
                isOpen={!!deleteTarget}
                onClose={() => !deleting && setDeleteTarget(null)}
                onConfirm={confirmDelete}
                title="Delete Leave Type"
                subjectName={deleteTarget?.name}
                subjectDetail={deleteTarget ? `Code: ${deleteTarget.code} • ${deleteTarget.defaultDays} days` : undefined}
                message="This leave category will be permanently removed. This action cannot be undone."
                confirmText="Delete Leave Type"
                loading={deleting}
            />
        </div>
    );
};

export default LeaveTypes;
