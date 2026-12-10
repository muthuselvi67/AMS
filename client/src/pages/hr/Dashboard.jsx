import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Users, Calendar, Home, BarChart2, Clock, Hourglass, MapPin, UserCheck, LogIn, CheckCircle, TrendingUp, Gift, Newspaper, Search, Plus } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, PieChart as RPieChart, Pie, Cell } from 'recharts';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import DashboardCalendar from '../../components/ui/DashboardCalendar';
import SelfieCapture from '../../components/ui/SelfieCapture';
import { getDistinctPostEmoji } from '../../utils/announcementEmoji';

const HRDashboard = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [allAttendance, setAllAttendance] = useState([]);
    const [allLeaves, setAllLeaves] = useState([]);
    const [activeTab, setActiveTab] = useState('Week'); // Week, Month, Year
    const [announcements, setAnnouncements] = useState([]);

    const [todayRecord, setTodayRecord] = useState(null);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [showCheckInModal, setShowCheckInModal] = useState(false);
    const [showSelfieModal, setShowSelfieModal] = useState(false);
    const [pendingCheckInCoords, setPendingCheckInCoords] = useState(null);
    const [searchAnn, setSearchAnn] = useState('');
    const [filterAnn, setFilterAnn] = useState('');

    useEffect(() => {
        const fetchAll = async () => {
            try {
                const [leavesRes, attsRes, todayAttRes, annRes] = await Promise.all([
                    api.get('/leaves'),
                    api.get('/attendance'),
                    api.get('/attendance/today').catch(() => ({ data: { data: { attendance: null } } })),
                    api.get('/announcements').catch(() => ({ data: { data: { announcements: [] } } }))
                ]);
                const leaves = leavesRes.data.data?.leaves || leavesRes.data.data || [];
                setAllLeaves(leaves);
                const att = attsRes.data.data || attsRes.data || [];
                setAllAttendance(Array.isArray(att) ? att : []);
                setTodayRecord(todayAttRes.data.data?.attendance || null);
                const anns = annRes.data.data?.announcements || [];
                setAnnouncements(Array.isArray(anns) ? anns : []);
            } catch (err) {
                console.error('Dashboard fetch error:', err);
            }
        };
        fetchAll();
    }, []);

    // Live clock ticker
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const handleQuickAttendance = async () => {
        const prefix = user?.role?.toLowerCase() === 'employee' ? '/employee' : `/${user?.role?.toLowerCase()}`;
        if (todayRecord?.checkIn?.time && !todayRecord?.checkOut?.time) {
            setShowCheckInModal(true);
        } else if (!todayRecord?.checkIn?.time) {
            if (currentTime.getHours() >= 10) {
                navigate(`${prefix}/my-regularization`);
            } else {
                setShowCheckInModal(true);
            }
        }
    };

    const confirmCheckIn = (officeName) => {
        let coords;
        if (officeName === 'Work From Home') {
            coords = { work_from_home: 1, latitude: 0, longitude: 0, address: 'Work From Home' };
        } else {
            coords = officeName === 'Hicas' 
                ? { latitude: 11.0126179, longitude: 76.9905965, address: 'Hicas' }
                : { latitude: 10.9984474, longitude: 76.9914006, address: 'LearnLike' };
        }
            
        setPendingCheckInCoords(coords);
        setShowCheckInModal(false);
        setShowSelfieModal(true);
    };

    const handleSelfieConfirm = async (selfieBase64) => {
        if (!pendingCheckInCoords) return;
        const payload = { ...pendingCheckInCoords, photo: selfieBase64 };
        try {
            const endpoint = todayRecord?.checkIn?.time ? '/attendance/checkout' : '/attendance/checkin';
            await api.post(endpoint, payload);
            const attsRes = await api.get('/attendance');
            const att = attsRes.data.data || attsRes.data || [];
            const localToday = new Date();
            const y = localToday.getFullYear();
            const m = String(localToday.getMonth() + 1).padStart(2, '0');
            const d = String(localToday.getDate()).padStart(2, '0');
            const todayStr = `${y}-${m}-${d}`;
            setTodayRecord(att.find(a => a.date === todayStr) || null);
            setShowSelfieModal(false);
            setPendingCheckInCoords(null);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to submit attendance');
        }
    };

    const confirmCheckOut = async () => {
        try {
            await api.post('/attendance/checkout', { latitude: 10.9984474, longitude: 76.9914006, address: 'LearnLike' });
            const res = await api.get('/attendance/today').catch(() => ({ data: { data: { attendance: null } } }));
            setTodayRecord(res.data.data?.attendance || null);
            setShowCheckoutModal(false);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to check out');
        }
    };



    // Timezone-safe local today date string (YYYY-MM-DD)
    const localToday = new Date();
    const y = localToday.getFullYear();
    const m = String(localToday.getMonth() + 1).padStart(2, '0');
    const d = String(localToday.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;

    const presentToday = allAttendance.filter(a => a.date === todayStr && !a.work_from_home);
    const wfhToday = allAttendance.filter(a => a.date === todayStr && !!a.work_from_home);

    const leavesToday = allLeaves.filter(l => {
        if (l.status !== 'approved') return false;
        const start = l.startDate || l.start_date;
        const end = l.endDate || l.end_date;
        return start <= todayStr && end >= todayStr;
    });

    // Compute stats helper
    const getStatsForDate = (dateStr) => {
        const atts = allAttendance.filter(a => a.date === dateStr);
        const present = atts.filter(a => !a.work_from_home && a.status !== 'on-leave').length;
        const wfh = atts.filter(a => !!a.work_from_home && a.status !== 'on-leave').length;

        const leaves = allLeaves.filter(l => {
            if (l.status !== 'approved') return false;
            const start = l.startDate || l.start_date;
            const end = l.endDate || l.end_date;
            return start <= dateStr && end >= dateStr;
        }).length;

        return { present, wfh, leaves };
    };

    // 1. Week View (Last 7 days)
    const getWeekData = () => {
        const data = [];
        for (let i = 6; i >= 0; i--) {
            const temp = new Date();
            temp.setDate(temp.getDate() - i);
            const curY = temp.getFullYear();
            const curM = String(temp.getMonth() + 1).padStart(2, '0');
            const curD = String(temp.getDate()).padStart(2, '0');
            const dateStr = `${curY}-${curM}-${curD}`;

            const label = temp.toLocaleDateString([], { weekday: 'short', day: 'numeric' });
            const stats = getStatsForDate(dateStr);
            data.push({
                name: label,
                Present: stats.present,
                WFH: stats.wfh,
                Leave: stats.leaves
            });
        }
        return data;
    };

    // 2. Month View (Last 4 weeks)
    const getMonthData = () => {
        const data = [];
        for (let i = 3; i >= 0; i--) {
            const start = new Date();
            start.setDate(start.getDate() - (i * 7 + 6));

            let totalPresent = 0;
            let totalWFH = 0;
            let totalLeaves = 0;

            for (let j = 0; j < 7; j++) {
                const cur = new Date(start);
                cur.setDate(cur.getDate() + j);
                const curY = cur.getFullYear();
                const curM = String(cur.getMonth() + 1).padStart(2, '0');
                const curD = String(cur.getDate()).padStart(2, '0');
                const dateStr = `${curY}-${curM}-${curD}`;

                const stats = getStatsForDate(dateStr);
                totalPresent += stats.present;
                totalWFH += stats.wfh;
                totalLeaves += stats.leaves;
            }

            const label = `Week -${i}`;
            data.push({
                name: i === 0 ? 'This Wk' : label,
                Present: totalPresent,
                WFH: totalWFH,
                Leave: totalLeaves
            });
        }
        return data;
    };

    // 3. Year View (Last 12 months)
    const getYearData = () => {
        const data = [];
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const now = new Date();

        for (let i = 11; i >= 0; i--) {
            const temp = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const year = temp.getFullYear();
            const month = temp.getMonth();

            let totalPresent = 0;
            let totalWFH = 0;
            let totalLeaves = 0;

            const daysInMonth = new Date(year, month + 1, 0).getDate();
            for (let day = 1; day <= daysInMonth; day++) {
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const stats = getStatsForDate(dateStr);
                totalPresent += stats.present;
                totalWFH += stats.wfh;
                totalLeaves += stats.leaves;
            }

            data.push({
                name: `${monthNames[month]}`,
                Present: totalPresent,
                WFH: totalWFH,
                Leave: totalLeaves
            });
        }
        return data;
    };

    const getChartData = () => {
        if (activeTab === 'Week') return getWeekData();
        if (activeTab === 'Month') return getMonthData();
        return getYearData();
    };

    const chartData = getChartData();

    // ─── Leave Status Donut Data ────────────────────────────────────────────
    const approved = allLeaves.filter(l => l.status === 'approved').length;
    const pending = allLeaves.filter(l => l.status?.startsWith('pending')).length;
    const rejected = allLeaves.filter(l => l.status === 'rejected').length;
    const cancelled = allLeaves.filter(l => l.status === 'cancelled').length;
    const pieData = [
        { name: 'Approved', value: approved, color: '#10B981' },
        { name: 'Pending', value: pending, color: '#F59E0B' },
        { name: 'Rejected', value: rejected, color: '#EF4444' },
        { name: 'Cancelled', value: cancelled, color: '#94A3B8' },
    ].filter(e => e.value > 0);

    const renderPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
        if (percent < 0.06) return null;
        const R = Math.PI / 180;
        const r = innerRadius + (outerRadius - innerRadius) * 0.6;
        return (
            <text x={cx + r * Math.cos(-midAngle * R)} y={cy + r * Math.sin(-midAngle * R)}
                fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700}>
                {`${(percent * 100).toFixed(0)}%`}
            </text>
        );
    };

    // ─── Monthly leave trend Data ───────────────────────────────────────────
    const monthlyMap = {};
    allLeaves.forEach(l => {
        const date = l.startDate || l.start_date;
        if (!date) return;
        const month = new Date(date).toLocaleString('default', { month: 'short', year: '2-digit' });
        if (!monthlyMap[month]) monthlyMap[month] = { month, Approved: 0, Pending: 0, Rejected: 0 };
        if (l.status === 'approved') monthlyMap[month].Approved++;
        else if (l.status?.startsWith('pending')) monthlyMap[month].Pending++;
        else if (l.status === 'rejected') monthlyMap[month].Rejected++;
    });
    const barData = Object.values(monthlyMap).slice(-6);

    const tooltipStyle = {
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        boxShadow: 'var(--shadow-md)',
        fontSize: 12,
    };

    const formatTime = (timeStr) => {
        if (!timeStr) return '--:--';
        return new Date(timeStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const formatClock = (dateObj) => {
        return dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    let hoursWorked = 0;
    let minsWorked = 0;
    let workPercent = 0;

    if (todayRecord) {
        if (todayRecord.totalHours) {
            hoursWorked = Math.floor(todayRecord.totalHours);
            minsWorked = Math.round((todayRecord.totalHours - hoursWorked) * 60);
        } else if (todayRecord.checkIn?.time) {
            const checkInDate = new Date(todayRecord.checkIn.time);
            const diffMs = currentTime - checkInDate;
            const diffHrs = diffMs / (1000 * 60 * 60);
            if (diffHrs > 0) {
                hoursWorked = Math.floor(diffHrs);
                minsWorked = Math.round((diffHrs - hoursWorked) * 60);
            }
        }
    }

    let totalFractionalHours = hoursWorked + (minsWorked / 60);
    workPercent = Math.min(Math.round((totalFractionalHours / 9) * 100), 100);

    let remHrs = Math.max(0, 8 - hoursWorked);
    let remMins = 0;
    if (totalFractionalHours < 9) {
        let totalRem = 9 - totalFractionalHours;
        remHrs = Math.floor(totalRem);
        remMins = Math.round((totalRem - remHrs) * 60);
    }

    const checkInText = todayRecord?.checkIn?.time ? formatTime(todayRecord.checkIn.time) : '--:--';
    const statusText = todayRecord ? (todayRecord.status || 'present').replace('-', ' ').toUpperCase() : 'ABSENT';
    const locationText = todayRecord?.is_wfh || todayRecord?.work_from_home ? 'REMOTE' : 'OFFICE';
    const isLate = todayRecord?.status === 'late';
    const todayFormatted = currentTime.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const rolePrefix = user?.role?.toLowerCase() === 'admin' ? 'admin' : 'hr';

    const clickableProps = (onActivate, title) => ({
        role: 'button',
        tabIndex: 0,
        title,
        onClick: onActivate,
        onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onActivate();
            }
        }
    });

    return (
        <div className="emp-dashboard-container fade-in">
            {/* Unified Welcome Header + Today's Summary Card */}
            <div className="emp-summary-card emp-unified-hero-card">
                <div className="emp-dash-header emp-dash-header-inline">
                    <div>
                        <h1 className="emp-dash-title"><span className="meeting-header-title">Welcome, {(user?.name || 'User').split(' ')[0]}!</span> <span className="emp-dash-wave" role="img" aria-label="wave">👋</span></h1>
                        <p className="emp-dash-subtitle">Here's your attendance summary for today.</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                        <button
                            onClick={handleQuickAttendance}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
                                fontSize: '13px', fontWeight: 600, border: 'none', borderRadius: '8px',
                                background: todayRecord?.checkIn?.time && !todayRecord?.checkOut?.time ? '#EF4444' : '#10B981',
                                color: '#fff', cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap'
                            }}
                            onMouseOver={e => { e.currentTarget.style.opacity = 0.9; }}
                            onMouseOut={e => { e.currentTarget.style.opacity = 1; }}
                        >
                            {todayRecord?.checkIn?.time && !todayRecord?.checkOut?.time ? 'Check Out' : 'Check In'}
                        </button>
                        <div className="emp-dash-date-badge emp-clickable-box" {...clickableProps(() => navigate(`/${rolePrefix}/holidays`), 'View Holiday Calendar')}>
                            <Calendar size={15} />
                            <span>{todayFormatted}</span>
                        </div>
                    </div>
                </div>

                {/* 6 metrics grid */}
                <div className="emp-summary-metrics">
                    {[
                        {
                            key: 'checkin',
                            label: 'Check-In Time',
                            value: checkInText,
                            subtext: 'Today',
                            iconBg: 'bg-blue',
                            colorClass: 'color-blue',
                            icon: <LogIn size={20} color="#3B82F6" />,
                            route: `/${rolePrefix}/my-attendance`,
                            title: 'Go to My Attendance',
                        },
                        {
                            key: 'clock',
                            label: 'Current Time',
                            value: formatClock(currentTime),
                            subtext: currentTime.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
                            iconBg: 'bg-green',
                            colorClass: 'color-green',
                            icon: <Clock size={20} color="#10B981" />,
                            route: `/${rolePrefix}/my-attendance`,
                            title: 'Go to My Attendance',
                        },
                        {
                            key: 'worked',
                            label: 'Hours Worked',
                            value: `${String(hoursWorked).padStart(2, '0')}:${String(minsWorked).padStart(2, '0')}`,
                            subtext: `${hoursWorked} Hour ${minsWorked} Minutes`,
                            iconBg: 'bg-purple',
                            colorClass: 'color-purple',
                            icon: <Hourglass size={20} color="#8B5CF6" />,
                            route: `/${rolePrefix}/timesheets`,
                            title: 'Go to Timesheets',
                        },
                        {
                            key: 'remaining',
                            label: 'Hours Remaining',
                            value: `${String(remHrs).padStart(2, '0')}:${String(remMins).padStart(2, '0')}`,
                            subtext: `${remHrs} Hours ${remMins} Minutes`,
                            iconBg: 'bg-orange',
                            colorClass: 'color-orange',
                            icon: <Hourglass size={20} color="#F59E0B" style={{ transform: 'rotate(180deg)' }} />,
                            route: `/${rolePrefix}/timesheets`,
                            title: 'Go to Timesheets',
                        },
                        {
                            key: 'status',
                            label: 'Status',
                            value: statusText,
                            subtext: isLate ? 'Late Arrival' : (todayRecord ? 'On Time' : 'Not Checked In'),
                            iconBg: 'bg-emerald',
                            colorClass: 'color-emerald',
                            icon: <UserCheck size={20} color="#059669" />,
                            route: isLate || !todayRecord ? `/${rolePrefix}/regularization` : `/${rolePrefix}/my-attendance`,
                            title: isLate || !todayRecord ? 'Go to Regularization' : 'Go to My Attendance',
                            compactValue: true,
                        },
                        {
                            key: 'location',
                            label: 'Work Location',
                            value: locationText,
                            subtext: todayRecord?.is_wfh || todayRecord?.work_from_home ? 'Remote Work' : 'Onsite',
                            iconBg: 'bg-pink',
                            colorClass: 'color-pink',
                            icon: <MapPin size={20} color="#EC4899" />,
                            route: `/${rolePrefix}/wfh-policy`,
                            title: 'View WFH Policy',
                            compactValue: true,
                        },
                    ].map((m, idx) => (
                        <div
                            key={m.key}
                            className={`emp-summary-item emp-summary-box ${m.colorClass}`}
                            style={{ animationDelay: `${0.04 + idx * 0.045}s` }}
                            {...clickableProps(() => navigate(m.route), m.title)}
                        >
                            <div className={`emp-metric-icon ${m.iconBg}`}>
                                {m.icon}
                            </div>
                            <div className="emp-metric-info">
                                <span className="emp-metric-label">{m.label}</span>
                                <div className="emp-metric-value" style={m.compactValue ? { fontSize: '18px' } : undefined}>{m.value}</div>
                                <span className={`emp-metric-subtext ${m.colorClass}`}>{m.subtext}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Integrated Work Progress Bar */}
                <div className="emp-summary-progress" {...clickableProps(() => navigate(`/${rolePrefix}/timesheets`), 'View Timesheets')}>
                    <span className="emp-progress-title">Work Progress</span>
                    <div className="emp-progress-track">
                        <div className="emp-progress-fill" style={{ width: `${workPercent}%` }}>
                            <div className="emp-progress-tooltip">{workPercent}%</div>
                        </div>
                    </div>
                    <span className="emp-progress-text">{Math.floor(totalFractionalHours)} of 9 Hours Completed</span>
                </div>
            </div>

            {/* Bottom 2-Column Layout */}
            <div className="emp-bottom-grid" style={{ marginBottom: '32px' }}>
                {/* Left Column: Announcements and Birthdays */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%', justifyContent: 'space-between' }}>
                    <div className="emp-overview-panel" style={{ display: 'flex', flexDirection: 'column', height: 'fit-content' }}>
                        <div className="emp-panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
                            <h3 style={{ width: '100%' }}>Announcements 📢</h3>
                            <div style={{ display: 'flex', gap: '8px', width: '100%', flexWrap: 'wrap' }}>
                                <div style={{ position: 'relative', flex: 1, minWidth: '150px' }}>
                                    <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                    <input className="form-control" style={{ padding: '0 10px 0 32px', height: '36px', fontSize: '13px' }} placeholder="Search announcements..." value={searchAnn} onChange={e => setSearchAnn(e.target.value)} />
                                </div>
                                <select className="form-control" style={{ width: '120px', height: '36px', padding: '0 28px 0 10px', fontSize: '13px' }} value={filterAnn} onChange={e => setFilterAnn(e.target.value)}>
                                    <option value="">All Types</option>
                                    <option value="announcement">Announcement</option>
                                    <option value="event">Event</option>
                                </select>
                                <button className="btn btn-primary" onClick={() => navigate('/hr/announcements')} style={{ height: '36px', padding: '0 16px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <Plus size={14} /> New Post
                                </button>
                            </div>
                        </div>

                        <div className="emp-overview-list" style={{ flex: 1, overflowY: 'auto' }}>
                            {(() => {
                                const visibleAnns = announcements
                                    .filter(a => filterAnn ? a.type === filterAnn : ['announcement', 'event'].includes(a.type))
                                    .filter(a => searchAnn ? (a.title?.toLowerCase().includes(searchAnn.toLowerCase()) || a.content?.toLowerCase().includes(searchAnn.toLowerCase())) : true)
                                    .slice(0, 5);
                                if (visibleAnns.length === 0) {
                                    return (
                                        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                            No announcements right now.
                                        </div>
                                    );
                                }
                                const usedEmojis = new Set();
                                return visibleAnns.map((item, idx) => {
                                    const emoji = getDistinctPostEmoji(item, idx, usedEmojis);
                                    return (
                                        <div key={item.id} className="emp-list-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                                <span style={{ fontSize: 16, lineHeight: 1, flexShrink: 0 }} aria-hidden="true">{emoji}</span>
                                                <div className="emp-list-label" style={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, textTransform: 'capitalize' }}>{item.title}</div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                                    {new Date(item.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', paddingLeft: '24px' }}>
                                                {item.content}
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </div>

                    <div className="emp-overview-panel" style={{ display: 'flex', flexDirection: 'column', height: 'fit-content' }}>
                        <div className="emp-panel-header">
                            <h3>🎈 This Month's Birthday Stars</h3>
                        </div>

                        <div className="emp-overview-list" style={{ flex: 1, overflowY: 'auto' }}>
                            {announcements.filter(a => a.type === 'birthday').slice(0, 5).length > 0 ? (
                                announcements.filter(a => a.type === 'birthday').slice(0, 5).map(item => (
                                    <div key={item.id} className="emp-list-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                            <Gift size={16} color="#EC4899" />
                                            <div className="emp-list-label" style={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, textTransform: 'capitalize' }}>{item.title}</div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                                {new Date(item.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                            </div>
                                        </div>
                                        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', paddingLeft: '24px' }}>
                                            {item.content}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                    No birthdays this month.
                                </div>
                            )}
                        </div>

                        <div className="emp-success-banner" style={{ background: '#FDF2F8', color: '#BE185D', border: '1px solid #FCE7F3', marginTop: '16px' }}>
                            <Gift size={16} color="#EC4899" />
                            <span>Stay updated with team celebrations!</span>
                        </div>
                    </div>
                </div>

                <div className="emp-calendar-panel">
                    <DashboardCalendar />
                </div>
            </div>

            {/* Team Overview section */}
            <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '16px' }}>Team Overview</h2>

            {/* Today's Overview + Attendance Graph */}
            <div className="dashboard-top-row">
                {/* Today's Overview (Present & On Leave) */}
                <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <div className="card-header" style={{ borderBottom: '1px solid #F0F0F0', paddingBottom: 12 }}>
                        <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Calendar size={18} /> Today's Overview
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>{todayStr}</div>
                    </div>

                    <div className="dashboard-overview-grid">

                        {/* Present (Office) Column */}
                        <div style={{ borderRight: '1px solid #F0F0F0', paddingRight: 12, display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#166534', background: '#DCFCE7', padding: '2px 8px', borderRadius: 12 }}>
                                    Present ({presentToday.length})
                                </span>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', maxHeight: 200, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {presentToday.length === 0 ? (
                                    <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center', padding: '20px 0' }}>No office check-ins</div>
                                ) : presentToday.map((p, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                                        <div style={{
                                            width: 22, height: 22, borderRadius: '50%', marginTop: 1,
                                            background: 'linear-gradient(135deg, #1A73E8, #0D47A1)', color: '#fff',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 9, flexShrink: 0
                                        }}>
                                            {(p.employee?.name || 'U').charAt(0).toUpperCase()}
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 600, fontSize: 12, lineHeight: 1.3 }}>{p.employee?.name}</div>
                                            <div style={{ fontSize: 10, color: '#166534', fontWeight: 700 }}>
                                                {p.checkIn?.time ? new Date(p.checkIn.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Work From Home Column */}
                        <div style={{ borderRight: '1px solid #F0F0F0', paddingRight: 12, paddingLeft: 4, display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#5B21B6', background: '#EDE9FE', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Home size={10} /> WFH ({wfhToday.length})
                                </span>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', maxHeight: 200, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {wfhToday.length === 0 ? (
                                    <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center', padding: '20px 0' }}>No WFH today</div>
                                ) : wfhToday.map((p, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                                        <div style={{
                                            width: 22, height: 22, borderRadius: '50%', marginTop: 1,
                                            background: 'linear-gradient(135deg, #7C3AED, #5B21B6)', color: '#fff',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 9, flexShrink: 0
                                        }}>
                                            {(p.employee?.name || 'U').charAt(0).toUpperCase()}
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 600, fontSize: 12, lineHeight: 1.3 }}>{p.employee?.name}</div>
                                            <div style={{ fontSize: 10, color: '#5B21B6', fontWeight: 700 }}>
                                                {p.checkIn?.time ? new Date(p.checkIn.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* On Leave Column */}
                        <div style={{ paddingLeft: 4, display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#9A3412', background: '#FFEDD5', padding: '2px 8px', borderRadius: 12 }}>
                                    On Leave ({leavesToday.length})
                                </span>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', maxHeight: 200, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {leavesToday.length === 0 ? (
                                    <div style={{ color: 'var(--text-muted)', fontSize: 11, textAlign: 'center', padding: '20px 0' }}>Nobody on leave today</div>
                                ) : leavesToday.map((l, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                                        <div style={{
                                            width: 22, height: 22, borderRadius: '50%', marginTop: 1,
                                            background: 'linear-gradient(135deg, #AD1457, #6A1B9A)', color: '#fff',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 9, flexShrink: 0
                                        }}>
                                            {(l.employee_name || l.employee?.name || 'U').charAt(0).toUpperCase()}
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 600, fontSize: 12, lineHeight: 1.3 }}>{l.employee_name || l.employee?.name}</div>
                                            <span style={{ fontSize: 9, background: l.leave_type_color || l.leaveType?.color || '#1565C0', color: 'white', padding: '1px 5px', borderRadius: 4, fontWeight: 600, marginTop: 2, display: 'inline-block' }}>
                                                {l.leave_type_name || l.leaveType?.name || 'Leave'}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Attendance Graph replacing Recent Leave Requests */}
                <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F0F0F0', paddingBottom: 12 }}>
                        <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <BarChart2 size={18} /> Attendance Overview
                        </div>
                        <div style={{ display: 'flex', gap: 4, background: '#F3F4F6', padding: 2, borderRadius: 8 }}>
                            {['Week', 'Month', 'Year'].map(tab => (
                                <button
                                    key={tab}
                                    onClick={() => setActiveTab(tab)}
                                    style={{
                                        border: 'none',
                                        background: activeTab === tab ? '#fff' : 'transparent',
                                        color: activeTab === tab ? 'var(--text-color)' : '#6B7280',
                                        padding: '4px 12px',
                                        borderRadius: 6,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        boxShadow: activeTab === tab ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div style={{ flex: 1, paddingTop: 16, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <ResponsiveContainer width="100%" height={210}>
                            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                                <Tooltip contentStyle={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, fontSize: 12 }} />
                                <Legend verticalAlign="top" height={36} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                                <Bar dataKey="Present" fill="#10B981" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="WFH" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="Leave" fill="#EF4444" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Leave Charts */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginBottom: 24 }}>
                {/* Donut — Leave Status */}
                <div className="card" style={{ flex: '1 1 300px', padding: '24px', minWidth: 0 }}>
                    <div className="card-header" style={{ marginBottom: 12 }}>
                        <div className="card-title">Leave Status Distribution</div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>All time</span>
                    </div>
                    {pieData.length === 0
                        ? <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px 0', fontSize: 13 }}>No leave data yet</div>
                        : <>
                            <ResponsiveContainer width="100%" height={220}>
                                <RPieChart>
                                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={90}
                                        paddingAngle={3} dataKey="value" labelLine={false} label={renderPieLabel} stroke="none">
                                        {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                                    </Pie>
                                    <Tooltip formatter={(v, n) => [`${v} requests`, n]} contentStyle={tooltipStyle} />
                                    <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12 }} />
                                </RPieChart>
                            </ResponsiveContainer>
                            <div style={{ textAlign: 'center', marginTop: -4 }}>
                                <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)' }}>{allLeaves.length}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Total Requests</div>
                            </div>
                        </>
                    }
                </div>

                {/* Bar — Monthly Leave Trends */}
                <div className="card" style={{ flex: '1.6 1 300px', padding: '24px', minWidth: 0 }}>
                    <div className="card-header" style={{ marginBottom: 12 }}>
                        <div className="card-title">Monthly Leave Trends</div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Last 6 months</span>
                    </div>
                    {barData.length === 0
                        ? <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px 0', fontSize: 13 }}>No leave data yet</div>
                        : <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={barData} barSize={16} barCategoryGap="35%">
                                <CartesianGrid strokeDasharray="3 3" stroke="#E5E1F9" vertical={false} />
                                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-muted)', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                                <Tooltip cursor={{ fill: 'var(--primary-light)', opacity: 0.5 }} contentStyle={tooltipStyle} />
                                <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                                <Bar dataKey="Approved" fill="#10B981" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="Pending" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="Rejected" fill="#EF4444" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    }
                </div>
            </div>

            {/* Check Out Modal */}
            {showCheckoutModal && createPortal(
                <div
                    onClick={() => setShowCheckoutModal(false)}
                    style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex',
                        alignItems: 'center', justifyContent: 'center', zIndex: 1000,
                        backdropFilter: 'blur(3px)', animation: 'fadeIn 0.15s ease'
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            background: '#fff', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                            width: 'calc(100% - 32px)', maxWidth: 400, display: 'flex', flexDirection: 'column',
                            overflow: 'hidden', animation: 'slideUp 0.2s ease', padding: 24, textAlign: 'center'
                        }}
                    >
                        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#FEE2E2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#EF4444' }}>
                            <LogIn size={24} style={{ transform: 'rotate(180deg)' }} />
                        </div>
                        <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: '#1A1A2E', fontWeight: 700 }}>Confirm Check Out</h3>
                        <p style={{ color: '#6B7280', marginBottom: 24, fontSize: '14px', lineHeight: 1.5 }}>
                            Are you sure you want to check out? This will record your end time for today.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
                            <button
                                onClick={confirmCheckOut}
                                style={{
                                    flex: 1, padding: '10px 0', borderRadius: 8, border: 'none',
                                    background: '#EF4444', color: '#fff', fontWeight: 600, cursor: 'pointer', transition: 'background 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.background = '#DC2626'}
                                onMouseOut={e => e.currentTarget.style.background = '#EF4444'}
                            >
                                Yes
                            </button>
                            <button
                                onClick={() => setShowCheckoutModal(false)}
                                style={{
                                    flex: 1, padding: '10px 0', borderRadius: 8, border: 'none',
                                    background: '#10B981', color: '#fff', fontWeight: 600, cursor: 'pointer', transition: 'background 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.background = '#059669'}
                                onMouseOut={e => e.currentTarget.style.background = '#10B981'}
                            >
                                No
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
            {/* Check In Office Selection Modal */}
            {showCheckInModal && createPortal(
                <div
                    onClick={() => setShowCheckInModal(false)}
                    style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex',
                        alignItems: 'center', justifyContent: 'center', zIndex: 1000,
                        backdropFilter: 'blur(3px)', animation: 'fadeIn 0.15s ease'
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            background: '#fff', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                            width: 'calc(100% - 32px)', maxWidth: 400, display: 'flex', flexDirection: 'column',
                            overflow: 'hidden', animation: 'slideUp 0.2s ease', padding: 24, textAlign: 'center'
                        }}
                    >
                        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#D1FAE5', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#10B981' }}>
                            <MapPin size={24} />
                        </div>
                        <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: '#1A1A2E', fontWeight: 700 }}>Select {todayRecord?.checkIn?.time ? 'Check Out' : 'Check In'} Location</h3>
                        <p style={{ color: '#6B7280', marginBottom: 24, fontSize: '14px', lineHeight: 1.5 }}>
                            Where are you checking {todayRecord?.checkIn?.time ? 'out' : 'in'} from today?
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <button
                                onClick={() => confirmCheckIn('LearnLike')}
                                style={{
                                    width: '100%', padding: '12px 0', borderRadius: 8, border: '1px solid #10B981',
                                    background: '#F0FDF4', color: '#10B981', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.background = '#D1FAE5'}
                                onMouseOut={e => e.currentTarget.style.background = '#F0FDF4'}
                            >
                                LearnLike Office
                            </button>
                            <button
                                onClick={() => confirmCheckIn('Hicas')}
                                style={{
                                    width: '100%', padding: '12px 0', borderRadius: 8, border: '1px solid #3B82F6',
                                    background: '#EFF6FF', color: '#3B82F6', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.background = '#DBEAFE'}
                                onMouseOut={e => e.currentTarget.style.background = '#EFF6FF'}
                            >
                                HICAS Office
                            </button>
                            <button
                                onClick={() => confirmCheckIn('Work From Home')}
                                style={{
                                    width: '100%', padding: '12px 0', borderRadius: 8, border: '1px solid #8B5CF6',
                                    background: '#F5F3FF', color: '#8B5CF6', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.background = '#EDE9FE'}
                                onMouseOut={e => e.currentTarget.style.background = '#F5F3FF'}
                            >
                                Work From Home
                            </button>
                        </div>
                        <button
                            onClick={() => setShowCheckInModal(false)}
                            style={{
                                marginTop: 16, padding: '8px 0', background: 'transparent', border: 'none',
                                color: '#6B7280', fontWeight: 600, cursor: 'pointer', fontSize: 13
                            }}
                        >
                            Cancel
                        </button>
                    </div>
                </div>,
                document.body
            )}

            {showSelfieModal && (
                <SelfieCapture 
                    onConfirm={handleSelfieConfirm} 
                    onCancel={() => { setShowSelfieModal(false); setPendingCheckInCoords(null); }} 
                />
            )}
        </div>
    );
};

export default HRDashboard;

