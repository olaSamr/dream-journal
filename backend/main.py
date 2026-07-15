"""
Dream Journal Pattern Finder - Backend
FastAPI server that does the heavy NLP lifting on your dream entries.
Finds patterns your conscious mind would never catch.
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
import sqlite3
import json
import os

from nlp_engine import DreamAnalyzer

app = FastAPI(title="Dream Journal Pattern Finder", version="1.0.0")

# CORS - let the frontend talk to us from file:// or localhost
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = os.path.join(os.path.dirname(__file__), "dreams.db")
analyzer = DreamAnalyzer()


# --- Models ---

class DreamEntry(BaseModel):
    """A single dream log entry. The raw material of your subconscious."""
    text: str
    dream_date: str  # ISO format date string
    mood: str  # peaceful, anxious, exciting, surreal, nightmare
    characters: Optional[str] = ""
    locations: Optional[str] = ""
    objects: Optional[str] = ""


class DreamResponse(BaseModel):
    id: int
    text: str
    dream_date: str
    mood: str
    characters: str
    locations: str
    objects: str
    created_at: str


# --- Database setup ---

def get_db():
    """Get a database connection. SQLite is perfect for personal journals."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create tables if they don't exist. Simple schema for dream data."""
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS dreams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            text TEXT NOT NULL,
            dream_date TEXT NOT NULL,
            mood TEXT NOT NULL,
            characters TEXT DEFAULT '',
            locations TEXT DEFAULT '',
            objects TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now'))
        )
    """)
    # Analysis cache - so we don't re-run NLP on every request
    conn.execute("""
        CREATE TABLE IF NOT EXISTS analysis_cache (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            analysis_type TEXT NOT NULL,
            result_json TEXT NOT NULL,
            computed_at TEXT DEFAULT (datetime('now'))
        )
    """)
    conn.commit()
    conn.close()


init_db()


# --- Routes ---

@app.get("/")
def root():
    return {"message": "Dream Journal API", "status": "awake"}


@app.post("/dreams", response_model=DreamResponse)
def create_dream(dream: DreamEntry):
    """Log a new dream. Every entry is another data point for pattern detection."""
    conn = get_db()
    cursor = conn.execute(
        """INSERT INTO dreams (text, dream_date, mood, characters, locations, objects)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (dream.text, dream.dream_date, dream.mood,
         dream.characters or "", dream.locations or "", dream.objects or "")
    )
    dream_id = cursor.lastrowid
    conn.commit()

    # Invalidate analysis cache when new data comes in
    conn.execute("DELETE FROM analysis_cache")
    conn.commit()

    row = conn.execute("SELECT * FROM dreams WHERE id = ?", (dream_id,)).fetchone()
    conn.close()

    return dict(row)


@app.get("/dreams")
def get_dreams():
    """Get all dreams, newest first. Your dream timeline."""
    conn = get_db()
    rows = conn.execute("SELECT * FROM dreams ORDER BY dream_date DESC").fetchall()
    conn.close()
    return [dict(row) for row in rows]


@app.get("/dreams/{dream_id}")
def get_dream(dream_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM dreams WHERE id = ?", (dream_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Dream not found")
    return dict(row)


@app.delete("/dreams/{dream_id}")
def delete_dream(dream_id: int):
    conn = get_db()
    conn.execute("DELETE FROM dreams WHERE id = ?", (dream_id,))
    conn.execute("DELETE FROM analysis_cache")
    conn.commit()
    conn.close()
    return {"deleted": dream_id}


@app.get("/analysis/keywords")
def get_keywords():
    """
    TF-IDF keyword extraction across all dreams.
    Finds your 'signature' dream symbols - the things that keep showing up
    in YOUR specific dreamscape vs generic dream language.
    """
    conn = get_db()
    rows = conn.execute("SELECT text FROM dreams").fetchall()
    conn.close()

    if not rows:
        return {"keywords": [], "message": "No dreams logged yet"}

    texts = [row["text"] for row in rows]
    keywords = analyzer.extract_keywords(texts)
    return {"keywords": keywords}


@app.get("/analysis/sentiment")
def get_sentiment_timeline():
    """
    Sentiment tracking over time. Maps your emotional dream arc -
    are your dreams getting more positive? More turbulent?
    """
    conn = get_db()
    rows = conn.execute("SELECT text, dream_date, mood FROM dreams ORDER BY dream_date").fetchall()
    conn.close()

    if not rows:
        return {"timeline": [], "message": "No dreams logged yet"}

    timeline = analyzer.sentiment_timeline([dict(row) for row in rows])
    return {"timeline": timeline}


@app.get("/analysis/symbols")
def get_recurring_symbols():
    """
    Recurring symbol detection. Tracks nouns/entities that appear across
    multiple dreams. Water, teeth, flying, being chased - the classics,
    plus YOUR personal recurring imagery.
    """
    conn = get_db()
    rows = conn.execute("SELECT id, text, dream_date FROM dreams").fetchall()
    conn.close()

    if not rows:
        return {"symbols": [], "message": "No dreams logged yet"}

    symbols = analyzer.find_recurring_symbols([dict(row) for row in rows])
    return {"symbols": symbols}


@app.get("/analysis/themes")
def get_theme_clusters():
    """
    Theme clustering - groups similar dreams together using TF-IDF + cosine similarity.
    Discovers patterns like 'all your water dreams also involve anxiety'
    or 'flying dreams cluster with feelings of freedom'.
    """
    conn = get_db()
    rows = conn.execute("SELECT id, text, dream_date, mood FROM dreams").fetchall()
    conn.close()

    if not rows:
        return {"themes": [], "message": "No dreams logged yet"}

    themes = analyzer.cluster_themes([dict(row) for row in rows])
    return {"themes": themes}


@app.get("/analysis/connections")
def get_symbol_connections():
    """
    Network graph data - finds which symbols co-occur frequently.
    If 'water' and 'flying' appear in the same dreams often, they get linked.
    This is the data for the force-directed dream map.
    """
    conn = get_db()
    rows = conn.execute("SELECT id, text FROM dreams").fetchall()
    conn.close()

    if not rows:
        return {"nodes": [], "links": [], "message": "No dreams logged yet"}

    connections = analyzer.find_connections([dict(row) for row in rows])
    return connections


@app.get("/analysis/stats")
def get_stats():
    """Dashboard stats - the numbers behind your dream life."""
    conn = get_db()
    total = conn.execute("SELECT COUNT(*) as count FROM dreams").fetchone()["count"]
    moods = conn.execute(
        "SELECT mood, COUNT(*) as count FROM dreams GROUP BY mood ORDER BY count DESC"
    ).fetchall()

    # Longest streak calculation
    dates = conn.execute(
        "SELECT DISTINCT dream_date FROM dreams ORDER BY dream_date"
    ).fetchall()
    conn.close()

    streak = calculate_streak([row["dream_date"] for row in dates])

    return {
        "total_dreams": total,
        "mood_distribution": [dict(row) for row in moods],
        "longest_streak": streak,
        "current_streak": calculate_current_streak([row["dream_date"] for row in dates]),
    }


@app.get("/export")
def export_data():
    """Export all dream data as JSON. Your subconscious, portable."""
    conn = get_db()
    rows = conn.execute("SELECT * FROM dreams ORDER BY dream_date").fetchall()
    conn.close()
    return {"dreams": [dict(row) for row in rows], "exported_at": datetime.now().isoformat()}


def calculate_streak(dates: list) -> int:
    """Find the longest consecutive day streak of dream logging."""
    if not dates:
        return 0

    from datetime import timedelta
    parsed = sorted([date.fromisoformat(d) for d in dates])
    max_streak = 1
    current = 1

    for i in range(1, len(parsed)):
        if (parsed[i] - parsed[i-1]).days == 1:
            current += 1
            max_streak = max(max_streak, current)
        elif (parsed[i] - parsed[i-1]).days > 1:
            current = 1

    return max_streak


def calculate_current_streak(dates: list) -> int:
    """How many consecutive days ending today (or yesterday) you've logged."""
    if not dates:
        return 0

    from datetime import timedelta
    today = date.today()
    parsed = sorted([date.fromisoformat(d) for d in dates], reverse=True)

    # Check if most recent is today or yesterday
    if (today - parsed[0]).days > 1:
        return 0

    streak = 1
    for i in range(1, len(parsed)):
        if (parsed[i-1] - parsed[i]).days == 1:
            streak += 1
        else:
            break

    return streak
