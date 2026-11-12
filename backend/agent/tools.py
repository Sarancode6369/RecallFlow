"""Tool definitions for RecallFlow agent."""
from __future__ import annotations

WEB_SEARCH_TOOL = {
    "type": "function",
    "function": {
        "name": "web_search",
        "description": (
            "Search the web for research papers, recent studies, news, current facts, "
            "market prices, and real-time information. Use this whenever the user asks for "
            "latest research, recent papers, current events, or information that requires live verification."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "The specific, targeted search query to find relevant information",
                }
            },
            "required": ["query"],
        },
    },
}
