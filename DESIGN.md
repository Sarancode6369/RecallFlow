# RecallFlow + MIMO — Simple System Design

A clear and simple guide to how **RecallFlow** (AI Research Assistant) and **MIMO** (Interactive Robot Mascot) work.

---

## 1. What is this project?

RecallFlow is an AI research assistant with two superpowers:
1. **Live Web Search**: Uses Tavily API to get real, updated facts and citations (no hallucinated URLs or fake papers).
2. **Persistent Memory**: Saves your chats and remembers past topics (e.g., *"What did we discuss about Python yesterday?"*).

On top of the chat is **MIMO**, an animated robot companion that:
- Turns its head and eyes to follow your mouse.
- Walks toward your mouse across the screen.
- Speaks in both **English** and **Tamil** (தமிழ்).
- Shows live robot expressions (thinking, searching, happy, speaking, etc.).

---

## 2. High-Level Architecture

```mermaid
flowchart TD
    User([User]) <--> Frontend[React + Vite Frontend]
    Frontend <--> Backend[FastAPI Python Backend]
    
    subgraph Backend Services
        Backend <--> Groq[Groq AI LLM]
        Backend <--> Tavily[Tavily Web Search]
        Backend <--> SQLite[(SQLite Database)]
    end
```

---

## 3. Tech Stack

- **Frontend**: React 19, Vite, Vanilla SVG & CSS Animations.
- **Backend**: Python 3.13, FastAPI, SQLAlchemy, Pydantic.
- **AI / LLM**: Groq API (`openai/gpt-oss-120b` with fallbacks).
- **Web Search**: Tavily Search API.
- **Database**: SQLite (`recallflow.db`).
- **Voice / TTS**: Web Speech API (English & Tamil).

---

## 4. MIMO Robot Features

### A. Mouse & Eye Tracking
- **360° Head Turn**: As you move your mouse, MIMO's head smoothly rotates towards the cursor using `requestAnimationFrame`.
- **Pupil Following**: MIMO’s pupils and eye highlights move in the direction of your cursor.
- **Natural Blinking**: Blinks automatically every 3 to 5 seconds.

### B. Walking Animation
- When the mouse moves away, MIMO turns to face that direction (`left` or `right`).
- MIMO walks towards your mouse: legs swing back and forth, arms swing opposite, and the body bobs gently.
- Stops cleanly when it reaches your cursor and stays inside the top header boundary.

### C. Robot States & Expressions

| State | Eyes | Glow Color | When it happens |
| :--- | :--- | :--- | :--- |
| **Idle / Ready** | Happy curves | Blue (`#4f8ef7`) | Waiting for user input |
| **Typing** | Focused lines | Purple (`#7c5cbf`) | User is typing in the box |
| **Listening** | Wide round | Green (`#4ade80`) | Mic button is active |
| **Searching** | Radar scan | Cyan (`#38bdf8`) | Tavily web search is running |
| **Thinking** | Wondering squint | Yellow (`#fbbf24`) | AI is reasoning |
| **Speaking** | Talking mouth | Blue (`#4f8ef7`) | Voice is reading answer |
| **Happy** | Star squint | Green (`#4ade80`) | Search & citation completed |
| **Error** | Sad eyes | Red (`#f87171`) | Network or API issue |

---

## 5. Tamil & English Voice Support

- **Language Button**: A one-click toggle in the chat box (`EN` / `தமிழ்` / `AUTO`).
- **Auto-Detection**: Automatically detects Tamil letters (`[\u0B80-\u0BFF]`).
- **Tamil TTS**: Uses Tamil system voice (`ta-IN`) when available.
- **Graceful Fallback**: If the computer doesn't have a Tamil voice installed, it falls back to English without crashing.

---

## 6. How the AI Works (Agent Workflow)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant App as Frontend
    participant Agent as FastAPI Backend
    participant Tavily as Tavily Search
    participant Groq as Groq LLM

    User->>App: Types question ("Search latest AI papers")
    App->>Agent: Send message
    Agent->>Agent: Check SQLite memory for past context
    Agent->>Groq: Ask LLM (with web_search tool enabled)
    
    alt Needs external / recent facts?
        Groq->>Agent: Call tool: web_search(query)
        Agent->>Tavily: Search live web
        Tavily-->>Agent: Real links, snippets, publication dates
        Agent->>Groq: Return search data to LLM
        Groq-->>Agent: Final grounded response with citations
    else General explanation?
        Groq-->>Agent: Direct answer without search
    end

    Agent->>Agent: Save conversation & memories in SQLite
    Agent-->>App: Stream response + show clickable sources
    App-->>User: MIMO speaks and celebrates!
```

---

## 7. Database Design (SQLite)

### Tables

1. **`conversations`**:
   - `id` (Text, Primary Key)
   - `title` (Text)
   - `created_at`, `updated_at` (Timestamps in UTC)

2. **`messages`**:
   - `id` (Text, Primary Key)
   - `conversation_id` (Foreign Key $\to$ conversations)
   - `role` (`user` or `assistant`)
   - `content` (Message text)
   - `sources` (JSON array of search links)
   - `created_at` (Timestamp in UTC)

3. **`memories`**:
   - `id` (Text, Primary Key)
   - `conversation_id`, `message_id`
   - `content` (Extracted fact or summary)
   - `keywords` (Key topics for fast lookup)

---

## 8. Main API Endpoints

- `POST /api/chat`: Send message, get complete answer + sources.
- `POST /api/chat/stream`: Stream answer in real-time with status updates.
- `GET /api/conversations`: Get list of previous chat sessions.
- `DELETE /api/conversations/{id}`: Delete a chat and its messages.
- `GET /api/memory`: View all remembered facts.
- `GET /api/health`: Check if backend & database are healthy.

---

## 9. How to Run the Project

### Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate       # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
