/**
 * Dream Journal Pattern Finder - Main App Logic
 *
 * Works in two modes:
 * 1. Offline (localStorage) - basic journaling without NLP
 * 2. Online (FastAPI backend) - full NLP analysis and visualizations
 *
 * The app gracefully degrades: if the backend isn't running,
 * everything still works, you just don't get the fancy analysis.
 */

// --- Configuration ---
const API_BASE = 'http://localhost:8000';
let isBackendConnected = false;

// --- State ---
let dreams = [];

// --- Initialize ---
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initForm();
    initDateDefault();
    checkBackendConnection();
    loadDreams();
});

// --- Navigation ---
function initNavigation() {
    const navBtns = document.querySelectorAll('.nav-btn');
    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Update active button
            navBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Show corresponding view
            const viewId = btn.dataset.view;
            document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
            document.getElementById(`view-${viewId}`).classList.add('active');

            // Trigger visualization rendering when switching to those views
            if (viewId === 'calendar') renderCalendar();
            if (viewId === 'insights') loadInsights();
            if (viewId === 'dreammap') loadDreamMap();
        });
    });
}

// --- Form handling ---
function initForm() {
    const form = document.getElementById('dream-form');
    const moodBtns = document.querySelectorAll('.mood-btn');

    // Mood selection
    moodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            moodBtns.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            document.getElementById('dream-mood').value = btn.dataset.mood;
        });
    });

    // Form submission
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveDream();
    });
}

function initDateDefault() {
    // Default to today's date
    const dateInput = document.getElementById('dream-date');
    dateInput.value = new Date().toISOString().split('T')[0];
}

// --- Backend connection check ---
async function checkBackendConnection() {
    try {
        const response = await fetch(`${API_BASE}/`);
        if (response.ok) {
            isBackendConnected = true;
            document.querySelector('.status-dot').classList.add('connected');
            document.querySelector('.status-text').textContent = 'connected';
        }
    } catch (e) {
        // Backend not running - that's fine, we use localStorage
        isBackendConnected = false;
        document.querySelector('.status-text').textContent = 'offline mode';
    }
}

// --- Dream CRUD ---
async function saveDream() {
    const text = document.getElementById('dream-text').value.trim();
    const dreamDate = document.getElementById('dream-date').value;
    const mood = document.getElementById('dream-mood').value;
    const characters = document.getElementById('dream-characters').value.trim();
    const locations = document.getElementById('dream-locations').value.trim();
    const objects = document.getElementById('dream-objects').value.trim();

    if (!text || !dreamDate || !mood) {
        showToast('Please fill in the dream text, date, and mood');
        return;
    }

    const dream = {
        text,
        dream_date: dreamDate,
        mood,
        characters,
        locations,
        objects,
    };

    if (isBackendConnected) {
        try {
            const response = await fetch(`${API_BASE}/dreams`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dream),
            });
            const saved = await response.json();
            dream.id = saved.id;
            dream.created_at = saved.created_at;
        } catch (e) {
            console.warn('Backend save failed, falling back to localStorage');
        }
    }

    // Always save to localStorage as well (backup + offline mode)
    saveToLocalStorage(dream);
    dreams.unshift(dream);
    renderDreamsList();
    resetForm();
    showToast('Dream saved to the archive');
}

function saveToLocalStorage(dream) {
    if (!dream.id) {
        dream.id = Date.now();
        dream.created_at = new Date().toISOString();
    }
    const stored = JSON.parse(localStorage.getItem('dreams') || '[]');
    stored.unshift(dream);
    localStorage.setItem('dreams', JSON.stringify(stored));
}

async function loadDreams() {
    if (isBackendConnected) {
        try {
            const response = await fetch(`${API_BASE}/dreams`);
            dreams = await response.json();
        } catch (e) {
            dreams = JSON.parse(localStorage.getItem('dreams') || '[]');
        }
    } else {
        dreams = JSON.parse(localStorage.getItem('dreams') || '[]');
    }

    // Sort by date, newest first
    dreams.sort((a, b) => new Date(b.dream_date) - new Date(a.dream_date));
    renderDreamsList();
    updateStats();
}

async function deleteDream(id) {
    if (!confirm('Delete this dream from the archive?')) return;

    if (isBackendConnected) {
        try {
            await fetch(`${API_BASE}/dreams/${id}`, { method: 'DELETE' });
        } catch (e) { /* continue with local delete */ }
    }

    // Remove from localStorage
    const stored = JSON.parse(localStorage.getItem('dreams') || '[]');
    const filtered = stored.filter(d => d.id !== id);
    localStorage.setItem('dreams', JSON.stringify(filtered));

    dreams = dreams.filter(d => d.id !== id);
    renderDreamsList();
    updateStats();
    showToast('Dream removed');
}

// --- Rendering ---
function renderDreamsList() {
    const container = document.getElementById('dreams-list');
    document.getElementById('total-dreams').textContent = dreams.length;

    if (dreams.length === 0) {
        container.innerHTML = `
            <div class="placeholder-text">
                No dreams recorded yet. Start by logging tonight's dream...
            </div>`;
        return;
    }

    container.innerHTML = dreams.map(dream => `
        <div class="dream-card" data-id="${dream.id}">
            <div class="dream-card-header">
                <span class="dream-date">${formatDate(dream.dream_date)}</span>
                <span class="dream-mood-badge ${dream.mood}">${dream.mood}</span>
            </div>
            <div class="dream-text-preview">${escapeHtml(dream.text)}</div>
            ${renderMeta(dream)}
            <div class="dream-card-actions">
                <button class="delete-btn" onclick="deleteDream(${dream.id})">delete</button>
            </div>
        </div>
    `).join('');
}

function renderMeta(dream) {
    const tags = [];
    if (dream.characters) tags.push(...dream.characters.split(',').map(s => s.trim()));
    if (dream.locations) tags.push(...dream.locations.split(',').map(s => s.trim()));
    if (dream.objects) tags.push(...dream.objects.split(',').map(s => s.trim()));

    if (tags.length === 0) return '';

    return `<div class="dream-meta">
        ${tags.slice(0, 5).map(t => `<span class="meta-tag">${escapeHtml(t)}</span>`).join('')}
        ${tags.length > 5 ? `<span class="meta-tag">+${tags.length - 5}</span>` : ''}
    </div>`;
}

function updateStats() {
    document.getElementById('stat-total').textContent = dreams.length;

    // Calculate streak from local data
    const dates = [...new Set(dreams.map(d => d.dream_date))].sort();
    document.getElementById('stat-streak').textContent = calculateStreak(dates);

    // Most common mood
    if (dreams.length > 0) {
        const moodCounts = {};
        dreams.forEach(d => { moodCounts[d.mood] = (moodCounts[d.mood] || 0) + 1; });
        const topMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0][0];
        document.getElementById('stat-common-mood').textContent = topMood;
    }
}

function calculateStreak(dates) {
    if (dates.length === 0) return 0;
    let maxStreak = 1, current = 1;
    const parsed = dates.map(d => new Date(d)).sort((a, b) => a - b);

    for (let i = 1; i < parsed.length; i++) {
        const diff = (parsed[i] - parsed[i-1]) / (1000 * 60 * 60 * 24);
        if (diff === 1) {
            current++;
            maxStreak = Math.max(maxStreak, current);
        } else if (diff > 1) {
            current = 1;
        }
    }
    return maxStreak;
}

// --- Insights loading (calls backend NLP endpoints) ---
async function loadInsights() {
    updateStats();

    if (!isBackendConnected) {
        // Offline mode: basic word frequency from local data
        renderOfflineWordCloud();
        renderOfflineMoodTimeline();
        return;
    }

    try {
        // Fetch all analysis endpoints in parallel
        const [keywords, sentiment, symbols, themes] = await Promise.all([
            fetch(`${API_BASE}/analysis/keywords`).then(r => r.json()),
            fetch(`${API_BASE}/analysis/sentiment`).then(r => r.json()),
            fetch(`${API_BASE}/analysis/symbols`).then(r => r.json()),
            fetch(`${API_BASE}/analysis/themes`).then(r => r.json()),
        ]);

        // Also fetch stats from backend for accuracy
        const stats = await fetch(`${API_BASE}/analysis/stats`).then(r => r.json());
        document.getElementById('stat-total').textContent = stats.total_dreams;
        document.getElementById('stat-streak').textContent = stats.longest_streak;
        if (stats.mood_distribution.length > 0) {
            document.getElementById('stat-common-mood').textContent = stats.mood_distribution[0].mood;
        }

        renderWordCloud(keywords.keywords);
        renderMoodTimeline(sentiment.timeline);
        renderSymbolsList(symbols.symbols);
        renderThemesList(themes.themes);
    } catch (e) {
        console.error('Failed to load insights:', e);
        renderOfflineWordCloud();
        renderOfflineMoodTimeline();
    }
}

function renderSymbolsList(symbols) {
    const container = document.getElementById('symbols-list');
    if (!symbols || symbols.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Log more dreams to see patterns emerge...</p>';
        return;
    }

    container.innerHTML = symbols.slice(0, 15).map(s => `
        <div class="symbol-item">
            <span class="symbol-name">${escapeHtml(s.symbol)}</span>
            <span class="symbol-count">${s.count} dreams</span>
        </div>
    `).join('');
}

function renderThemesList(themes) {
    const container = document.getElementById('themes-list');
    if (!themes || themes.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Need 3+ dreams for clustering...</p>';
        return;
    }

    container.innerHTML = themes.map(t => `
        <div class="theme-item">
            <div class="theme-words">${t.top_words.join(', ')}</div>
            <div class="theme-meta">${t.dream_count} dreams - mostly ${t.dominant_mood}</div>
        </div>
    `).join('');
}

// --- Dream Map loading ---
async function loadDreamMap() {
    if (!isBackendConnected) {
        renderOfflineDreamMap();
        return;
    }

    try {
        const data = await fetch(`${API_BASE}/analysis/connections`).then(r => r.json());
        if (data.nodes && data.nodes.length > 0) {
            renderForceGraph(data);
        } else {
            renderEmptyDreamMap();
        }
    } catch (e) {
        renderOfflineDreamMap();
    }
}

function renderEmptyDreamMap() {
    const container = document.getElementById('dreammap-container');
    container.innerHTML = `
        <div class="placeholder-text" style="padding: 100px 20px; text-align: center;">
            Your dream map will form as you log more dreams.<br>
            Symbols that appear together will be drawn closer in the constellation.
        </div>`;
}

// --- Export ---
document.getElementById('btn-export')?.addEventListener('click', async () => {
    let data;
    if (isBackendConnected) {
        try {
            data = await fetch(`${API_BASE}/export`).then(r => r.json());
        } catch (e) {
            data = { dreams, exported_at: new Date().toISOString() };
        }
    } else {
        data = { dreams, exported_at: new Date().toISOString() };
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dream-journal-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Dreams exported');
});

document.getElementById('btn-recenter')?.addEventListener('click', () => {
    loadDreamMap();
});

// --- Utilities ---
function resetForm() {
    document.getElementById('dream-form').reset();
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
    document.getElementById('dream-mood').value = '';
    initDateDefault();
}

function formatDate(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}
