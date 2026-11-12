# RecallFlow & MIMO — System Architecture & Design Document

> **RecallFlow** is an intelligent conversational research agent featuring persistent memory, live web search verification, and **MIMO**—an interactive robotic AI companion capable of 360-degree head rotation, autonomous mouse tracking, walking kinematics, and bilingual voice interaction (English & Tamil).

---

## 1. Executive Summary & Core Concept

RecallFlow addresses the two biggest weaknesses of generic LLM chatbots:
1. **Lack of Grounded, Timely Knowledge**: It utilizes **Tavily Live Search API** as its single external tool, strictly invoked via LLM function calling when real-time, dated, or research-level facts are required. Citations and sources are strictly extracted from real search results without fabrication.
2. **Ephemeral Context**: It persists conversations and structured memories into an indexed SQLite database, enabling cross-session recollection (e.g., *"What did I ask you yesterday?"*, *"Continue our discussion on neural networks"*).

Fronting the application is **MIMO**, an SVG-based interactive companion that reacts physically to user actions through smooth `requestAnimationFrame` kinematics, tracking the cursor, walking across its stage, expressing AI states, and speaking with bilingual speech synthesis.

```mermaid
graph TD
    User([User / Browser]) <-->|HTTP / SSE Streaming| API[FastAPI Application Layer]
    User <-->|Pointer & Audio Events| MIMO[MIMO Interactive Engine]
    
    subgraph Backend Core
        API --> Orchestrator[Agent Orchestrator]
        Orchestrator <--> Memory[Memory Retriever & Store]
        Orchestrator <--> LLM[Groq LLM Provider Multi-Model Fallback]
        Orchestrator <--> Search[Tavily Search Tool]
        Memory <--> DB[(SQLite Persistent Storage)]
    end
```

---

## 2. Technology Stack

| Layer | Technology | Key Libraries / Frameworks |
| :--- | :--- | :--- |
| **Frontend UI** | React 19, Vite 8, JavaScript | `zustand` (State), `react-markdown`, `remark-gfm`, `date-fns` |
| **Animation Engine** | Vanilla SVG + Web Animations API | `requestAnimationFrame` lerp interpolation, CSS keyframes |
| **Speech & Audio** | Browser Web Speech API | `SpeechSynthesis` (Bilingual EN/TA), `SpeechRecognition` |
| **Backend API** | Python 3.13, FastAPI | `pydantic`, `pydantic-settings`, `starlette` SSE streaming |
| **AI Inference** | Groq API (OpenAI Compatible) | Multi-model fallback: `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b` |
| **Web Search Tool**| Tavily Search API | Contextual snippets, real URL extraction, publication dates |
| **Database** | SQLite 3 via SQLAlchemy | ACID transactions, cascade deletions, timestamp indexing |

---

## 3. Interactive MIMO Companion Architecture

MIMO is rendered as a vector SVG entity driven entirely by hardware-accelerated direct DOM manipulation without triggering React component re-renders.

```mermaid
flowchart LR
    Mouse[Pointer / Touch Event] -->|Raw Coordinates| CoordHandler[handlePointerMove]
    CoordHandler -->|Clamped Parent Bounds| TargetRef[targetPosRef / eyeCoordsRef]
    TargetRef -->|60fps RAF Loop| Kinematics[Kinematics & Lerp Engine]
    Kinematics -->|translate3d| Wrapper[Position Wrapper]
    Kinematics -->|scaleX -1 / 1| BodyFlip[Body Orientation]
    Kinematics -->|harmonic sin| Limbs[Leg & Arm Swing]
    Kinematics -->|rotate / translate| HeadEyes[Head Rotation & Pupil Drift]
```

### 3.1 Kinematics & Tracking Mechanics

1. **360° Visual Head Rotation**:
   - The head group (`#headGroupRef`) rotates around the neck pivot $(80, 110)$.
   - Head rotation angle: $\theta = \Delta X_{\text{normalized}} \times 9.0^\circ$.
   - Horizontal and vertical head translation: $\Delta X \times 5.0\text{px}$, $\Delta Y \times 3.5\text{px}$.
   - Damping factor: Smooth exponential linear interpolation ($\text{lerp} = 0.08$) creates organic, lifelike responsiveness.

2. **Visor & Pupil Tracking**:
   - Both pupils (`#leftEyeRef`, `#rightEyeRef`) shift within the dark visor ellipse up to $\pm 7.0\text{px}$ horizontally and $\pm 5.0\text{px}$ vertically.
   - Dual catchlights track at an $85\%$ offset ratio, producing natural depth and parallax.

3. **Autonomous Walking & Cursor Following**:
   - When the cursor moves beyond the walking threshold ($> 18\text{px}$ distance), MIMO activates the walk cycle.
   - **Body Direction**: If moving right, $\text{scaleX}(1)$; if moving left, $\text{scaleX}(-1)$ with translation compensation.
   - **Harmonic Limb Swing**:
     $$\theta_{\text{left leg}} = \sin(\phi) \times 22^\circ, \quad \theta_{\text{right leg}} = -\sin(\phi) \times 22^\circ$$
     $$\theta_{\text{left arm}} = -\sin(\phi) \times 18^\circ - 15^\circ, \quad \theta_{\text{right arm}} = \sin(\phi) \times 18^\circ + 15^\circ$$
   - **Boundary Containment**: Position is strictly clamped inside the `.chat-window__mimo-area` parent container with safe margins ($20\text{px}$).

4. **Idle Behaviors & Blinking**:
   - Random natural blinking loop occurs every $2.5\text{s} - 5.5\text{s}$ with a $130\text{ms}$ slit duration.
   - After $3.0\text{s}$ of mouse inactivity, subtle sinusoidal micro-drifts engage ($\sin(t \times 0.8) \times 0.18$).

### 3.2 State Machine & Visual Expressions

| State | Visor Eyes | Mouth | Aura Glow | Status Badge |
| :--- | :--- | :--- | :--- | :--- |
| `idle` | Happy open curved | Gentle curve | `#4f8ef7` (Cyan Blue) | *"Ready to research"* |
| `walking`| Focused open | Cheerful smile | `#4f8ef7` (Cyan Blue) | *"Exploring..."* |
| `listening`| Wide curious | Small circular open | `#4ade80` (Green) | *"Listening to you..."* |
| `typing` | Focused slit | Straight line | `#7c5cbf` (Purple) | *"Watching you type..."* |
| `thinking`| Asymmetrical squint | Wavy "hmm" curve | `#fbbf24` (Amber Gold) | *"Analyzing & reasoning..."* |
| `searching`| Circular radar scan | Content smile | `#38bdf8` (Sky Blue) | *"Searching Tavily Live Web..."* |
| `speaking` | Happy arc | Pulsing ellipse | `#4f8ef7` (Cyan Blue) | *"Responding..."* |
| `happy` | Squinting wedges | Wide smile | `#4ade80` (Neon Emerald) | *"Research verified & cited!"* |
| `error` | Downward sad arc | Worried downward | `#f87171` (Coral Red) | *"Notice: Attention needed"* |

---

## 4. Bilingual Speech & Voice Interaction (English & Tamil)

The voice system in `useSpeech.js` provides automatic voice detection, utterance cleanup, and language switching.

```mermaid
sequenceDiagram
    participant User
    participant UI as InputBar
    participant Speech as useSpeech Hook
    participant Synth as window.speechSynthesis
    
    User->>UI: Clicks Language Toggle (EN -> தமிழ் -> AUTO)
    UI->>Speech: setLanguage('ta')
    User->>UI: Submits Query / Receives AI Answer
    UI->>Speech: speak(responseText)
    Speech->>Speech: stripMarkdown(text)
    Speech->>Speech: Check Unicode Range [\u0B80-\u0BFF]
    alt Tamil Voice Available
        Speech->>Synth: SpeechSynthesisUtterance with voice='ta-IN'
    else Fallback Needed
        Speech->>Synth: Fallback to en-US with console warning
    end
    Synth-->>User: Plays Audio Response
```

- **Tamil Unicode Range**: `[\u0B80-\u0BFF]` is scanned to differentiate Tamil script from Latin characters automatically in `AUTO` mode.
- **Voice Fallback**: If the client OS lacks an installed Tamil TTS voice package, it falls back gracefully to standard English voices without throwing exceptions.
- **Markdown Stripping**: Removes headers, bolding, URLs, and code blocks before feeding raw plain text to the speech synthesizer.

---

## 5. Agent Orchestration & Grounding Pipeline

The backend orchestrator implements a multi-turn agentic loop designed to prevent tool hallucinations and infinite loops.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Frontend
    participant API as /api/chat/stream
    participant Orch as Orchestrator
    participant Mem as Memory Retriever
    participant LLM as Groq LLM Provider
    participant Tool as Tavily Web Search
    participant DB as SQLite Database

    Client->>API: POST Message {content, conversation_id}
    API->>Orch: process_message()
    Orch->>DB: Load Recent Context (last 10 msgs)
    Orch->>Mem: Retrieve Relevant Historical Memories
    Orch->>LLM: Send Context + Memories + Tool Schema
    
    alt LLM decides Web Search is required
        LLM-->>Orch: Tool Call: web_search(query)
        Orch->>Tool: execute_search(query)
        Tool-->>Orch: Search Results (Snippets, URLs, Dates)
        Orch->>Orch: Sanitize message history (convert SDK objects)
        Orch->>LLM: Send Tool Output
        LLM-->>Orch: Grounded Answer with Citations
    else No search needed
        LLM-->>Orch: Direct Grounded Answer
    end

    Orch->>DB: Save User & Assistant Messages
    Orch->>DB: Save Memory Records
    Orch-->>Client: Stream SSE Tokens & Sources JSON
```

### 5.1 Groq Model Fallback Chain
Due to Groq API availability variations across accounts, `GroqProvider` implements an automatic failover sequence:
1. Primary: `openai/gpt-oss-120b` (robust tool calling and grounding).
2. Fallback 1: `qwen/qwen3.8-27b` (high reasoning capability).
3. Fallback 2: `openai/gpt-oss-20b` (fast lightweight fallback).

### 5.2 Tool Call Sanitization
When Groq returns a `ChatCompletionMessage` with `tool_calls`, passing raw SDK objects back in subsequent turns triggers `TypeError: 'NoneType' object is not subscriptable`. RecallFlow converts all messages into normalized dictionaries with `role`, `content` (coerced to `""` if `None`), and clean `tool_calls` structures.

---

## 6. Database Schema & Memory Retrieval

### 6.1 Database Schema (SQLite)

```sql
-- Conversations Table
CREATE TABLE conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Messages Table
CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    sources JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);
CREATE INDEX idx_messages_conv ON messages(conversation_id);
CREATE INDEX idx_messages_time ON messages(created_at);

-- Memories Table
CREATE TABLE memories (
    id TEXT PRIMARY KEY,
    conversation_id TEXT,
    message_id TEXT,
    content TEXT NOT NULL,
    keywords TEXT,
    embedding_hint TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
    FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);
CREATE INDEX idx_memories_keywords ON memories(keywords);
```

### 6.2 Relevance Retrieval Logic
- Memory search extracts keywords from the user prompt (ignoring stop words).
- Queries the `memories` table using case-insensitive SQL matching across `content` and `keywords`.
- Returns only relevant past facts, eliminating irrelevant context injection.
- Timestamps are stored in strict UTC ISO-8601 strings and displayed in the user's localized time.

---

## 7. API Specifications

### 7.1 Chat & Streaming
- `POST /api/chat`: Non-streaming standard endpoint.
- `POST /api/chat/stream`: Server-Sent Events (SSE) streaming endpoint emitting:
  - `event: status` — Agent state transitions (`searching`, `thinking`, `generating`).
  - `event: token` — Incremental tokens.
  - `event: sources` — Verified web citations array (`title`, `url`, `snippet`, `published_date`).
  - `event: done` — Completion signal with message and conversation IDs.

### 7.2 Conversations & Memory
- `GET /api/conversations`: Returns all stored sessions sorted by `updated_at`.
- `GET /api/conversations/{id}`: Retrieves full message history.
- `DELETE /api/conversations/{id}`: Deletes conversation and cascades message/memory deletion.
- `GET /api/memory`: Returns timeline of captured memories.
- `DELETE /api/memory/{id}`: Removes an individual memory.
- `GET /api/health`: Health check reporting DB and LLM connectivity status.

---

## 8. Accessibility & Performance Guardrails

1. **`prefers-reduced-motion` Compliance**:
   - The RAF loop detects the `prefers-reduced-motion: reduce` media query.
   - CSS float, pulse, and bob animations are immediately disabled.
   - Head rotation, pupil movement, and walking cycles freeze safely into neutral positions.
2. **Zero Layout Thrashing**:
   - Per-frame physics modify `.style.transform` directly on DOM element refs.
   - No React state setters (`useState`) execute inside the animation loop.
3. **Touch Device Support**:
   - Touch coordinates from `touchmove` and `touchend` are mapped identically to mouse events, allowing smooth drag-following on mobile and tablet devices.
