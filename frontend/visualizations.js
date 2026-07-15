/**
 * Dream Journal Visualizations
 * All the D3.js-powered charts: word cloud, mood timeline, calendar, and the dream map.
 * Each visualization adapts to both backend (NLP) data and offline (local) data.
 */

// Color mapping for moods - consistent across all visualizations
const MOOD_COLORS = {
    peaceful: '#60d394',
    exciting: '#f7b32b',
    surreal: '#a78bfa',
    anxious: '#f97316',
    nightmare: '#ef4444',
};

// --- Word Cloud ---
// Uses d3-cloud layout. Words sized by TF-IDF score (backend) or frequency (offline).

function renderWordCloud(keywords) {
    const container = document.getElementById('wordcloud-container');
    container.innerHTML = '';

    if (!keywords || keywords.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Log more dreams to generate a word cloud...</p>';
        return;
    }

    const width = container.clientWidth || 600;
    const height = 250;

    // Scale word sizes based on score
    const maxScore = Math.max(...keywords.map(k => k.score));
    const sizeScale = d3.scaleLinear()
        .domain([0, maxScore])
        .range([12, 48]);

    const words = keywords.slice(0, 40).map(k => ({
        text: k.word,
        size: sizeScale(k.score),
        frequency: k.frequency,
    }));

    // Purple palette for word colors
    const colorScale = d3.scaleLinear()
        .domain([0, words.length])
        .range(['#c084fc', '#6d28d9']);

    const layout = d3.layout.cloud()
        .size([width, height])
        .words(words)
        .padding(4)
        .rotate(() => (Math.random() > 0.7 ? 90 : 0))
        .fontSize(d => d.size)
        .on('end', drawWords);

    layout.start();

    function drawWords(words) {
        const svg = d3.select(container)
            .append('svg')
            .attr('width', width)
            .attr('height', height);

        const g = svg.append('g')
            .attr('transform', `translate(${width/2}, ${height/2})`);

        g.selectAll('text')
            .data(words)
            .enter()
            .append('text')
            .style('font-size', d => `${d.size}px`)
            .style('font-family', 'Segoe UI, sans-serif')
            .style('fill', (d, i) => colorScale(i))
            .style('opacity', 0.85)
            .style('cursor', 'default')
            .attr('text-anchor', 'middle')
            .attr('transform', d => `translate(${d.x}, ${d.y}) rotate(${d.rotate})`)
            .text(d => d.text)
            .on('mouseover', function() {
                d3.select(this).style('opacity', 1).style('font-weight', 'bold');
            })
            .on('mouseout', function() {
                d3.select(this).style('opacity', 0.85).style('font-weight', 'normal');
            });
    }
}

// Offline version - just counts word frequency from local dreams
function renderOfflineWordCloud() {
    const dreams = JSON.parse(localStorage.getItem('dreams') || '[]');
    if (dreams.length === 0) {
        renderWordCloud([]);
        return;
    }

    // Simple word frequency (poor man's TF-IDF)
    const stopwords = new Set(['the', 'a', 'an', 'is', 'was', 'were', 'are', 'been',
        'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
        'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought', 'used',
        'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as', 'into',
        'through', 'during', 'before', 'after', 'above', 'below', 'between',
        'and', 'but', 'or', 'nor', 'not', 'so', 'yet', 'both', 'either', 'neither',
        'i', 'me', 'my', 'we', 'us', 'you', 'your', 'he', 'him', 'his', 'she',
        'her', 'it', 'its', 'they', 'them', 'their', 'this', 'that', 'these',
        'there', 'then', 'than', 'when', 'where', 'which', 'who', 'what', 'how',
        'all', 'each', 'every', 'some', 'any', 'few', 'more', 'most', 'other',
        'dream', 'dreaming', 'like', 'just', 'really', 'very', 'much', 'back',
        'went', 'going', 'got', 'get', 'one', 'two', 'also', 'something']);

    const wordCounts = {};
    dreams.forEach(dream => {
        const words = dream.text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/);
        words.forEach(word => {
            if (word.length > 2 && !stopwords.has(word)) {
                wordCounts[word] = (wordCounts[word] || 0) + 1;
            }
        });
    });

    const keywords = Object.entries(wordCounts)
        .filter(([_, count]) => count >= 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40)
        .map(([word, count]) => ({
            word,
            score: count / dreams.length,
            frequency: count,
        }));

    renderWordCloud(keywords);
}


// --- Mood Timeline ---
// Line chart showing emotional arc over time

function renderMoodTimeline(timeline) {
    const container = document.getElementById('mood-timeline-container');
    container.innerHTML = '';

    if (!timeline || timeline.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Your emotional arc will appear here...</p>';
        return;
    }

    const width = container.clientWidth || 600;
    const height = 200;
    const margin = { top: 20, right: 20, bottom: 30, left: 40 };

    const svg = d3.select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', height);

    const g = svg.append('g')
        .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    // Scales
    const x = d3.scaleTime()
        .domain(d3.extent(timeline, d => new Date(d.date)))
        .range([0, innerWidth]);

    const y = d3.scaleLinear()
        .domain([-1, 1])
        .range([innerHeight, 0]);

    // Axes
    g.append('g')
        .attr('transform', `translate(0, ${innerHeight})`)
        .call(d3.axisBottom(x).ticks(5))
        .selectAll('text')
        .style('fill', '#9b8abf')
        .style('font-size', '10px');

    g.append('g')
        .call(d3.axisLeft(y).ticks(5).tickFormat(d => {
            if (d === 1) return 'positive';
            if (d === -1) return 'negative';
            if (d === 0) return 'neutral';
            return '';
        }))
        .selectAll('text')
        .style('fill', '#9b8abf')
        .style('font-size', '10px');

    // Style axis lines
    g.selectAll('.domain, .tick line')
        .style('stroke', '#2a1f4e');

    // Zero line
    g.append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', y(0))
        .attr('y2', y(0))
        .style('stroke', '#2a1f4e')
        .style('stroke-dasharray', '4,4');

    // Area fill under the line
    const area = d3.area()
        .x(d => x(new Date(d.date)))
        .y0(y(0))
        .y1(d => y(d.composite_score || d.polarity || 0))
        .curve(d3.curveCardinal);

    // Gradient for area
    const defs = svg.append('defs');
    const gradient = defs.append('linearGradient')
        .attr('id', 'mood-gradient')
        .attr('x1', '0%').attr('y1', '0%')
        .attr('x2', '0%').attr('y2', '100%');

    gradient.append('stop').attr('offset', '0%').attr('stop-color', '#8b5cf6').attr('stop-opacity', 0.3);
    gradient.append('stop').attr('offset', '100%').attr('stop-color', '#8b5cf6').attr('stop-opacity', 0);

    g.append('path')
        .datum(timeline)
        .attr('fill', 'url(#mood-gradient)')
        .attr('d', area);

    // Line
    const line = d3.line()
        .x(d => x(new Date(d.date)))
        .y(d => y(d.composite_score || d.polarity || 0))
        .curve(d3.curveCardinal);

    g.append('path')
        .datum(timeline)
        .attr('fill', 'none')
        .attr('stroke', '#a78bfa')
        .attr('stroke-width', 2)
        .attr('d', line);

    // Data points colored by mood
    g.selectAll('.point')
        .data(timeline)
        .enter()
        .append('circle')
        .attr('cx', d => x(new Date(d.date)))
        .attr('cy', d => y(d.composite_score || d.polarity || 0))
        .attr('r', 4)
        .attr('fill', d => MOOD_COLORS[d.mood] || '#a78bfa')
        .attr('stroke', '#1a1035')
        .attr('stroke-width', 1.5)
        .style('cursor', 'pointer')
        .append('title')
        .text(d => `${d.date}: ${d.mood}`);
}

function renderOfflineMoodTimeline() {
    const dreams = JSON.parse(localStorage.getItem('dreams') || '[]');
    if (dreams.length === 0) {
        renderMoodTimeline([]);
        return;
    }

    // Simple mood-to-score mapping for offline mode
    const moodScores = {
        peaceful: 0.8, exciting: 0.6, surreal: 0.2, anxious: -0.4, nightmare: -0.8
    };

    const timeline = dreams
        .sort((a, b) => new Date(a.dream_date) - new Date(b.dream_date))
        .map(d => ({
            date: d.dream_date,
            mood: d.mood,
            composite_score: moodScores[d.mood] || 0,
        }));

    renderMoodTimeline(timeline);
}


// --- Dream Calendar ---
// GitHub-style contribution graph but for dreams, colored by mood

function renderCalendar() {
    const container = document.getElementById('calendar-container');
    container.innerHTML = '';

    const dreams = JSON.parse(localStorage.getItem('dreams') || '[]');

    // Build a map of date -> mood
    const dreamMap = {};
    dreams.forEach(d => {
        dreamMap[d.dream_date] = d.mood;
    });

    const width = container.clientWidth || 800;
    const cellSize = 14;
    const cellGap = 3;

    // Show last 6 months
    const today = new Date();
    const startDate = new Date(today);
    startDate.setMonth(startDate.getMonth() - 6);
    startDate.setDate(1);

    const svg = d3.select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', 140);

    const g = svg.append('g')
        .attr('transform', 'translate(40, 20)');

    // Generate all days in range
    const days = [];
    const current = new Date(startDate);
    while (current <= today) {
        days.push(new Date(current));
        current.setDate(current.getDate() + 1);
    }

    // Position: x by week, y by day of week
    const weekOffset = d3.timeWeek.count(startDate, startDate);

    g.selectAll('.day')
        .data(days)
        .enter()
        .append('rect')
        .attr('class', 'day')
        .attr('x', d => d3.timeWeek.count(startDate, d) * (cellSize + cellGap))
        .attr('y', d => d.getDay() * (cellSize + cellGap))
        .attr('width', cellSize)
        .attr('height', cellSize)
        .attr('rx', 3)
        .attr('fill', d => {
            const dateStr = d.toISOString().split('T')[0];
            const mood = dreamMap[dateStr];
            return mood ? MOOD_COLORS[mood] : '#1a1035';
        })
        .attr('stroke', d => {
            const dateStr = d.toISOString().split('T')[0];
            return dreamMap[dateStr] ? 'none' : '#2a1f4e';
        })
        .attr('stroke-width', 0.5)
        .style('opacity', d => {
            const dateStr = d.toISOString().split('T')[0];
            return dreamMap[dateStr] ? 0.85 : 0.4;
        })
        .append('title')
        .text(d => {
            const dateStr = d.toISOString().split('T')[0];
            const mood = dreamMap[dateStr];
            return mood ? `${dateStr}: ${mood}` : dateStr;
        });

    // Month labels
    const months = d3.timeMonths(startDate, today);
    g.selectAll('.month-label')
        .data(months)
        .enter()
        .append('text')
        .attr('x', d => d3.timeWeek.count(startDate, d) * (cellSize + cellGap))
        .attr('y', -5)
        .text(d => d3.timeFormat('%b')(d))
        .style('fill', '#9b8abf')
        .style('font-size', '10px');

    // Day labels
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    g.selectAll('.day-label')
        .data([1, 3, 5])  // Only show Mon, Wed, Fri to avoid clutter
        .enter()
        .append('text')
        .attr('x', -35)
        .attr('y', d => d * (cellSize + cellGap) + cellSize - 2)
        .text(d => dayLabels[d])
        .style('fill', '#6b5a8f')
        .style('font-size', '9px');
}


// --- Force-Directed Dream Map ---
// force-directed graph using d3-force - nodes repel, shared dreams pull them together

function renderForceGraph(data) {
    const container = document.getElementById('dreammap-container');
    container.innerHTML = '';

    if (!data.nodes || data.nodes.length === 0) {
        renderEmptyDreamMap();
        return;
    }

    const width = container.clientWidth || 800;
    const height = 500;

    const svg = d3.select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', height);

    // Glow filter for nodes
    const defs = svg.append('defs');
    const filter = defs.append('filter').attr('id', 'glow');
    filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'coloredBlur');
    const feMerge = filter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Force simulation
    const simulation = d3.forceSimulation(data.nodes)
        .force('link', d3.forceLink(data.links)
            .id(d => d.id)
            .distance(d => 100 - d.weight * 20)  // stronger connections = closer
            .strength(d => d.strength || 0.3))
        .force('charge', d3.forceManyBody()
            .strength(-150))  // nodes repel each other
        .force('center', d3.forceCenter(width / 2, height / 2))
        .force('collision', d3.forceCollide().radius(d => d.size + 5));

    // Draw links
    const link = svg.append('g')
        .selectAll('line')
        .data(data.links)
        .enter()
        .append('line')
        .attr('stroke', '#4c1d95')
        .attr('stroke-opacity', d => 0.3 + d.weight * 0.2)
        .attr('stroke-width', d => 1 + d.weight);

    // Draw nodes
    const node = svg.append('g')
        .selectAll('g')
        .data(data.nodes)
        .enter()
        .append('g')
        .call(d3.drag()
            .on('start', dragstarted)
            .on('drag', dragged)
            .on('end', dragended));

    // Node circles with glow
    node.append('circle')
        .attr('r', d => d.size || 8)
        .attr('fill', (d, i) => {
            // Gradient of purples based on frequency
            const colors = ['#c084fc', '#a78bfa', '#8b5cf6', '#7c3aed', '#6d28d9'];
            return colors[i % colors.length];
        })
        .attr('stroke', '#e8e0f5')
        .attr('stroke-width', 1)
        .attr('stroke-opacity', 0.3)
        .style('filter', 'url(#glow)')
        .style('cursor', 'pointer');

    // Node labels
    node.append('text')
        .text(d => d.id)
        .attr('dx', d => (d.size || 8) + 4)
        .attr('dy', 4)
        .style('font-size', '11px')
        .style('fill', '#e8e0f5')
        .style('opacity', 0.8)
        .style('pointer-events', 'none');

    // Hover effects
    node.on('mouseover', function(event, d) {
        d3.select(this).select('circle')
            .transition().duration(200)
            .attr('r', (d.size || 8) * 1.3)
            .attr('stroke-opacity', 0.8);
        d3.select(this).select('text')
            .transition().duration(200)
            .style('opacity', 1)
            .style('font-weight', 'bold');

        // Highlight connected links
        link.style('stroke-opacity', l =>
            (l.source.id === d.id || l.target.id === d.id) ? 0.8 : 0.1
        );
    }).on('mouseout', function(event, d) {
        d3.select(this).select('circle')
            .transition().duration(200)
            .attr('r', d.size || 8)
            .attr('stroke-opacity', 0.3);
        d3.select(this).select('text')
            .transition().duration(200)
            .style('opacity', 0.8)
            .style('font-weight', 'normal');

        link.style('stroke-opacity', l => 0.3 + l.weight * 0.2);
    });

    // Simulation tick - update positions
    simulation.on('tick', () => {
        link
            .attr('x1', d => d.source.x)
            .attr('y1', d => d.source.y)
            .attr('x2', d => d.target.x)
            .attr('y2', d => d.target.y);

        node.attr('transform', d => {
            // Keep nodes within bounds
            d.x = Math.max(20, Math.min(width - 20, d.x));
            d.y = Math.max(20, Math.min(height - 20, d.y));
            return `translate(${d.x}, ${d.y})`;
        });
    });

    // Drag handlers
    function dragstarted(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
    }

    function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
    }

    function dragended(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
    }
}

// Offline dream map - uses simple word co-occurrence without NLP
function renderOfflineDreamMap() {
    const dreams = JSON.parse(localStorage.getItem('dreams') || '[]');

    if (dreams.length < 2) {
        const container = document.getElementById('dreammap-container');
        container.innerHTML = `
            <div class="placeholder-text" style="padding: 100px 20px; text-align: center;">
                Log at least 2 dreams to start building your dream map.<br>
                The constellation forms as patterns emerge from your entries.
            </div>`;
        return;
    }

    // Simple co-occurrence analysis without backend NLP
    const stopwords = new Set(['the', 'a', 'an', 'is', 'was', 'were', 'are', 'i',
        'me', 'my', 'we', 'you', 'he', 'she', 'it', 'they', 'and', 'but', 'or',
        'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'into',
        'that', 'this', 'there', 'then', 'had', 'have', 'has', 'been', 'being',
        'would', 'could', 'should', 'will', 'just', 'like', 'very', 'really',
        'so', 'not', 'no', 'all', 'some', 'one', 'two', 'up', 'out', 'about']);

    const wordFreq = {};
    const coOccurrences = {};
    const dreamWords = [];

    dreams.forEach(dream => {
        const words = [...new Set(
            dream.text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/)
                .filter(w => w.length > 3 && !stopwords.has(w))
        )];
        dreamWords.push(words);
        words.forEach(w => { wordFreq[w] = (wordFreq[w] || 0) + 1; });
    });

    // Only keep words appearing 2+ times
    const significantWords = Object.entries(wordFreq)
        .filter(([_, count]) => count >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([word]) => word);

    const sigSet = new Set(significantWords);

    // Build co-occurrence
    dreamWords.forEach(words => {
        const relevant = words.filter(w => sigSet.has(w));
        for (let i = 0; i < relevant.length; i++) {
            for (let j = i + 1; j < relevant.length; j++) {
                const key = [relevant[i], relevant[j]].sort().join('|');
                coOccurrences[key] = (coOccurrences[key] || 0) + 1;
            }
        }
    });

    // Build graph data
    const nodeSet = new Set();
    const links = Object.entries(coOccurrences)
        .filter(([_, weight]) => weight >= 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([key, weight]) => {
            const [source, target] = key.split('|');
            nodeSet.add(source);
            nodeSet.add(target);
            return { source, target, weight, strength: Math.min(1, weight / 3) };
        });

    const nodes = [...nodeSet].map(id => ({
        id,
        frequency: wordFreq[id],
        size: Math.min(25, 8 + wordFreq[id] * 2),
    }));

    if (nodes.length > 0) {
        renderForceGraph({ nodes, links });
    } else {
        renderEmptyDreamMap();
    }
}

// Expose renderEmptyDreamMap for use in app.js
function renderEmptyDreamMap() {
    const container = document.getElementById('dreammap-container');
    container.innerHTML = `
        <div class="placeholder-text" style="padding: 100px 20px; text-align: center;">
            Your dream map will form as you log more dreams.<br>
            Symbols that appear together will be drawn closer in the constellation.
        </div>`;
}
