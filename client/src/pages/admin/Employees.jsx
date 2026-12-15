import React, { useEffect, useState } from 'react';
import { Plus, Edit, UserX, UserCheck, Trash2, Search, RefreshCw, Users, Building, Filter, ArrowUpDown, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

const DEPTS = ['Developer', 'Trainee', 'Intern', 'Design', 'HR', 'Operations', ''];
const POSITIONS = ['Sr Associate', 'Jr Associative', 'Assocative', 'Developer', 'Trainee', 'Manager', 'Analyst', ''];

const defaultForm = {
    name: '', email: '', password: '', role: 'employee', department: '', position: '', phone: '', phoneSecondary: '', employeeId: '', joiningDate: '',
    salary: { base: 0, allowances: { hra: 0, transport: 0, other: 0 }, deductions: { pf: 0, tax: 0 } },
    isActive: true
};

const Employees = () => {
    const { user } = useAuth(); // To check if current user is Admin or HR
    const [employees, setEmployees] = useState([]);
    const [allEmployees, setAllEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [modal, setModal] = useState({ open: false, mode: 'create', user: null });
    const [form, setForm] = useState(defaultForm);
    const [saving, setSaving] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [activeTab, setActiveTab] = useState('active');
    const [viewMode, setViewMode] = useState('employees');
    const [fromDept, setFromDept] = useState(null);
    const navigate = useNavigate();

    const getDepartmentStats = () => {
        const stats = {};
        employees.forEach(emp => {
            const dept = emp.department || 'Unassigned';
            if (!stats[dept]) {
                stats[dept] = { name: dept, total: 0, active: 0 };
            }
            stats[dept].total += 1;
            if (emp.isActive) {
                stats[dept].active += 1;
            }
        });
        return Object.values(stats);
    };

    const fetchAllEmployees = async () => {
        try {
            const { data } = await api.get('/users');
            setAllEmployees(data.data || []);
        } catch { /* silent */ }
    };

    const fetchEmployees = async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/users', { params: { search } });
            setEmployees(data.data || []);
        } catch { toast.error('Failed to load employees'); }
        finally { setLoading(false); }
    };

    useEffect(() => {
        fetchAllEmployees();
    }, []);

    useEffect(() => {
        const delayDebounce = setTimeout(() => {
            fetchEmployees();
        }, 300);
        return () => clearTimeout(delayDebounce);
    }, [search]);

    const openCreate = () => { setForm(defaultForm); setModal({ open: true, mode: 'create', user: null }); };
    const openEdit = (user) => {
        setForm({ ...defaultForm, ...user, password: '' });
        setModal({ open: true, mode: 'edit', user });
    };
    const closeModal = () => setModal({ open: false, mode: 'create', user: null });

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name.includes('.')) {
            const [field, subfield, subsubfield] = name.split('.');
            setForm(f => {
                const newData = { ...f };
                if (subsubfield) {
                    newData[field][subfield][subsubfield] = parseFloat(value) || 0;
                } else {
                    newData[field][subfield] = parseFloat(value) || 0;
                }
                return newData;
            });
        } else {
            setForm(f => ({ ...f, [name]: value }));
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...form,
                employeeId: form.employeeId?.trim() || null,
            };
            if (modal.mode === 'create') {
                await api.post('/users', payload);
                toast.success('Employee created successfully!');
            } else {
                const { password, ...update } = payload;
                await api.put(`/users/${modal.user.id}`, update);
                if (password) await api.put(`/users/${modal.user.id}/password`, { password });
                toast.success('Employee updated!');
            }
            closeModal();
            fetchEmployees();
            fetchAllEmployees();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Operation failed');
        } finally { setSaving(false); }
    };

    const toggleStatus = async (user) => {
        try {
            if (user.isActive) {
                await api.put(`/users/${user.id}/status`, { isActive: false });
                toast.success(`${user.name} deactivated`);
            } else {
                await api.put(`/users/${user.id}/status`, { isActive: true });
                toast.success(`${user.name} reactivated`);
            }
            fetchEmployees();
            fetchAllEmployees();
        } catch { toast.error('Operation failed'); }
    };

    const handleDelete = (emp) => {
        setDeleteTarget(emp);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await api.delete(`/users/${deleteTarget.id}`);
            toast.success(`${deleteTarget.name} deleted`);
            setDeleteTarget(null);
            fetchEmployees();
            fetchAllEmployees();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to delete employee');
        } finally {
            setDeleting(false);
        }
    };

    const initials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';

    const totalEmployees = allEmployees.length;
    const activeEmployees = allEmployees.filter(e => e.isActive).length;
    const inactiveEmployees = totalEmployees - activeEmployees;
    const activePercentage = totalEmployees > 0 ? ((activeEmployees / totalEmployees) * 100).toFixed(2) : 0;
    const inactivePercentage = totalEmployees > 0 ? ((inactiveEmployees / totalEmployees) * 100).toFixed(2) : 0;
    const departmentsCount = new Set(allEmployees.filter(e => e.department && e.isActive).map(e => e.department)).size;

    return (
        <div className="fade-in">
            <div className="profile-header-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className="profile-header-badge" aria-hidden="true">
                        <Users size={21} />
                    </div>
                    <div>
                        <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                            Employee Management
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                            Manage employee profiles, departments, and onboarding
                        </p>
                    </div>
                </div>
            </div>

            <div className="emp-stat-cards-row" style={{ marginBottom: 24 }}>
                    <div 
                        className="emp-stat-card" 
                        onClick={() => { setViewMode('employees'); setActiveTab('all'); }}
                        style={{
                            cursor: 'pointer',
                            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                            border: (viewMode === 'employees' && activeTab === 'all') ? '2.5px solid var(--primary)' : '2px solid var(--primary)',
                            boxShadow: (viewMode === 'employees' && activeTab === 'all') ? '0 8px 22px rgba(155, 124, 253, 0.24)' : 'var(--shadow-sm)'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = (viewMode === 'employees' && activeTab === 'all') ? '0 8px 22px rgba(155, 124, 253, 0.24)' : 'var(--shadow-sm)'; }}
                    >
                        <div className="emp-stat-icon-wrapper" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
                            <Users size={24} />
                        </div>
                        <div className="emp-stat-content">
                            <div className="emp-stat-title">Total Employees</div>
                            <div className="emp-stat-value">{totalEmployees}</div>
                            <div className="emp-stat-subtitle" style={{ color: 'var(--text-muted)' }}>All Employees</div>
                        </div>
                    </div>
                    <div 
                        className="emp-stat-card" 
                        onClick={() => { setViewMode('employees'); setActiveTab('active'); }}
                        style={{
                            cursor: 'pointer',
                            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                            border: (viewMode === 'employees' && activeTab === 'active') ? '2.5px solid var(--success)' : '2px solid var(--success)',
                            boxShadow: (viewMode === 'employees' && activeTab === 'active') ? '0 8px 22px rgba(16, 185, 129, 0.24)' : 'var(--shadow-sm)'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = (viewMode === 'employees' && activeTab === 'active') ? '0 8px 22px rgba(16, 185, 129, 0.24)' : 'var(--shadow-sm)'; }}
                    >
                        <div className="emp-stat-icon-wrapper" style={{ background: 'var(--success-light)', color: 'var(--success)' }}>
                            <UserCheck size={24} />
                        </div>
                        <div className="emp-stat-content">
                            <div className="emp-stat-title">Active Employees</div>
                            <div className="emp-stat-value">{activeEmployees}</div>
                            <div className="emp-stat-subtitle" style={{ color: 'var(--success)' }}>{activePercentage}% Active</div>
                        </div>
                    </div>
                    <div 
                        className="emp-stat-card" 
                        onClick={() => { setViewMode('employees'); setActiveTab('inactive'); }}
                        style={{
                            cursor: 'pointer',
                            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                            border: (viewMode === 'employees' && activeTab === 'inactive') ? '2.5px solid var(--danger)' : '2px solid var(--danger)',
                            boxShadow: (viewMode === 'employees' && activeTab === 'inactive') ? '0 8px 22px rgba(239, 68, 68, 0.24)' : 'var(--shadow-sm)'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = (viewMode === 'employees' && activeTab === 'inactive') ? '0 8px 22px rgba(239, 68, 68, 0.24)' : 'var(--shadow-sm)'; }}
                    >
                        <div className="emp-stat-icon-wrapper" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                            <UserX size={24} />
                        </div>
                        <div className="emp-stat-content">
                            <div className="emp-stat-title">Inactive Employees</div>
                            <div className="emp-stat-value">{inactiveEmployees}</div>
                            <div className="emp-stat-subtitle" style={{ color: 'var(--danger)' }}>{inactivePercentage}% Inactive</div>
                        </div>
                    </div>
                    <div 
                        className="emp-stat-card" 
                        onClick={() => setViewMode('departments')}
                        style={{
                            cursor: 'pointer',
                            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                            border: viewMode === 'departments' ? '2.5px solid #3B82F6' : '2px solid #3B82F6',
                            boxShadow: viewMode === 'departments' ? '0 8px 22px rgba(59, 130, 246, 0.24)' : 'var(--shadow-sm)'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = viewMode === 'departments' ? '0 8px 22px rgba(59, 130, 246, 0.24)' : 'var(--shadow-sm)'; }}
                    >
                        <div className="emp-stat-icon-wrapper" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3B82F6' }}>
                            <Building size={24} />
                        </div>
                        <div className="emp-stat-content">
                            <div className="emp-stat-title">Departments</div>
                            <div className="emp-stat-value">{departmentsCount}</div>
                            <div className="emp-stat-subtitle" style={{ color: 'var(--text-muted)' }}>Active Departments</div>
                        </div>
                    </div>
                </div>

            <div className="emp-content-card">
                {viewMode === 'employees' ? (
                    <>
                        <div className="emp-filter-row">
                            <div className="directory-search-wrap">
                                <Search size={16} className="directory-search-icon" />
                                <input className="form-control directory-input" placeholder="Search employees..." value={search}
                                    onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && fetchEmployees()} />
                            </div>
                            {fromDept && (
                                <button 
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                        setFromDept(null);
                                        setSearch('');
                                        setViewMode('departments');
                                    }}
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    ← Back to Departments
                                </button>
                            )}
                            <button className="btn btn-primary directory-search-btn" onClick={openCreate}><Plus size={15} /> Add Employee</button>
                        </div>

                        <div className="table-container">
                            <table>
                                <thead>
                                    <tr>
                                        <th>EMPLOYEE</th><th>EMPLOYEE ID</th><th>DEPARTMENT</th>
                                        <th>POSITION</th><th>ROLE</th><th>STATUS</th><th>ACTIONS</th>
                                    </tr>
                                </thead>
                                {(loading || employees.length > 0) && (
                                    <tbody>
                                        {loading ? (
                                            Array(5).fill(0).map((_, i) => (
                                                <tr key={i}>
                                                    {Array(7).fill(0).map((_, j) => (
                                                        <td key={j}><div className="skeleton skeleton-text" style={{ width: j === 0 ? '160px' : '80px' }} /></td>
                                                    ))}
                                                </tr>
                                            ))
                                        ) : (
                                            employees.filter(emp => activeTab === 'all' ? true : (activeTab === 'active' ? emp.isActive : !emp.isActive)).sort((a, b) => {
                                                if (a.isActive !== b.isActive) return (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0);
                                                const roleOrder = { 'admin': 1, 'hr': 2, 'employee': 3 };
                                                const weightA = roleOrder[a.role?.toLowerCase()] || 4;
                                                const weightB = roleOrder[b.role?.toLowerCase()] || 4;
                                                if (weightA !== weightB) return weightA - weightB;
                                                return a.name.localeCompare(b.name);
                                            }).map(emp => (
                                                <tr key={emp.id} style={{ borderBottom: '1px dashed var(--border)', background: emp.isActive ? 'transparent' : 'var(--bg-light)', opacity: emp.isActive ? 1 : 0.6 }}>
                                                    <td>
                                                        <div 
                                                            className="table-avatar" 
                                                            onClick={() => navigate(`/admin/employees/${emp.id}`)}
                                                            style={{ cursor: 'pointer' }}
                                                            title="View Profile"
                                                        >
                                                            {emp.avatar ? (
                                                                <img src={emp.avatar} alt="Avatar" className="table-avatar-img" style={{ objectFit: 'cover' }} />
                                                            ) : (
                                                                <div className="table-avatar-img">{initials(emp.name)}</div>
                                                            )}
                                                            <div style={{ position: 'absolute', bottom: -2, right: -2, width: 10, height: 10, borderRadius: '50%', background: emp.isActive ? 'var(--success)' : 'var(--text-muted)', border: '2px solid var(--bg-white)' }} />
                                                            <div style={{ marginLeft: '12px' }}>
                                                                <div style={{ fontWeight: 700, color: 'var(--text-primary)', transition: 'color 0.2s', fontSize: '14px' }} 
                                                                     onMouseEnter={(e) => e.target.style.color = 'var(--primary)'}
                                                                     onMouseLeave={(e) => e.target.style.color = 'var(--text-primary)'}>
                                                                    {emp.name}
                                                                </div>
                                                                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{emp.email}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                                                        {emp.employeeId ? <span className="bio-id-pill">{emp.employeeId}</span> : '—'}
                                                    </td>
                                                    <td>{emp.department || '—'}</td>
                                                    <td>{emp.position || '—'}</td>
                                                    <td>
                                                        <span className={`badge ${emp.role === 'admin' ? 'badge-on-leave' : emp.role === 'hr' ? 'badge-pending' : 'badge-present'}`}>
                                                             {emp.role?.toUpperCase() || 'USER'}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="badge" style={{ background: emp.isActive ? 'var(--success-light)' : 'var(--danger-light)', color: emp.isActive ? 'var(--success)' : 'var(--danger)', border: 'none', fontWeight: 700, padding: '4px 10px' }}>
                                                            <span className="badge-dot" style={{ background: emp.isActive ? 'var(--success)' : 'var(--danger)' }} /> {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                                            {/* Only show edit/actions if authorized (Admin on anyone, HR on employees) */}
                                                            {(user?.role === 'admin' || (user?.role === 'hr' && emp.role === 'employee')) ? (
                                                                <>
                                                                    <button className="btn-icon-circle view" onClick={() => navigate(`/admin/employees/${emp.id}`)} title="View"><Eye size={14} strokeWidth={2.5} /></button>
                                                                    <button className="btn-icon-circle edit" onClick={() => openEdit(emp)} title="Edit"><Edit size={14} strokeWidth={2.5} /></button>
                                                                    <button
                                                                        className={`btn-icon-circle ${emp.isActive ? 'danger' : 'view'}`}
                                                                        onClick={() => toggleStatus(emp)}
                                                                        title={emp.isActive ? 'Deactivate' : 'Reactivate'}
                                                                    >
                                                                        {emp.isActive ? <UserX size={14} strokeWidth={2.5} /> : <UserCheck size={14} strokeWidth={2.5} />}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="btn-icon-circle danger"
                                                                        onClick={() => handleDelete(emp)}
                                                                        disabled={emp.id === user?.id}
                                                                        title={emp.id === user?.id ? 'You cannot delete your own account' : 'Delete Permanently'}
                                                                        aria-label={emp.id === user?.id ? 'Current account cannot be deleted' : `Delete ${emp.name}`}
                                                                    >
                                                                        <Trash2 size={14} strokeWidth={2.5} />
                                                                    </button>
                                                                </>
                                                            ) : (
                                                                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Locked</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                )}
                            </table>
                        </div>
                    </>
                ) : (
                    <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>Departments Directory</h3>
                            <button className="btn btn-secondary btn-sm" onClick={() => setViewMode('employees')}>Back to Employees</button>
                        </div>
                        <div className="table-container">
                            <table>
                                <thead>
                                    <tr>
                                        <th>DEPARTMENT</th>
                                        <th>TOTAL EMPLOYEES</th>
                                        <th>ACTIVE EMPLOYEES</th>
                                        <th>ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {getDepartmentStats().map((dept) => (
                                        <tr key={dept.name}>
                                            <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{dept.name}</td>
                                            <td style={{ color: 'var(--text-secondary)' }}>{dept.total}</td>
                                            <td style={{ color: 'var(--success)', fontWeight: 600 }}>{dept.active}</td>
                                            <td>
                                                <button 
                                                    className="btn btn-primary btn-sm"
                                                    onClick={() => {
                                                        setFromDept(dept.name);
                                                        setViewMode('employees');
                                                        setActiveTab('all');
                                                        setSearch(dept.name);
                                                    }}
                                                    style={{ padding: '4px 10px', fontSize: '12px' }}
                                                >
                                                    View Employees
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
                {viewMode === 'employees' && !loading && employees.filter(emp => activeTab === 'all' ? true : (activeTab === 'active' ? emp.isActive : !emp.isActive)).length === 0 && (
                    <div className="empty-state">
                        <div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><Users size={48} /></div>
                        <h3>No {activeTab} employees found</h3>
                    </div>
                )}
            </div>

            {/* Create/Edit Modal */}
            <Modal isOpen={modal.open} onClose={closeModal} title={modal.mode === 'create' ? 'Add New Employee' : 'Edit Employee'} size="lg">
                <form onSubmit={handleSave}>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Full Name</label>
                            <input name="name" className="form-control" value={form.name} onChange={handleChange} placeholder="John Doe" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label required">Email</label>
                            <input name="email" type="email" className="form-control" value={form.email} onChange={handleChange} placeholder="john@company.com" required />
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Password{modal.mode === 'edit' && ' (leave blank to keep)'}</label>
                            <input name="password" type="password" className="form-control" value={form.password} onChange={handleChange} placeholder="Min. 6 characters" required={modal.mode === 'create'} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Employee ID</label>
                            <input name="employeeId" className="form-control" value={form.employeeId} onChange={handleChange} placeholder="EMP003" />
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Department</label>
                            <select name="department" className="form-control" value={form.department} onChange={handleChange}>
                                <option value="">Select Department</option>
                                {DEPTS.filter(Boolean).map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Position</label>
                            <select name="position" className="form-control" value={form.position} onChange={handleChange}>
                                <option value="">Select Position</option>
                                {POSITIONS.filter(Boolean).map(p => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Role</label>
                            <select name="role" className="form-control" value={form.role} onChange={handleChange} disabled={user?.role === 'hr'}>
                                <option value="employee">Employee</option>
                                <option value="hr">HR Portal</option>
                                <option value="admin">Admin</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Primary Phone</label>
                            <input name="phone" className="form-control" value={form.phone} onChange={handleChange} placeholder="+91 9876543210" />
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Secondary Phone</label>
                            <input name="phoneSecondary" className="form-control" value={form.phoneSecondary || ''} onChange={handleChange} placeholder="+91 9876543211" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Joining Date</label>
                            <input name="joiningDate" type="date" className="form-control" value={form.joiningDate?.slice?.(0, 10) || ''} onChange={handleChange} />
                        </div>
                    </div>

                    <div className="divider" style={{ margin: '24px 0' }} />
                    <h3 style={{ fontSize: '1rem', marginBottom: '16px', color: 'var(--primary)' }}>Salary Configuration</h3>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Base Salary</label>
                            <input name="salary.base" type="number" className="form-control" value={form.salary.base} onChange={handleChange} placeholder="0" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">HRA Allowance</label>
                            <input name="salary.allowances.hra" type="number" className="form-control" value={form.salary.allowances.hra} onChange={handleChange} placeholder="0" />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Transport Allowance</label>
                            <input name="salary.allowances.transport" type="number" className="form-control" value={form.salary.allowances.transport} onChange={handleChange} placeholder="0" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Food Allowance</label>
                            <input name="salary.allowances.other" type="number" className="form-control" value={form.salary.allowances.other} onChange={handleChange} placeholder="0" />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">PF Deduction</label>
                            <input name="salary.deductions.pf" type="number" className="form-control" value={form.salary.deductions.pf} onChange={handleChange} placeholder="0" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Tax Deduction</label>
                            <input name="salary.deductions.tax" type="number" className="form-control" value={form.salary.deductions.tax} onChange={handleChange} placeholder="0" />
                        </div>
                    </div>
                    <div className="form-actions">
                        <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>
                            {saving ? 'Saving...' : (modal.mode === 'create' ? 'Create Employee' : 'Save Changes')}
                        </button>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                title="Delete Employee"
                subjectName={deleteTarget?.name}
                subjectDetail={deleteTarget?.email}
                message="Permanently delete this employee? This action cannot be undone."
                confirmText="Delete Employee"
                loading={deleting}
            />
        </div>
    );
};

export default Employees;
