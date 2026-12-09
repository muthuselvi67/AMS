import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { Plus, Edit2, Trash2, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';

const ManageAllowancePolicies = () => {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [form, setForm] = useState({ name: '', maxAmount: '', description: '', requiresDocument: false });

    const fetchCategories = async () => {
        try {
            const { data } = await api.get('/allowance-categories');
            setCategories(Array.isArray(data.data?.categories) ? data.data.categories : []);
        } catch (err) {
            toast.error('Failed to load categories');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCategories();
    }, []);

    const resetForm = () => {
        setForm({ name: '', maxAmount: '', description: '', requiresDocument: false });
        setEditingId(null);
        setShowForm(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (editingId) {
                await api.put(`/allowance-categories/${editingId}`, form);
                toast.success('Category updated');
            } else {
                await api.post('/allowance-categories', form);
                toast.success('Category created');
            }
            resetForm();
            fetchCategories();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Operation failed');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (cat) => {
        setForm({ name: cat.name, maxAmount: cat.maxAmount, description: cat.description || '', requiresDocument: !!cat.requiresDocument });
        setEditingId(cat.id);
        setShowForm(true);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await api.delete(`/allowance-categories/${deleteTarget.id}`);
            toast.success('Category deactivated');
            setDeleteTarget(null);
            fetchCategories();
        } catch (err) {
            toast.error('Failed to delete');
        } finally {
            setDeleting(false);
        }
    };

    if (loading) return <div className="flex-center" style={{ height: 400 }}><LoadingSpinner /></div>;

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <ShieldAlert size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Allowance Policies
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Configure allowance categories and maximum reimbursement limits
                        </p>
                    </div>
                </div>
                <button
                    className="btn btn-primary"
                    onClick={() => {
                        setForm({ name: '', maxAmount: '', description: '', requiresDocument: false });
                        setEditingId(null);
                        setShowForm(true);
                    }}
                >
                    <Plus size={18} style={{ marginRight: 6 }} /> Add Category
                </button>
            </div>

            <div className="card">
                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Category Name</th>
                                <th>Max Amount</th>
                                <th>Docs Required</th>
                                <th>Description</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {categories.map(cat => (
                                <tr key={cat.id}>
                                    <td style={{ fontWeight: 600 }}>{cat.name}</td>
                                    <td style={{ fontWeight: 700, color: 'var(--primary)' }}>₹{cat.maxAmount}</td>
                                    <td>
                                        {cat.requiresDocument ? (
                                            <span style={{ color: 'var(--danger)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                <ShieldAlert size={14} /> Yes
                                            </span>
                                        ) : 'No'}
                                    </td>
                                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{cat.description || '-'}</td>
                                    <td>
                                        <div style={{ display: 'flex', gap: 8 }}>
                                            <button className="btn-icon-circle edit" onClick={() => handleEdit(cat)} title="Edit Category"><Edit2 size={14} /></button>
                                            <button className="btn-icon-circle danger" onClick={() => setDeleteTarget(cat)} title="Deactivate Category"><Trash2 size={14} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal
                isOpen={showForm}
                onClose={resetForm}
                title={editingId ? 'Edit Allowance Category' : 'Create New Allowance Category'}
                size="md"
            >
                <form onSubmit={handleSubmit}>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Category Name</label>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="e.g. Travel Allowance"
                                value={form.name}
                                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label required">Max Amount (₹)</label>
                            <input
                                type="number"
                                className="form-control"
                                placeholder="0.00"
                                value={form.maxAmount}
                                onChange={e => setForm(f => ({ ...f, maxAmount: e.target.value }))}
                                required
                            />
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <textarea
                            className="form-control"
                            rows={3}
                            placeholder="Brief details about eligibility or usage..."
                            value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        />
                    </div>
                    <div className="form-group">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={form.requiresDocument}
                                onChange={e => setForm(f => ({ ...f, requiresDocument: e.target.checked }))}
                                style={{ width: 17, height: 17, accentColor: 'var(--primary)' }}
                            />
                            <span style={{ fontSize: 13.5 }}><strong>Requires Supporting Documents</strong> (Bills, Receipts)</span>
                        </label>
                    </div>
                    <div className="form-actions">
                        <button type="button" className="btn btn-secondary" onClick={resetForm} disabled={saving}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>
                            {saving ? 'Saving...' : (editingId ? 'Update Policy' : 'Save Policy')}
                        </button>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                title="Deactivate Category"
                subjectName={deleteTarget?.name}
                subjectDetail={deleteTarget ? `Max Limit: ₹${deleteTarget.maxAmount}` : ''}
                message="Are you sure you want to deactivate this allowance category?"
                confirmText="Deactivate"
                loadingText="Deactivating..."
                loading={deleting}
            />
        </div>
    );
};

export default ManageAllowancePolicies;
