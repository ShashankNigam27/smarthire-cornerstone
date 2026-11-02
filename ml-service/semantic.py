"""SBERT semantic similarity (FR4).

TF-IDF only sees shared words. A sentence-embedding model also sees shared meaning ("led a team of 5 engineers" is close to
"management experience"). The model is all-MiniLM-L6-v2 (384 dimensions, about 80 MB, runs on CPU).

The model reads at most about 256 word pieces at a time, so a resume is split into chunks, each chunk is embedded, and the
chunk embeddings are averaged into one vector for the document. The job description is treated the same way and its vector is
cached, because every resume in a job is compared against the same description.

If the model cannot be loaded (no network on first run, not installed, or SBERT_ENABLED=0) everything keeps working: the text
score falls back to TF-IDF alone and the response says the semantic part was not used.
"""

from __future__ import annotations

import hashlib
import logging
import os
import threading
import time
from collections import OrderedDict

import numpy as np

log = logging.getLogger("semantic")

MODEL_NAME = os.environ.get("SBERT_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
ENABLED = os.environ.get("SBERT_ENABLED", "1") != "0"
CHUNK_WORDS = 160  # stays under the model's 256 word-piece limit for normal text
MAX_CHUNKS = 16  # bounds the work for a very long document
RETRY_AFTER_SECONDS = 300  # after a failed load, try again no sooner than this

# Averaged over a whole document, the cosine between a resume and a job description for this model sits in a band: about 0.23
# for an unrelated resume (chef, nurse, retail), about 0.50 for a neighbouring field (a software developer against a data
# analyst role), and 0.63 to 0.74 for real analyst resumes. These two constants stretch that band onto 0-100 the same way
# TEXT_SIM_FULL does for TF-IDF. They are chosen from those measurements, not trained, and the evaluation set should re-tune them.
SEMANTIC_LOW = 0.25
SEMANTIC_HIGH = 0.75

_lock = threading.Lock()
_encode_lock = threading.Lock()
_model = None
_failed_at: float | None = None
_failure: str | None = None
_cache: OrderedDict[str, np.ndarray] = OrderedDict()
_CACHE_SIZE = 64


def status() -> str:
    """'ready', 'loading' (not tried yet), or 'unavailable'."""
    if not ENABLED:
        return "unavailable"
    if _model is not None:
        return "ready"
    return "unavailable" if _failed_at is not None else "loading"


def failure_reason() -> str | None:
    return _failure if not ENABLED else _failure


def _load():
    """Load the model once. Returns it, or None if it cannot be loaded."""
    global _model, _failed_at, _failure
    if not ENABLED:
        return None
    if _model is not None:
        return _model
    with _lock:
        if _model is not None:
            return _model
        if _failed_at is not None and time.time() - _failed_at < RETRY_AFTER_SECONDS:
            return None
        try:
            from sentence_transformers import SentenceTransformer

            _model = SentenceTransformer(MODEL_NAME, device="cpu")
            _failed_at = None
            _failure = None
            log.info("SBERT model %s loaded", MODEL_NAME)
        except Exception as exc:  # no package, no network on first run, corrupt cache: all mean "run without it"
            _failed_at = time.time()
            _failure = f"{type(exc).__name__}: {exc}"
            log.warning("SBERT unavailable, using TF-IDF only (%s)", _failure)
            return None
    return _model


def warm_up() -> None:
    """Load the model (and run it once) so the first resume does not pay for it."""
    model = _load()
    if model is not None:
        with _encode_lock:
            model.encode(["warm up"], show_progress_bar=False)


def chunks(text: str) -> list[str]:
    """Split text into pieces of at most CHUNK_WORDS words, keeping lines together where possible."""
    pieces: list[str] = []
    current: list[str] = []
    count = 0
    for line in text.splitlines():
        words = line.split()
        if not words:
            continue
        if len(words) > CHUNK_WORDS:  # one very long line: cut it by words
            if current:
                pieces.append(" ".join(current))
                current, count = [], 0
            for i in range(0, len(words), CHUNK_WORDS):
                pieces.append(" ".join(words[i : i + CHUNK_WORDS]))
            continue
        if count + len(words) > CHUNK_WORDS and current:
            pieces.append(" ".join(current))
            current, count = [], 0
        current.extend(words)
        count += len(words)
    if current:
        pieces.append(" ".join(current))
    return pieces[:MAX_CHUNKS]


def _embed(model, text: str) -> np.ndarray | None:
    parts = chunks(text)
    if not parts:
        return None
    with _encode_lock:
        vectors = model.encode(parts, normalize_embeddings=True, show_progress_bar=False, convert_to_numpy=True)
    mean = np.mean(vectors, axis=0)
    norm = float(np.linalg.norm(mean))
    return mean / norm if norm else None


def _embed_cached(model, text: str) -> np.ndarray | None:
    key = hashlib.sha1(text.encode("utf-8")).hexdigest()
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    vec = _embed(model, text)
    if vec is not None:
        _cache[key] = vec
        while len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)
    return vec


def cosine(jd_text: str, resume_text: str) -> float | None:
    """Cosine similarity of the two documents' embeddings, or None if the model is unavailable or a text is empty."""
    model = _load()
    if model is None:
        return None
    try:
        a = _embed_cached(model, jd_text)
        b = _embed(model, resume_text)
    except Exception as exc:  # a failure on one resume must not fail the whole analysis
        log.warning("SBERT failed on one document (%s: %s)", type(exc).__name__, exc)
        return None
    if a is None or b is None:
        return None
    return float(np.dot(a, b))


def to_score(cos: float) -> int:
    """Stretch the cosine band [SEMANTIC_LOW, SEMANTIC_HIGH] onto 0-100."""
    return int(round(100 * min(1.0, max(0.0, (cos - SEMANTIC_LOW) / (SEMANTIC_HIGH - SEMANTIC_LOW)))))
