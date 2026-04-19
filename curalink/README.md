# Curalink — AI Medical Research Assistant

> A full-stack MERN application that retrieves, re-ranks, and synthesizes peer-reviewed medical research and clinical trial data using open-source LLMs, delivering structured, source-attributed, personalized insights.

---

## Architecture Overview

```
User Query
    │
    ▼
┌───────────────────────────────────────────────────────────────┐
│                    QUERY EXPANSION ENGINE                      │
│   Disease synonyms · Boolean PubMed terms · Intent detection  │
└───────────────────┬───────────────────────────────────────────┘
                    │ 3 parallel async calls
         ┌──────────┼──────────┐
         ▼          ▼          ▼
    ┌─────────┐ ┌─────────┐ ┌──────────────────┐
    │  PubMed │ │OpenAlex │ │ClinicalTrials.gov│
    │  80 IDs │ │100 works│ │  60 studies      │
    │  +fetch │ │paginated│ │  v2 API          │
    └─────────┘ └─────────┘ └──────────────────┘
         │          │                │
         └──────────┴────────────────┘
                    │
                    ▼
        ┌───────────────────────┐
        │   MERGE + DEDUPLICATE │
        │   150–300 candidates  │
        └───────────┬───────────┘
                    │
                    ▼
        ┌───────────────────────┐
        │    RE-RANKING ENGINE  │
        │  TF-IDF relevance     │
        │  Recency (exp. decay) │
        │  Citation impact      │
        │  Source credibility   │
        └───────────┬───────────┘
                    │  Top 8 papers + Top 6 trials
                    ▼
        ┌───────────────────────┐
        │   LLM SYNTHESIS       │
        │   Ollama (Llama 3.2)  │
        │   → HuggingFace API   │
        │   → Template fallback │
        └───────────┬───────────┘
                    │
                    ▼
        ┌───────────────────────┐
        │  STRUCTURED RESPONSE  │
        │  + Source attribution │
        │  + Session context    │
        └───────────────────────┘
```

---

## Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| Node.js     | ≥ 18    | Backend and frontend |
| npm         | ≥ 9     | Package manager |
| MongoDB     | ≥ 6     | Local or Atlas |
| Ollama      | Latest  | Local LLM inference |
| Docker      | ≥ 24    | For containerized deployment (optional) |

---

## Quickstart (Local Development)

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd curalink

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Set up environment variables

Create `backend/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/curalink
NODE_ENV=development

# Optional: NCBI API key for higher rate limits (10 req/s vs 3 req/s)
NCBI_API_KEY=your_ncbi_key_here

# Ollama local LLM
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2

# HuggingFace fallback (optional — used if Ollama unavailable)
HF_API_TOKEN=your_hf_token_here

CACHE_TTL=3600
```

Create `frontend/.env`:

```env
REACT_APP_API_URL=http://localhost:5000
```

### 3. Set up Ollama (local LLM)

```bash
# Install Ollama: https://ollama.ai/download
# Then pull the model:
ollama pull llama3.2

# Verify it's running:
ollama serve
# Should show: Listening on 127.0.0.1:11434
```

### 4. Start MongoDB

```bash
# macOS (Homebrew)
brew services start mongodb-community

# Linux
sudo systemctl start mongod

# Or use Docker:
docker run -d -p 27017:27017 --name mongo mongo:7
```

### 5. Start the application

Open two terminals:

```bash
# Terminal 1: Backend
cd backend
npm run dev
# → Curalink Backend running on port 5000

# Terminal 2: Frontend
cd frontend
npm start
# → App available at http://localhost:3000
```

---

## Docker Deployment (Recommended for Production)

```bash
# Copy and configure environment
cp backend/.env.example backend/.env
# Edit values as needed

# Start all services (MongoDB + Backend + Frontend + Ollama)
docker-compose up -d

# Pull the LLM model into the Ollama container
docker exec -it curalink_ollama ollama pull llama3.2

# View logs
docker-compose logs -f backend
```

Services will be available at:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000`
- Ollama: `http://localhost:11434`

---

## API Reference

### `POST /api/chat/message`
Main endpoint for all queries. Runs the full retrieval and synthesis pipeline.

**Request body:**
```json
{
  "message": "Latest immunotherapy treatments",
  "sessionId": "uuid-v4",
  "disease": "lung cancer",
  "intent": "immunotherapy",
  "patientName": "John Smith",
  "location": "Toronto, Canada"
}
```

**Response:**
```json
{
  "sessionId": "...",
  "query": {
    "original": "Latest immunotherapy treatments",
    "disease": "lung cancer",
    "intent": "immunotherapy",
    "expanded": "immunotherapy lung cancer",
    "expansionSummary": "..."
  },
  "response": {
    "text": "## Condition Overview\n...",
    "llmSource": "ollama"
  },
  "research": {
    "publications": [ /* top 8, ranked */ ],
    "trials": [ /* top 6, ranked */ ],
    "stats": {
      "publicationPool": 145,
      "trialPool": 48,
      "publicationsShown": 8,
      "trialsShown": 6
    }
  },
  "metadata": {
    "processingTimeMs": 4200,
    "cacheHit": false
  }
}
```

### `GET /api/chat/sessions`
Returns all active conversation sessions.

### `GET /api/chat/session/:sessionId`
Returns full message history for a session.

### `GET /api/research/publications?query=&disease=&limit=8`
Direct publication retrieval without LLM synthesis.

### `GET /api/research/trials?disease=&intent=&location=&limit=6`
Direct clinical trial retrieval.

### `GET /api/health`
Health check endpoint.

---

## Data Sources

| Source | Type | Volume per Query | API |
|--------|------|-----------------|-----|
| PubMed (NCBI) | Peer-reviewed publications | Up to 80 results | NCBI E-utilities |
| OpenAlex | Open-access research | Up to 100 results | OpenAlex REST |
| ClinicalTrials.gov | Human clinical studies | Up to 60 studies | ClinicalTrials v2 |

---

## LLM Configuration

Curalink supports three LLM modes with automatic fallback:

**Primary — Ollama (local):** Runs any Ollama-compatible model. Recommended models:
- `llama3.2` (default, 3B, fast)
- `llama3.1:8b` (better quality, requires more RAM)
- `mistral` (strong medical reasoning)
- `medllama2` (fine-tuned for medical domain)

**Fallback — HuggingFace API:** Set `HF_API_TOKEN` in `.env` to enable. Uses `Mistral-7B-Instruct-v0.2`.

**Final fallback — Template synthesis:** Deterministic structured response generation using retrieved data. Always available, no external dependencies.

---

## Ranking Pipeline Detail

Publications are scored using a weighted composite:

| Factor | Weight | Implementation |
|--------|--------|---------------|
| Title keyword match | 25% | TF-IDF term overlap |
| Disease match in title | 10% | Exact + partial match |
| Abstract keyword match | 15% | TF-IDF term overlap |
| Recency | 25% | Exponential decay (half-life ~4.6 years) |
| Abstract completeness | 10% | Length-normalized 0–1 |
| Source credibility | 5% | PubMed=1.0, OpenAlex=0.85 |
| Citation impact | 5% | Log-normalized cite count (OpenAlex only) |
| Exact disease phrase | +0.10 bonus | Phrase present in title |

Clinical trials use a parallel scorer weighted for recruitment status, disease-condition match, and optional location proximity.

---

## Project Structure

```
curalink/
├── backend/
│   ├── src/
│   │   ├── server.js                  # Express entry point
│   │   ├── config/database.js         # MongoDB connection
│   │   ├── models/Conversation.js     # Session + message schema
│   │   ├── controllers/
│   │   │   └── chatController.js      # Main request handler
│   │   ├── services/
│   │   │   ├── researchOrchestrator.js # Master pipeline
│   │   │   ├── pubmedService.js        # NCBI E-utilities
│   │   │   ├── openAlexService.js      # OpenAlex REST
│   │   │   ├── clinicalTrialsService.js# ClinicalTrials v2
│   │   │   ├── rankingService.js       # Re-ranking engine
│   │   │   └── llmService.js           # Ollama + HF + template
│   │   ├── routes/
│   │   │   ├── chat.js
│   │   │   ├── research.js
│   │   │   └── session.js
│   │   └── utils/
│   │       └── queryExpansion.js       # Synonym + intent expansion
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── App.js                     # Root component + routing
│   │   ├── App.css                    # Global design system
│   │   ├── index.js                   # React entry point
│   │   ├── pages/
│   │   │   └── LandingPage.js         # Intake form + pipeline overview
│   │   ├── components/
│   │   │   ├── chat/
│   │   │   │   └── ChatInterface.js   # Main chat + research panel
│   │   │   └── research/
│   │   │       ├── PublicationCard.js # Paper display + relevance bar
│   │   │       ├── TrialCard.js       # Trial display + eligibility
│   │   │       └── ResearchStats.js   # Pipeline stats bar
│   │   └── styles/
│   │       ├── LandingPage.css
│   │       ├── ChatInterface.css
│   │       └── ResearchCards.css
│   ├── public/index.html
│   ├── Dockerfile
│   └── package.json
│
├── docker-compose.yml
└── README.md
```

---

## Example Queries (Demo Script)

These queries are recommended for demonstrating all system capabilities:

1. **Structured input with location:**
   - Disease: `Parkinson's disease`
   - Intent: `Deep Brain Stimulation`
   - Location: `Toronto, Canada`

2. **Natural language — treatment query:**
   > "What are the latest immunotherapy treatments for lung cancer?"

3. **Follow-up context test:**
   > First: "Latest treatment for lung cancer"
   > Then: "Are there any clinical trials I can join?"
   *(Should inherit lung cancer context)*

4. **Multi-disease research:**
   > "Clinical trials for Type 2 diabetes management in older adults"

5. **Researcher query:**
   > "Top research on Alzheimer's disease biomarkers and early detection"

---

## Notes for Evaluators

**AI Pipeline Quality:** The system retrieves 150–300 candidates per query before filtering. The ranking pipeline uses a multi-factor scoring model with explicit weights for recency, relevance, and credibility — not just keyword matching.

**LLM Approach:** Ollama enables fully local, zero-dependency LLM inference. The model is given structured prompts with retrieved research context and strict instructions against hallucination. Two fallback layers ensure the system is always functional even without a running LLM.

**Context Awareness:** Session history is stored in MongoDB and injected into each LLM prompt (last 5 turns), enabling genuine follow-up understanding where the model can retrieve new data based on prior disease context.

**Retrieval Depth:** Each source uses its maximum practical rate: 80 PubMed IDs (batched 20 at a time), 100 OpenAlex works (2 pages × 50), and 60 ClinicalTrials studies (RECRUITING + COMPLETED).

---

*Built for the Curalink AI Medical Research Assistant Hackathon.*
