import React, { useEffect, useState } from 'react';
import api, { getServerUrl } from '../../api/axios';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import Modal from '../../components/ui/Modal';
import { FileText, Clock, CheckCircle, XCircle, Trash2, Eye, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';

const AllowanceHistory = () => {
    const [allowances, setAllowances] = useState([]);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState(null);
    const [selectedAllowance, setSelectedAllowance] = useState(null);

    const fetchAll = async () => {
        try {
            const [listRes, statsRes] = await Promise.all([
                api.get('/allowances'),
                api.get('/allowances/stats/summary')
            ]);
            setAllowances(Array.isArray(listRes.data.data?.allowances) ? listRes.data.data.allowances : []);
            setStats(statsRes.data.data?.stats || statsRes.data.data);
        } catch (err) {
            console.error(err);
            toast.error('Failed to load allowance history');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAll();
    }, []);

    const handleCancel = async (id) => {
        if (!window.confirm('Are you sure you want to cancel this request?')) return;
        try {
            await api.put(`/allowances/${id}/cancel`);
            toast.success('Request cancelled');
            fetchAll();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Cancel failed');
        }
    };

    if (loading) return <div className="flex-center" style={{ height: 400 }}><LoadingSpinner /></div>;

    const statusColors = {
        pending_manager: 'badge-pending',
        pending_hr: 'badge-pending',
        approved: 'badge-approved',
        rejected: 'badge-rejected',
        cancelled: 'badge-cancelled'
    };

    return (
        <div className="fade-in">
            <div className="emp-summary-card emp-unified-hero-card">
                <div className="profile-header-card ts-hero-header-inline">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div className="profile-header-badge" aria-hidden="true">
                            <Receipt size={21} />
                        </div>
                        <div>
                            <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                                Allowance History
                            </h1>
                            <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                                Track your submitted allowance requests and their statuses
                            </p>
                        </div>
                    </div>
                </div>

                {/* Inner Animated Stat Cards */}
                <div className="ts-summary-metrics cols-4">
                    <div className="ts-stat-card ts-stat-violet" style={{ animationDelay: '0.04s' }}>
                        <div className="ts-stat-icon" style={{ background: '#F5F3FF', color: '#8B5CF6' }}>
                            <FileText size={20} />
                        </div>
                        <div className="emp-metric-info">
                            <span className="emp-metric-label">Total Requests</span>
                            <div className="emp-metric-value ts-stat-value" style={{ color: '#8B5CF6' }}>{stats?.total || 0}</div>
                        </div>
                    </div>

                    <div className="ts-stat-card ts-stat-orange" style={{ animationDelay: '0.09s' }}>
                        <div className="ts-stat-icon" style={{ background: '#FFF3E0', color: '#F97316' }}>
                            <Clock size={20} />
                        </div>
                        <div className="emp-metric-info">
                            <span className="emp-metric-label">Pending Approval</span>
                            <div className="emp-metric-value ts-stat-value" style={{ color: '#F97316' }}>{stats?.pending || 0}</div>
                        </div>
                    </div>

                    <div className="ts-stat-card ts-stat-emerald" style={{ animationDelay: '0.14s' }}>
                        <div className="ts-stat-icon" style={{ background: '#ECFDF5', color: '#10B981' }}>
                            <CheckCircle size={20} />
                        </div>
                        <div className="emp-metric-info">
                            <span className="emp-metric-label">Approved Amount</span>
                            <div className="emp-metric-value ts-stat-value" style={{ color: '#10B981' }}>₹{stats?.totalAmount || 0}</div>
                        </div>
                    </div>

                    <div className="ts-stat-card ts-stat-pink" style={{ animationDelay: '0.19s' }}>
                        <div className="ts-stat-icon" style={{ background: '#FCE7F3', color: '#EC4899' }}>
                            <XCircle size={20} />
                        </div>
                        <div className="emp-metric-info">
                            <span className="emp-metric-label">Rejected</span>
                            <div className="emp-metric-value ts-stat-value" style={{ color: '#EC4899' }}>{stats?.rejected || 0}</div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="card">
                <div className="table-container">
                    {allowances.length === 0 ? (
                        <div className="empty-state" style={{ padding: 48 }}>
                            <FileText size={64} style={{ color: 'var(--text-muted)', marginBottom: 16 }} />
                            <h3>No allowance requests found</h3>
                            <p>You haven't submitted any allowance requests yet.</p>
                        </div>
                    ) : (
                        <table>
                            <thead>
                                <tr>
                                    <th>Category</th>
                                    <th>Date</th>
                                    <th>Amount</th>
                                    <th>Purpose</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allowances.map(row => (
                                    <tr key={row.id}>
                                        <td style={{ fontWeight: 600 }}>{row.category?.name}</td>
                                        <td>{new Date(row.date).toLocaleDateString()}</td>
                                        <td style={{ fontWeight: 700, color: 'var(--primary)' }}>₹{row.amount}</td>
                                        <td style={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.purpose}</td>
                                        <td>
                                            <span className={`badge ${statusColors[row.status]}`}>
                                                <span className="badge-dot" />
                                                {row.status.replace('_', ' ')}
                                            </span>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', gap: 8 }}>
                                                {['pending_manager', 'pending_hr'].includes(row.status) && (
                                                    <button 
                                                        className="btn btn-ghost btn-danger btn-sm" 
                                                        onClick={() => handleCancel(row.id)}
                                                        title="Cancel Request"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="btn btn-ghost btn-sm"
                                                    onClick={() => setSelectedAllowance(row)}
                                                    title="View Details"
                                                    aria-label="View allowance details"
                                                >
                                                    <Eye size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            <Modal
                isOpen={Boolean(selectedAllowance)}
                onClose={() => setSelectedAllowance(null)}
                title="Allowance Request Details"
                size="md"
            >
                {selectedAllowance && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            flexWrap: 'wrap',
                            background: 'var(--bg-light)',
                            padding: '12px 14px',
                            borderRadius: 12,
                            border: '1px solid var(--border-subtle)'
                        }}>
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Category</div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                                    {selectedAllowance.category?.name || 'Allowance'}
                                </div>
                            </div>
                            <span className={`badge ${statusColors[selectedAllowance.status] || 'badge-pending'}`}>
                                <span className="badge-dot" />
                                {selectedAllowance.status?.replace('_', ' ')}
                            </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div style={{ background: 'var(--bg-light)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>Amount</div>
                                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary)' }}>
                                    ₹{Number(selectedAllowance.amount || 0).toLocaleString('en-IN')}
                                </div>
                            </div>
                            <div style={{ background: 'var(--bg-light)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>Expense Date</div>
                                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                                    {selectedAllowance.date ? new Date(selectedAllowance.date).toLocaleDateString('en-IN') : '—'}
                                </div>
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 4 }}>Purpose</div>
                            <div style={{
                                background: 'var(--bg-light)',
                                padding: '10px 12px',
                                borderRadius: 10,
                                border: '1px solid var(--border-subtle)',
                                fontSize: 13.5,
                                lineHeight: 1.55,
                                color: 'var(--text-primary)'
                            }}>
                                {selectedAllowance.purpose || '—'}
                            </div>
                        </div>

                        {(selectedAllowance.manager_remark || selectedAllowance.hr_remark) && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {selectedAllowance.manager_remark && (
                                    <div style={{ background: 'var(--bg-light)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>Manager Remark</div>
                                        <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{selectedAllowance.manager_remark}</div>
                                    </div>
                                )}
                                {selectedAllowance.hr_remark && (
                                    <div style={{ background: 'var(--bg-light)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 2 }}>HR Remark</div>
                                        <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{selectedAllowance.hr_remark}</div>
                                    </div>
                                )}
                            </div>
                        )}

                        {Array.isArray(selectedAllowance.attachments) && selectedAllowance.attachments.length > 0 && (
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 6 }}>
                                    Attachments ({selectedAllowance.attachments.length})
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                    {selectedAllowance.attachments.map((at, i) => {
                                        const href = typeof at === 'string' ? getServerUrl(at) : '';
                                        return (
                                            <a
                                                key={i}
                                                href={href}
                                                target="_blank"
                                                rel="noreferrer"
                                                style={{
                                                    width: 64,
                                                    height: 64,
                                                    borderRadius: 8,
                                                    overflow: 'hidden',
                                                    border: '1px solid var(--border)',
                                                    display: 'block'
                                                }}
                                            >
                                                <img src={href} alt={`Attachment ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            </a>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {selectedAllowance.created_at && (
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Submitted on {new Date(selectedAllowance.created_at).toLocaleString('en-IN')}
                            </div>
                        )}

                        <div className="form-actions" style={{ marginTop: 4 }}>
                            {['pending_manager', 'pending_hr'].includes(selectedAllowance.status) && (
                                <button
                                    type="button"
                                    className="btn btn-danger"
                                    onClick={() => {
                                        const id = selectedAllowance.id;
                                        setSelectedAllowance(null);
                                        handleCancel(id);
                                    }}
                                >
                                    Cancel Request
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setSelectedAllowance(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default AllowanceHistory;
