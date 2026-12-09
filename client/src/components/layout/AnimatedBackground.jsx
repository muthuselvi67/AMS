import React, { useEffect, useRef } from 'react';

const AnimatedBackground = () => {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) return;

        const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        let isDark = document.documentElement.getAttribute('data-theme') === 'dark';

        const themeObserver = new MutationObserver(() => {
            isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        });
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme'],
        });

        let width = window.innerWidth;
        let height = window.innerHeight;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        let nodes = [];
        let particles = [];
        let animId = null;
        let lastTime = performance.now();

        const initScene = () => {
            width = window.innerWidth;
            height = window.innerHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const area = width * height;
            const nodeCount = Math.min(34, Math.max(18, Math.round(area / 48000)));
            const particleCount = Math.min(24, Math.max(12, Math.round(area / 75000)));

            nodes = Array.from({ length: nodeCount }, (_, i) => {
                const angle = Math.random() * Math.PI * 2;
                const speed = 0.14 + Math.random() * 0.16;
                return {
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: 2 + Math.random() * 1.4,
                    pulsePhase: Math.random() * Math.PI * 2,
                    pulseSpeed: 0.0014 + Math.random() * 0.0012,
                    isLightAccent: i % 3 === 0,
                };
            });

            particles = Array.from({ length: particleCount }, (_, i) => ({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 0.14,
                vy: -0.08 - Math.random() * 0.14,
                radius: 1 + Math.random() * 1.4,
                alphaPhase: Math.random() * Math.PI * 2,
                alphaSpeed: 0.0012 + Math.random() * 0.0014,
                tone: i % 3,
            }));
        };

        const renderFrame = (now, stepFactor) => {
            ctx.clearRect(0, 0, width, height);

            const margin = 44;
            const connectDist = Math.min(185, Math.max(135, width * 0.13));

            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                if (stepFactor > 0) {
                    n.x += n.vx * stepFactor;
                    n.y += n.vy * stepFactor;

                    if (n.x < -margin) n.x = width + margin;
                    else if (n.x > width + margin) n.x = -margin;
                    if (n.y < -margin) n.y = height + margin;
                    else if (n.y > height + margin) n.y = -margin;
                }
            }

            // Thin interconnected animated lines
            for (let i = 0; i < nodes.length; i++) {
                const a = nodes[i];
                for (let j = i + 1; j < nodes.length; j++) {
                    const b = nodes[j];
                    const dx = a.x - b.x;
                    const dy = a.y - b.y;
                    const distSq = dx * dx + dy * dy;
                    if (distSq > connectDist * connectDist) continue;

                    const dist = Math.sqrt(distSq);
                    const ratio = 1 - dist / connectDist;
                    const lineAlpha = isDark ? ratio * 0.18 : ratio * 0.24;

                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.strokeStyle = a.isLightAccent || b.isLightAccent
                        ? `rgba(167, 139, 250, ${lineAlpha.toFixed(3)})`
                        : `rgba(139, 92, 246, ${lineAlpha.toFixed(3)})`;
                    ctx.lineWidth = 0.9;
                    ctx.stroke();

                    // Subtle traveling signal pulse along strong edges
                    if (ratio > 0.55) {
                        const travel = ((now * 0.00028 + (i + j) * 0.17) % 1);
                        const px = a.x + (b.x - a.x) * travel;
                        const py = a.y + (b.y - a.y) * travel;
                        ctx.beginPath();
                        ctx.arc(px, py, 1.3, 0, Math.PI * 2);
                        ctx.fillStyle = isDark
                            ? `rgba(196, 181, 253, ${(ratio * 0.35).toFixed(3)})`
                            : `rgba(139, 92, 246, ${(ratio * 0.36).toFixed(3)})`;
                        ctx.fill();
                    }
                }
            }

            // Floating violet network nodes & glowing connection points (#8B5CF6)
            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                const pulse = 0.65 + 0.35 * Math.sin(now * n.pulseSpeed + n.pulsePhase);
                const glowRadius = n.radius * (4.2 + pulse * 1.4);

                const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowRadius);
                const glowAlpha = (isDark ? 0.22 : 0.26) * pulse;
                glow.addColorStop(0, `rgba(139, 92, 246, ${glowAlpha.toFixed(3)})`);
                glow.addColorStop(0.55, `rgba(167, 139, 250, ${(glowAlpha * 0.35).toFixed(3)})`);
                glow.addColorStop(1, 'rgba(139, 92, 246, 0)');

                ctx.beginPath();
                ctx.arc(n.x, n.y, glowRadius, 0, Math.PI * 2);
                ctx.fillStyle = glow;
                ctx.fill();

                ctx.beginPath();
                ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
                ctx.fillStyle = n.isLightAccent
                    ? `rgba(167, 139, 250, ${(0.55 + pulse * 0.3).toFixed(3)})`
                    : `rgba(139, 92, 246, ${(0.62 + pulse * 0.28).toFixed(3)})`;
                ctx.fill();

                ctx.beginPath();
                ctx.arc(n.x, n.y, Math.max(0.9, n.radius * 0.42), 0, Math.PI * 2);
                ctx.fillStyle = isDark ? 'rgba(245, 243, 255, 0.7)' : 'rgba(255, 255, 255, 0.85)';
                ctx.fill();
            }

            // Smooth floating particles
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                if (stepFactor > 0) {
                    p.x += p.vx * stepFactor;
                    p.y += p.vy * stepFactor;
                    if (p.y < -12) {
                        p.y = height + 12;
                        p.x = Math.random() * width;
                    }
                    if (p.x < -12) p.x = width + 12;
                    else if (p.x > width + 12) p.x = -12;
                }

                const fade = 0.2 + 0.32 * (0.5 + 0.5 * Math.sin(now * p.alphaSpeed + p.alphaPhase));
                const alpha = isDark ? fade * 0.55 : fade;
                let fill;
                if (p.tone === 0) fill = `rgba(139, 92, 246, ${alpha.toFixed(3)})`;
                else if (p.tone === 1) fill = `rgba(167, 139, 250, ${alpha.toFixed(3)})`;
                else fill = isDark ? `rgba(245, 243, 255, ${(alpha * 0.65).toFixed(3)})` : `rgba(255, 255, 255, ${(alpha * 1.15).toFixed(3)})`;

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = fill;
                ctx.fill();
            }
        };

        const tick = (now) => {
            if (!document.hidden) {
                const dt = Math.min(now - lastTime, 50);
                const stepFactor = dt / 16.667;
                renderFrame(now, stepFactor);
            }
            lastTime = now;
            animId = requestAnimationFrame(tick);
        };

        initScene();
        if (reducedMotionQuery.matches) {
            renderFrame(performance.now(), 0);
        } else {
            lastTime = performance.now();
            animId = requestAnimationFrame(tick);
        }

        const handleResize = () => {
            initScene();
            if (reducedMotionQuery.matches) {
                renderFrame(performance.now(), 0);
            }
        };

        const handleVisibility = () => {
            if (!document.hidden) {
                lastTime = performance.now();
            }
        };

        window.addEventListener('resize', handleResize);
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            if (animId !== null) cancelAnimationFrame(animId);
            window.removeEventListener('resize', handleResize);
            document.removeEventListener('visibilitychange', handleVisibility);
            themeObserver.disconnect();
        };
    }, []);

    return (
        <div className="app-bg" aria-hidden="true">
            <div className="app-bg-lavender-gradient" />
            <div className="app-bg-pulse-glow app-bg-pulse-glow-1" />
            <div className="app-bg-pulse-glow app-bg-pulse-glow-2" />
            <canvas ref={canvasRef} className="app-bg-network-canvas" />
        </div>
    );
};

export default AnimatedBackground;
