"""Memory retrieval using TF-IDF similarity."""
from __future__ import annotations

import logging
import re
from typing import List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database.models import Memory
from schemas.models import MemoryOut

logger = logging.getLogger(__name__)

_STOPWORDS = frozenset(
    {
        "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
        "of", "with", "by", "from", "is", "it", "this", "that", "was", "are",
        "be", "as", "i", "you", "we", "he", "she", "they", "my", "your",
        "his", "her", "its", "our", "their", "what", "which", "who", "how",
        "when", "where", "why", "not", "no", "so", "if", "do", "did", "does",
        "have", "has", "had", "can", "will", "would", "could", "should", "may",
        "might", "shall", "been", "being", "about", "into", "than", "then",
        "there", "here", "also", "just", "up", "out", "more", "some", "any",
    }
)


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-z]+", text.lower())
    return {w for w in words if len(w) > 2 and w not in _STOPWORDS}


class MemoryRetriever:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def retrieve_relevant(
        self,
        query: str,
        current_conversation_id: str,
        limit: int = 5,
    ) -> List[Memory]:
        """Return most semantically relevant memories for a query using TF-IDF."""
        result = await self._session.execute(
            select(Memory).order_by(Memory.created_at.desc()).limit(500)
        )
        all_memories: List[Memory] = list(result.scalars().all())

        if not all_memories:
            return []

        if len(all_memories) < 2:
            # Keyword matching fallback
            return self._keyword_match(query, all_memories, limit)

        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            from sklearn.metrics.pairwise import cosine_similarity
            import numpy as np

            corpus = [m.content for m in all_memories]
            vectorizer = TfidfVectorizer(
                stop_words="english",
                max_features=5000,
                ngram_range=(1, 2),
            )
            tfidf_matrix = vectorizer.fit_transform(corpus)
            query_vec = vectorizer.transform([query])
            similarities = cosine_similarity(query_vec, tfidf_matrix).flatten()

            top_indices = np.argsort(similarities)[::-1][:limit]
            # Only return memories with meaningful similarity score
            relevant = [
                all_memories[i]
                for i in top_indices
                if similarities[i] > 0.05
            ]
            return relevant

        except Exception as exc:
            logger.warning("TF-IDF retrieval failed, falling back to keyword match: %s", exc)
            return self._keyword_match(query, all_memories, limit)

    def _keyword_match(
        self, query: str, memories: List[Memory], limit: int
    ) -> List[Memory]:
        query_tokens = _tokenize(query)
        scored = []
        for mem in memories:
            mem_tokens = _tokenize(mem.content + " " + mem.keywords)
            overlap = len(query_tokens & mem_tokens)
            if overlap > 0:
                scored.append((overlap, mem))
        scored.sort(key=lambda x: x[0], reverse=True)
        return [m for _, m in scored[:limit]]

    async def get_memory_timeline(self, limit: int = 50) -> List[MemoryOut]:
        result = await self._session.execute(
            select(Memory).order_by(Memory.created_at.desc()).limit(limit)
        )
        memories = result.scalars().all()
        return [
            MemoryOut(
                id=m.id,
                content=m.content,
                keywords=m.keywords,
                created_at=m.created_at,
                conversation_id=m.conversation_id,
            )
            for m in memories
        ]
