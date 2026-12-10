import React, { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Pin, Megaphone, Calendar, Search } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import { getDistinctPostEmoji } from '../../utils/announcementEmoji';

const TYPE_META = {
    announcement: { label: 'Announcement', emoji: '📢', color: '#4F9CF9' },
    event: { label: 'Event', emoji: '🎉', color: '#8B5CF6' },
    birthday: { label: 'Birthday', emoji: '🎂', color: '#EC4899' },
    anniversary: { label: 'Anniversary', emoji: '🏆', color: '#F59E0B' },
    policy: { label: 'Policy', emoji: '📋', color: '#10B981' },
    alert: { label: 'Alert', emoji: '🚨', color: '#EF4444' }
};

const defaultForm = { title: '', content: '', type: 'announcement', audience: 'all', pinned: false };

const Announcements = () => {
    const { user } = useAuth();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState({ open: false, mode: 'create', item: null });
    const [form, setForm] = useState(defaultForm);
    const [saving, setSaving] = useState(false);
    const [filterType, setFilterType] = useState('');
    const [search, setSearch] = useState('');

    const fetchAnnouncements = async () => {
        setLoading(true);
        try {
            const params = {};
            if (filterType) params.type = filterType;
            const { data } = await api.get('/announcements', { params });
            setItems(Array.isArray(data.data?.announcements) ? data.data.announcements : []);
        } catch { toast.error('Failed to load announcements'); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchAnnouncements(); }, []);
    useEffect(() => { fetchAnnouncements(); }, [filterType]);

    const openCreate = () => { setForm(defaultForm); setModal({ open: true, mode: 'create', item: null }); };
    const openEdit = (item) => {
        setForm({ title: item.title, content: item.content, type: item.type, audience: item.audience, pinned: item.pinned });
        setModal({ open: true, mode: 'edit', item });
    };
    const closeModal = () => setModal({ open: false, mode: 'create', item: null });

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.title || !form.content) { toast.error('Title and content are required'); return; }
        setSaving(true);
        try {
            if (modal.mode === 'create') {
                await api.post('/announcements', form);
                toast.success('Announcement posted!');
            } else {
                await api.put(`/announcements/${modal.item.id}`, form);
                toast.success('Updated!');
            }
            closeModal(); fetchAnnouncements();
        } catch (err) { toast.error(err.response?.data?.message || 'Operation failed'); }
        finally { setSaving(false); }
    };

    const handleDelete = async (id) => {
        if (!confirm('Delete this announcement?')) return;
        try { await api.delete(`/announcements/${id}`); toast.success('Deleted'); fetchAnnouncements(); }
        catch { toast.error('Failed to delete'); }
    };

    const togglePin = async (item) => {
        try {
            await api.put(`/announcements/${item.id}`, { ...item, pinned: !item.pinned, postedBy: item.postedBy?.id });
            fetchAnnouncements();
        } catch { toast.error('Failed to update'); }
    };

    const filtered = items.filter(a => {
        if (!search) return true;
        const q = search.toLowerCase();
        return a.title?.toLowerCase().includes(q) || a.content?.toLowerCase().includes(q);
    });

    return (
        <div className="fade-in">
            <div className="emp-summary-card emp-unified-hero-card lh-unified-card">
                <div className="profile-header-card ts-hero-header-inline lh-header-inline">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div className="profile-header-badge" aria-hidden="true">
                            <Megaphone size={21} />
                        </div>
                        <div>
                            <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                                Announcements & Bulletin Board
                            </h1>
                            <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                                Post company-wide announcements, events, and communications
                            </p>
                        </div>
                    </div>
                </div>

                <div className="directory-toolbar">
                    <div className="directory-search-wrap">
                        <Search size={16} className="directory-search-icon" />
                        <input
                            className="form-control directory-input"
                            placeholder="Search announcements..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    <select className="form-control directory-select" value={filterType} onChange={e => setFilterType(e.target.value)}>
                        <option value="">All Types</option>
                        {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
                    </select>
                    <button type="button" className="btn btn-primary directory-search-btn" onClick={openCreate}>
                        <Plus size={15} /> New Post
                    </button>
                </div>

                <div className="social-feed-body">
                    {loading ? (
                        <div className="social-feed-list">
                            {Array(4).fill(0).map((_, i) => <div key={i} className="skeleton" style={{ height: 104, borderRadius: 14 }} />)}
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="empty-state" style={{ padding: '48px 20px' }}>
                            <div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}><Megaphone size={48} /></div>
                            <h3>No announcements yet</h3>
                            <p>Post your first company announcement</p>
                        </div>
                    ) : (
                        <div className="social-feed-list">
                            {/* Pinned first */}
                            {(() => {
                                const usedEmojis = new Set();
                                return filtered.filter(a => a.pinned).concat(filtered.filter(a => !a.pinned)).map((item, idx) => {
                                    const meta = TYPE_META[item.type] || TYPE_META.announcement;
                                    const emoji = getDistinctPostEmoji(item, idx, usedEmojis);
                                    return (
                                        <div
                                            key={item.id}
                                            className="social-feed-item"
                                            style={{
                                                '--feed-accent': meta.color,
                                                animationDelay: `${idx * 0.04}s`,
                                                borderColor: item.pinned ? meta.color : undefined,
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                                                <div style={{ width: 44, height: 44, borderRadius: 12, background: `${meta.color}15`, border: `1px solid ${meta.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0, animation: 'meetingBadgeFloat 3.4s ease-in-out infinite' }}>{emoji}</div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                                                    {item.pinned && <Pin size={13} color={meta.color} style={{ flexShrink: 0 }} />}
                                                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', flex: 1 }}>{item.title}</h3>
                                                    <span style={{ fontSize: 11, background: `${meta.color}20`, color: meta.color, padding: '2px 8px', borderRadius: 6, fontWeight: 600, flexShrink: 0 }}>{meta.label}</span>
                                                </div>
                                                <p style={{ margin: '4px 0 8px', color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6 }}>{item.content}</p>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, color: 'var(--text-muted)' }}>
                                                    <span>{item.postedBy?.name || 'HR'}</span>
                                                    <span>Audience: {item.audience}</span>
                                                    <span>{new Date(item.createdAt).toLocaleDateString('en-IN')}</span>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexDirection: 'column', alignItems: 'flex-end' }}>
                                                <button className="btn btn-secondary btn-sm btn-icon" onClick={() => togglePin(item)} title={item.pinned ? 'Unpin' : 'Pin'} style={{ color: item.pinned ? meta.color : undefined }}>
                                                    <Pin size={14} />
                                                </button>
                                                <button className="btn btn-secondary btn-sm btn-icon" onClick={() => openEdit(item)} title="Edit"><Edit size={14} /></button>
                                                <button className="btn btn-danger btn-sm btn-icon" onClick={() => handleDelete(item.id)} title="Delete"><Trash2 size={14} /></button>
                                            </div>
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    )}
                </div>
            </div>

            <Modal isOpen={modal.open} onClose={closeModal} title={modal.mode === 'create' ? 'New Announcement' : 'Edit Announcement'} size="lg">
                <form onSubmit={handleSave}>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label required">Type</label>
                            <select className="form-control" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                                {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Audience</label>
                            <select className="form-control" value={form.audience} onChange={e => setForm(f => ({ ...f, audience: e.target.value }))}>
                                <option value="all">All</option>
                                <option value="employee">Employees Only</option>
                                <option value="hr">HR Only</option>
                            </select>
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label required">Title</label>
                        <input className="form-control" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Announcement title..." required />
                    </div>
                    <div className="form-group">
                        <label className="form-label required">Content</label>
                        <textarea className="form-control" rows={5} value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))} placeholder="Write your announcement..." required />
                    </div>
                    <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <input type="checkbox" id="pinnedChk" checked={form.pinned} onChange={e => setForm(f => ({ ...f, pinned: e.target.checked }))} style={{ width: 16, height: 16 }} />
                        <label htmlFor="pinnedChk" style={{ margin: 0, cursor: 'pointer', fontSize: 14, color: 'var(--text-secondary)' }}> Pin this announcement to top</label>
                    </div>
                    <div className="form-actions">
                        <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Posting...' : modal.mode === 'create' ? 'Post Announcement' : 'Save Changes'}</button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default Announcements;
