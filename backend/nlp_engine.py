"""
NLP Engine for Dream Analysis
TF-IDF on dream text actually works surprisingly well for finding your 'signature' symbols.
The trick is treating each dream as a document and the whole journal as a corpus.
"""

import re
from collections import Counter, defaultdict
from itertools import combinations

import nltk
from nltk.tokenize import word_tokenize
from nltk.corpus import stopwords
from nltk.tag import pos_tag
from textblob import TextBlob
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.cluster import KMeans
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np


# Make sure NLTK data is available
try:
    nltk.data.find('tokenizers/punkt_tab')
except LookupError:
    nltk.download('punkt_tab', quiet=True)
try:
    nltk.data.find('corpora/stopwords')
except LookupError:
    nltk.download('stopwords', quiet=True)
try:
    nltk.data.find('taggers/averaged_perceptron_tagger_eng')
except LookupError:
    nltk.download('averaged_perceptron_tagger_eng', quiet=True)


# Custom dream stopwords - words that appear in most dream descriptions
# but don't tell us anything interesting about the dream content
DREAM_STOPWORDS = {
    'dream', 'dreaming', 'dreamed', 'dreamt', 'woke', 'sleep', 'sleeping',
    'remember', 'suddenly', 'somehow', 'seemed', 'like', 'felt', 'feeling',
    'got', 'went', 'going', 'came', 'thing', 'things', 'really', 'just',
    'started', 'began', 'could', 'would', 'something', 'someone', 'knew',
    'thought', 'looked', 'saw', 'said', 'told', 'asked', 'wanted',
    'trying', 'tried', 'back', 'around', 'still', 'also', 'even',
    'much', 'way', 'one', 'two', 'get', 'make', 'made', 'know',
}


class DreamAnalyzer:
    """
    The brain of the dream journal. Runs NLP analysis on dream text
    to find patterns, symbols, and connections across entries.
    """

    def __init__(self):
        self.stop_words = set(stopwords.words('english')).union(DREAM_STOPWORDS)
        self.vectorizer = TfidfVectorizer(
            max_features=200,
            stop_words=list(self.stop_words),
            ngram_range=(1, 2),  # catch "being chased" not just "chased"
            min_df=1,
            max_df=0.85,  # ignore words in >85% of dreams (too common)
        )

    def _clean_text(self, text: str) -> str:
        """Basic text cleanup without destroying dream-relevant punctuation."""
        text = text.lower()
        text = re.sub(r'[^\w\s\'-]', ' ', text)
        text = re.sub(r'\s+', ' ', text).strip()
        return text

    def _extract_nouns(self, text: str) -> list:
        """
        Pull out nouns - these are your dream symbols.
        Flying, water, teeth, house, mother - the stuff dream dictionaries love.
        """
        tokens = word_tokenize(text.lower())
        tagged = pos_tag(tokens)
        # NN = noun, NNS = plural noun, NNP = proper noun
        nouns = [
            word for word, tag in tagged
            if tag in ('NN', 'NNS', 'NNP', 'NNPS')
            and word not in self.stop_words
            and len(word) > 2
        ]
        return nouns

    def extract_keywords(self, texts: list) -> list:
        """
        TF-IDF keyword extraction. Each dream is a document, your journal is the corpus.
        High TF-IDF = appears a lot in specific dreams but not ALL dreams = interesting.
        """
        if not texts:
            return []

        cleaned = [self._clean_text(t) for t in texts]

        try:
            tfidf_matrix = self.vectorizer.fit_transform(cleaned)
        except ValueError:
            # Not enough text to analyze yet
            return []

        feature_names = self.vectorizer.get_feature_names_out()

        # Average TF-IDF score across all dreams for each term
        avg_scores = np.asarray(tfidf_matrix.mean(axis=0)).flatten()

        # Get top keywords sorted by average TF-IDF
        top_indices = avg_scores.argsort()[::-1][:50]

        keywords = []
        for idx in top_indices:
            score = float(avg_scores[idx])
            if score > 0:
                keywords.append({
                    "word": feature_names[idx],
                    "score": round(score, 4),
                    # How many dreams contain this word
                    "frequency": int((tfidf_matrix[:, idx] > 0).sum()),
                })

        return keywords

    def sentiment_timeline(self, dreams: list) -> list:
        """
        Track sentiment over time using TextBlob.
        Not perfect for dream text but catches the general emotional drift.
        Polarity: -1 (negative) to +1 (positive)
        Subjectivity: 0 (objective) to 1 (subjective) - dreams are always subjective lol
        """
        timeline = []
        for dream in dreams:
            blob = TextBlob(dream["text"])
            timeline.append({
                "date": dream["dream_date"],
                "mood": dream["mood"],
                "polarity": round(blob.sentiment.polarity, 3),
                "subjectivity": round(blob.sentiment.subjectivity, 3),
                # Combine tagged mood with computed sentiment for richer data
                "composite_score": self._mood_to_score(dream["mood"], blob.sentiment.polarity),
            })
        return timeline

    def _mood_to_score(self, mood: str, polarity: float) -> float:
        """
        Combine the user's mood tag with computed sentiment.
        Mood tags are more reliable for dreams since NLP sentiment
        doesn't always 'get' dream logic.
        """
        mood_scores = {
            "peaceful": 0.8,
            "exciting": 0.6,
            "surreal": 0.2,
            "anxious": -0.4,
            "nightmare": -0.8,
        }
        mood_score = mood_scores.get(mood, 0)
        # Weight: 60% user mood, 40% computed sentiment
        return round(mood_score * 0.6 + polarity * 0.4, 3)

    def find_recurring_symbols(self, dreams: list) -> list:
        """
        Find nouns that appear across multiple dreams.
        These are your recurring dream symbols - the things your subconscious
        keeps coming back to. Minimum 2 appearances to count.
        """
        symbol_occurrences = defaultdict(list)

        for dream in dreams:
            nouns = set(self._extract_nouns(dream["text"]))
            for noun in nouns:
                symbol_occurrences[noun].append({
                    "dream_id": dream["id"],
                    "date": dream["dream_date"],
                })

        # Only keep symbols that appear in 2+ dreams
        recurring = []
        for symbol, occurrences in symbol_occurrences.items():
            if len(occurrences) >= 2:
                recurring.append({
                    "symbol": symbol,
                    "count": len(occurrences),
                    "dreams": occurrences,
                    "first_seen": occurrences[0]["date"],
                    "last_seen": occurrences[-1]["date"],
                })

        # Sort by frequency - most recurring first
        recurring.sort(key=lambda x: x["count"], reverse=True)
        return recurring[:30]  # top 30 symbols

    def cluster_themes(self, dreams: list) -> list:
        """
        Group similar dreams using K-means on TF-IDF vectors.
        Discovers themes like 'chase dreams', 'water dreams', 'work anxiety dreams'.
        Number of clusters adapts to how many dreams you have.
        """
        if len(dreams) < 3:
            return [{"theme_id": 0, "dreams": [d["id"] for d in dreams], "top_words": []}]

        texts = [self._clean_text(d["text"]) for d in dreams]

        try:
            tfidf_matrix = self.vectorizer.fit_transform(texts)
        except ValueError:
            return []

        # Adaptive cluster count: sqrt(n) is a decent heuristic, min 2, max 8
        n_clusters = max(2, min(8, int(len(dreams) ** 0.5)))

        kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
        labels = kmeans.fit_predict(tfidf_matrix)

        feature_names = self.vectorizer.get_feature_names_out()

        themes = []
        for cluster_id in range(n_clusters):
            cluster_dreams = [
                dreams[i] for i in range(len(dreams)) if labels[i] == cluster_id
            ]
            if not cluster_dreams:
                continue

            # Get top words for this cluster from cluster center
            center = kmeans.cluster_centers_[cluster_id]
            top_word_indices = center.argsort()[::-1][:5]
            top_words = [feature_names[i] for i in top_word_indices]

            # Dominant mood in this cluster
            mood_counts = Counter(d["mood"] for d in cluster_dreams)
            dominant_mood = mood_counts.most_common(1)[0][0] if mood_counts else "unknown"

            themes.append({
                "theme_id": int(cluster_id),
                "top_words": top_words,
                "dominant_mood": dominant_mood,
                "dream_count": len(cluster_dreams),
                "dream_ids": [d["id"] for d in cluster_dreams],
                "date_range": {
                    "first": min(d["dream_date"] for d in cluster_dreams),
                    "last": max(d["dream_date"] for d in cluster_dreams),
                }
            })

        themes.sort(key=lambda x: x["dream_count"], reverse=True)
        return themes

    def find_connections(self, dreams: list) -> dict:
        """
        Build a network graph of symbol co-occurrences.
        If 'water' and 'drowning' appear in the same dream frequently,
        they get a strong link. This powers the force-directed dream map.
        """
        # Extract nouns from each dream
        dream_nouns = []
        all_nouns = Counter()

        for dream in dreams:
            nouns = set(self._extract_nouns(dream["text"]))
            dream_nouns.append(nouns)
            all_nouns.update(nouns)

        # Only consider nouns that appear in 2+ dreams (actually recurring)
        significant_nouns = {
            noun for noun, count in all_nouns.items() if count >= 2
        }

        if not significant_nouns:
            # Fall back to top nouns if nothing recurs yet
            significant_nouns = {noun for noun, _ in all_nouns.most_common(15)}

        # Build co-occurrence matrix
        co_occurrences = Counter()
        for nouns in dream_nouns:
            relevant = nouns.intersection(significant_nouns)
            for pair in combinations(sorted(relevant), 2):
                co_occurrences[pair] += 1

        # Create nodes (symbols) and links (co-occurrences)
        nodes = []
        node_set = set()

        for (a, b), weight in co_occurrences.most_common(50):
            node_set.add(a)
            node_set.add(b)

        for noun in node_set:
            nodes.append({
                "id": noun,
                "frequency": all_nouns[noun],
                "size": min(30, 8 + all_nouns[noun] * 3),  # visual size scaling
            })

        links = []
        for (source, target), weight in co_occurrences.most_common(50):
            if weight >= 1:  # at least 1 co-occurrence
                links.append({
                    "source": source,
                    "target": target,
                    "weight": weight,
                    "strength": min(1.0, weight / 3),  # normalize for d3-force
                })

        return {"nodes": nodes, "links": links}
