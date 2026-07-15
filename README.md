# Dream Journal Pattern Finder

Log your dreams daily, and over time it uses NLP to find recurring themes, symbols,
emotional arcs, and connections you'd never notice. Generates a visual "dream map"
of your subconscious.

## Architecture

```
frontend/          - Vanilla HTML/CSS/JS with D3.js visualizations
backend/           - FastAPI + SQLite + NLP analysis
```

## Quick Start

### Frontend Only (localStorage mode)
Just open `frontend/index.html` in a browser. Dreams are stored locally and basic
visualizations work without the backend.

### Full Stack (with NLP analysis)

```bash
# Install Python dependencies
pip install -r requirements.txt

# Download NLTK data (first time only)
python -c "import nltk; nltk.download('punkt'); nltk.download('stopwords'); nltk.download('averaged_perceptron_tagger'); nltk.download('punkt_tab'); nltk.download('averaged_perceptron_tagger_eng')"

# Start the backend
cd backend
uvicorn main:app --reload --port 8000

# Open frontend/index.html in your browser
```

## Features

- **Dream Logging**: Text entry with date, mood tags, characters, locations, objects
- **NLP Analysis**: TF-IDF keyword extraction, sentiment tracking, recurring symbol detection, theme clustering
- **Visualizations**:
  - Word cloud of common dream elements
  - Mood timeline over months
  - Network graph of connected symbols
  - Dream calendar with colored mood dots
  - Force-directed dream map showing theme connections
- **Export**: Full SQLite database, JSON export
- **Offline**: Works without backend using localStorage

## Tech Stack

- **Frontend**: HTML5, CSS3, JavaScript (ES6+), D3.js, d3-cloud
- **Backend**: Python, FastAPI, scikit-learn, NLTK, TextBlob
- **Database**: SQLite
- **Vibe**: Mystical purple/indigo, ambient particles, soft glows
