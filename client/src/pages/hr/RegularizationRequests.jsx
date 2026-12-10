import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import toast from 'react-hot-toast';
import { Calendar, Check, X } from 'lucide-react';

const RegularizationRequests = () => {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    
    // Status filter
    const [filterStatus, setFilterStatus] = useState('all');

    useEffect(() => {
        fetchRequests();
    }, [filterStatus]);

    const fetchRequests = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/regularization?status=${filterStatus}`);
            if (res.data.status || res.data.success) {
                setRequests(res.data.data);
            }
        } catch (error) {
            toast.error('Failed to fetch requests');
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async (id, status) => {
        try {
            const remark = window.prompt(`Enter remark for this ${status} action (optional):`);
            if (remark === null) return; // Cancelled
            
            const res = await api.put(`/regularization/${id}`, { status, hr_remark: remark });
            if (res.data.status || res.data.success) {
                toast.success(`Request ${status} successfully`);
                fetchRequests();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update request');
        }
    };

    const getStatusBadge = (status) => {
        const styles = {
            pending: 'badge-pending',
            approved: 'badge-approved',
            rejected: 'badge-rejected',
            cancelled: 'badge-cancelled'
        };
        const defaultStyle = 'badge-pending';
        return (
            <span className={`badge ${styles[status] || defaultStyle}`}>
                <span className="badge-dot" />
                {status.charAt(0).toUpperCase() + status.slice(1)}
            </span>
        );
    };

    const filters = ['all', 'pending', 'approved', 'rejected'];
    
    const STATUS_META = {
        all: { label: 'All', color: 'var(--primary)' },
        pending: { label: 'Pending', color: 'var(--warning)' },
        approved: { label: 'Approved', color: 'var(--success)' },
        rejected: { label: 'Rejected', color: 'var(--danger)' }
    };

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <Calendar size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Attendance Regularization Requests
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Review and manage employee regularization requests.
                        </p>
                    </div>
                </div>
            </div>

            <div className="card att-logs-card att-records-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                    className="leave-filter-bar"
                    style={{
                        marginBottom: 0,
                        padding: '12px 16px',
                        border: 'none',
                        borderBottom: '1px solid var(--border-subtle)',
                        borderRadius: 0,
                        boxShadow: 'none',
                        background: 'transparent',
                    }}
                >
                    {filters.map(f => {
                        const meta = STATUS_META[f];
                        const isActive = filterStatus === f;
                        return (
                            <button
                                key={f}
                                type="button"
                                onClick={() => setFilterStatus(f)}
                                className={`btn btn-sm leave-filter-btn ${isActive ? 'active' : ''}`}
                                style={{
                                    background: isActive ? meta.color : 'transparent',
                                    color: isActive ? '#fff' : 'var(--text-secondary)',
                                    border: `1.5px solid ${isActive ? meta.color : 'transparent'}`,
                                    fontWeight: isActive ? 700 : 600,
                                    transition: 'all 0.2s',
                                }}
                            >
                                {meta.label}
                            </button>
                        );
                    })}
                </div>

                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Employee</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Date</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Requested In</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Requested Out</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Reason</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Status</th>
                                <th style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="flex justify-center items-center h-64">
                                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                                        </div>
                                    </td>
                                </tr>
                            ) : requests.length === 0 ? (
                                Array.from({ length: 10 }).map((_, rowIndex) => (
                                    <tr key={`empty-${rowIndex}`}>
                                        {Array.from({ length: 7 }).map((_, colIndex) => (
                                            <td key={colIndex} style={{ height: '48px', border: '1px solid var(--border-light)' }}>&nbsp;</td>
                                        ))}
                                    </tr>
                                ))
                            ) : (
                                requests.map((request, idx) => (
                                    <tr key={request.id} className="att-log-row" style={{ animationDelay: `${Math.min(idx * 0.035, 0.35)}s` }}>
                                        <td>
                                            <div className="table-avatar">
                                                <div className="table-avatar-img att-avatar-pop" style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-dark)', fontWeight: 'bold', fontSize: '12px', flexShrink: 0, overflow: 'hidden' }}>
                                                    {request.employee?.avatar ? (
                                                        <img src={request.employee.avatar} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        request.employee?.name?.charAt(0) || 'U'
                                                    )}
                                                </div>
                                                <div>
                                                    <div style={{ fontWeight: 600, color: 'var(--primary)' }}>{request.employee?.name || 'Unknown'}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{request.employee?.department || ''}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            {new Date(request.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                        </td>
                                        <td>
                                            {request.check_in_time ? new Date(request.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                                        </td>
                                        <td>
                                            {request.check_out_time ? new Date(request.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                                        </td>
                                        <td title={request.reason}>
                                            <div style={{ maxWidth: '150px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {request.reason}
                                            </div>
                                        </td>
                                        <td>
                                            {getStatusBadge(request.status)}
                                        </td>
                                        <td>
                                            {request.status === 'pending' && (
                                                <div className="reg-action-group">
                                                    <button
                                                        type="button"
                                                        className="reg-action-btn reg-action-approve"
                                                        onClick={() => handleAction(request.id, 'approved')}
                                                        title="Approve"
                                                        aria-label="Approve request"
                                                    >
                                                        <Check size={17} strokeWidth={2.5} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="reg-action-btn reg-action-reject"
                                                        onClick={() => handleAction(request.id, 'rejected')}
                                                        title="Reject"
                                                        aria-label="Reject request"
                                                    >
                                                        <X size={17} strokeWidth={2.5} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default RegularizationRequests;
