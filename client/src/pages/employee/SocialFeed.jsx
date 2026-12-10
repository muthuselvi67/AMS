import React, { useEffect, useState } from 'react';
import { Pin, Newspaper } from 'lucide-react';
import api from '../../api/axios';
import toast from 'react-hot-toast';
import { getDistinctPostEmoji } from '../../utils/announcementEmoji';

const TYPE_META = {
    announcement: { label: 'Announcement', emoji: '📢', color: '#4F9CF9', rgba: 'rgba(79, 156, 249, 0.15)' },
    event:        { label: 'Event',         emoji: '🎉', color: '#8B5CF6', rgba: 'rgba(139, 92, 246, 0.15)' },
    birthday:     { label: 'Birthday',      emoji: '🎂', color: '#EC4899', rgba: 'rgba(236, 72, 153, 0.15)' },
    anniversary:  { label: 'Anniversary',   emoji: '🏆', color: '#F59E0B', rgba: 'rgba(245, 158, 11, 0.15)'  },
    policy:       { label: 'Policy',        emoji: '📋', color: '#10B981', rgba: 'rgba(16, 185, 129, 0.15)' },
    alert:        { label: 'Alert',         emoji: '🚨', color: '#EF4444', rgba: 'rgba(239, 68, 68, 0.15)'  },
};

const SocialFeed = () => {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState('');

    const fetchFeed = async () => {
        setLoading(true);
        try {
            const params = {};
            if (filterType) params.type = filterType;
            const { data } = await api.get('/announcements', { params });
            setItems(Array.isArray(data.data?.announcements) ? data.data.announcements : []);
        } catch { toast.error('Failed to load feed'); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchFeed(); }, [filterType]);

    // Group pinned at top, then by date
    const pinned = items.filter(a => a.pinned);
    const rest   = items.filter(a => !a.pinned);
    const all    = [...pinned, ...rest];

    return (
        <div className="fade-in">
            <div className="emp-summary-card emp-unified-hero-card social-feed-unified-card">
                <div className="profile-header-card ts-hero-header-inline">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div className="profile-header-badge" aria-hidden="true">
                            <Newspaper size={21} />
                        </div>
                        <div>
                            <h1 className="meeting-header-title" style={{ fontSize: 24, fontWeight: 800, margin: 0, letterSpacing: '-0.4px' }}>
                                Company Feed
                            </h1>
                            <p style={{ color: 'var(--text-secondary)', margin: '3px 0 0', fontSize: 13.5, fontWeight: 600 }}>
                                Stay updated with company news, events, and celebrations
                            </p>
                        </div>
                    </div>
                </div>

                {/* Type filter pills */}
                <div className="leave-filter-bar social-feed-filter-bar">
                    <button
                        className={`btn btn-sm leave-filter-btn ${filterType === '' ? 'active' : ''}`}
                        onClick={() => setFilterType('')}
                        style={{
                            background: filterType === '' ? 'var(--primary)' : 'transparent',
                            color: filterType === '' ? '#fff' : 'var(--text-secondary)',
                            border: `1.5px solid ${filterType === '' ? 'var(--primary)' : 'transparent'}`,
                            fontWeight: filterType === '' ? 700 : 600,
                            transition: 'all 0.2s',
                        }}
                    >All</button>
                    {Object.entries(TYPE_META).map(([k, v]) => {
                        const isActive = filterType === k;
                        return (
                            <button
                                key={k}
                                className={`btn btn-sm leave-filter-btn ${isActive ? 'active' : ''}`}
                                onClick={() => setFilterType(filterType === k ? '' : k)}
                                style={{
                                    background: isActive ? v.color : 'transparent',
                                    color: isActive ? '#fff' : 'var(--text-secondary)',
                                    border: `1.5px solid ${isActive ? v.color : 'transparent'}`,
                                    fontWeight: isActive ? 700 : 600,
                                    transition: 'all 0.2s',
                                }}
                            >
                                {v.emoji} {v.label}
                            </button>
                        );
                    })}
                </div>

                {/* Unified Feed Body */}
                <div className="social-feed-body">
                    {loading ? (
                        <div className="social-feed-list">
                            {Array(5).fill(0).map((_, i) => (
                                <div key={i} className="skeleton" style={{ height: 104, borderRadius: 14 }} />
                            ))}
                        </div>
                    ) : all.length === 0 ? (
                        <div className="empty-state" style={{ padding: '56px 20px' }}>
                            <div className="empty-state-icon" style={{ color: 'var(--text-muted)' }}>
                                <Newspaper size={48} />
                            </div>
                            <h3>No posts yet</h3>
                            <p>Company announcements will appear here</p>
                        </div>
                    ) : (
                        <div className="social-feed-list">
                            {(() => {
                                const usedEmojis = new Set();
                                return all.map((item, idx) => {
                                    const meta = TYPE_META[item.type] || TYPE_META.announcement;
                                    const postEmoji = getDistinctPostEmoji(item, idx, usedEmojis);
                                    return (
                                        <div
                                            key={item.id}
                                            className={`social-feed-item${item.pinned ? ' is-pinned' : ''}`}
                                            style={{
                                                '--feed-accent': meta.color,
                                                background: item.pinned ? `linear-gradient(135deg, ${meta.rgba}, transparent 60%)` : undefined,
                                                animationDelay: `${idx * 55}ms`,
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                                                <div style={{ fontSize: 28, lineHeight: 1, flexShrink: 0 }}>
                                                    {postEmoji}
                                                </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                                                    {item.pinned && <Pin size={13} color={meta.color} />}
                                                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, flex: 1, color: 'var(--text-primary)' }}>
                                                        {item.title}
                                                    </h3>
                                                    <span style={{
                                                        fontSize: 11,
                                                        background: meta.rgba,
                                                        color: meta.color,
                                                        padding: '3px 10px',
                                                        borderRadius: 6,
                                                        fontWeight: 700,
                                                        flexShrink: 0,
                                                        border: `1px solid ${meta.color}55`,
                                                    }}>
                                                        {meta.emoji} {meta.label}
                                                    </span>
                                                </div>
                                                <p style={{ margin: '0 0 10px', color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
                                                    {item.content}
                                                </p>
                                                <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--text-muted)' }}>
                                                    <span>Posted by {item.postedBy?.name || 'HR'}</span>
                                                    <span>·</span>
                                                    <span>{new Date(item.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                                </div>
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
        </div>
    );
};

export default SocialFeed;
