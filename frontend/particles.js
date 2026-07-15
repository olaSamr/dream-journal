/**
 * Ambient particle system - floating dream particles in the background.
 * Creates a mystical atmosphere with softly drifting luminous dots.
 * Performance-conscious: uses requestAnimationFrame and caps particle count.
 */

(function() {
    const canvas = document.getElementById('particles-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let particles = [];
    let animationId;

    // Config - keep it subtle, this is background ambiance
    const CONFIG = {
        particleCount: 60,         // not too many or it gets distracting
        minSize: 1,
        maxSize: 3,
        minSpeed: 0.1,
        maxSpeed: 0.4,
        colors: [
            'rgba(139, 92, 246, 0.4)',   // purple
            'rgba(167, 139, 250, 0.3)',   // light purple
            'rgba(99, 102, 241, 0.3)',    // indigo
            'rgba(192, 132, 252, 0.2)',   // soft violet
            'rgba(129, 140, 248, 0.25)',  // periwinkle
        ],
        connectionDistance: 120,    // draw faint lines between nearby particles
        connectionOpacity: 0.08,
    };

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function createParticle() {
        return {
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            size: CONFIG.minSize + Math.random() * (CONFIG.maxSize - CONFIG.minSize),
            speedX: (Math.random() - 0.5) * CONFIG.maxSpeed,
            speedY: (Math.random() - 0.5) * CONFIG.maxSpeed,
            color: CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)],
            // Each particle has its own pulse phase for organic feel
            pulsePhase: Math.random() * Math.PI * 2,
            pulseSpeed: 0.01 + Math.random() * 0.02,
        };
    }

    function init() {
        resize();
        particles = [];
        for (let i = 0; i < CONFIG.particleCount; i++) {
            particles.push(createParticle());
        }
    }

    function update() {
        particles.forEach(p => {
            // Gentle drift
            p.x += p.speedX;
            p.y += p.speedY;

            // Pulse the size slightly for a breathing effect
            p.pulsePhase += p.pulseSpeed;
            p.currentSize = p.size + Math.sin(p.pulsePhase) * 0.5;

            // Wrap around screen edges (seamless)
            if (p.x < -10) p.x = canvas.width + 10;
            if (p.x > canvas.width + 10) p.x = -10;
            if (p.y < -10) p.y = canvas.height + 10;
            if (p.y > canvas.height + 10) p.y = -10;
        });
    }

    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw connections first (behind particles)
        drawConnections();

        // Draw particles with glow
        particles.forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.currentSize || p.size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();

            // Soft glow effect - larger transparent circle behind
            ctx.beginPath();
            ctx.arc(p.x, p.y, (p.currentSize || p.size) * 2.5, 0, Math.PI * 2);
            ctx.fillStyle = p.color.replace(/[\d.]+\)$/, '0.1)');
            ctx.fill();
        });
    }

    function drawConnections() {
        // Draw faint lines between nearby particles - like neural connections
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < CONFIG.connectionDistance) {
                    const opacity = CONFIG.connectionOpacity * (1 - distance / CONFIG.connectionDistance);
                    ctx.beginPath();
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    ctx.strokeStyle = `rgba(139, 92, 246, ${opacity})`;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();
                }
            }
        }
    }

    function animate() {
        update();
        draw();
        animationId = requestAnimationFrame(animate);
    }

    // Handle resize
    window.addEventListener('resize', () => {
        resize();
        // Don't reinit particles on resize, just adjust canvas size
    });

    // Reduce animation when tab is not visible (save battery)
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(animationId);
        } else {
            animate();
        }
    });

    // Go
    init();
    animate();
})();
