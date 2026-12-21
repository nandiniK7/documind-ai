# DocuMind AI

**Research with evidence.** A full-stack document intelligence workspace that ingests PDF, DOCX, TXT and Markdown, indexes passages, retrieves relevant text, and answers questions with source quotations and location citations.

**Status (21 December 2026):** working local implementation; 12 backend integration tests passed, optimized Next.js production build and TypeScript passed, and [GitHub Actions CI (backend and frontend)](https://github.com/nandiniK7/documind-ai/actions/runs/50743300423) passed. A separate Neon Free PostgreSQL database was provisioned; its connection and public deployment are not yet verified. No live demo URL claimed until end-to-end smoke tests pass. The default is extractive evidence retrieval, not an LLM-generated chatbot. Optional Ollama integration supports embeddings and generation when independently configured.

## Features

- Private account workspace, hashed passwords and revocable HttpOnly sessions.
- Document upload and text extraction; PDF page references and logical DOCX/TXT sections.
- Overlapping chunks, deterministic lexical-vector retrieval, optional Ollama semantic embeddings.
- SQLite local mode; PostgreSQL with pgvector for hosted persistence.
- Evidence-only answers with quotations, source links by filename/location, explicit insufficient-evidence responses, and optional citation-validated generation.
- Document library, scoped research, saved question history, deletion, operational retrieval metrics, and responsive UI.
- Sample research guide for an immediate synthetic-data walkthrough.

## Architecture

```mermaid
flowchart LR
  U[User] --> N[Next.js research workspace]
  N -->|Same-origin API proxy| F[FastAPI]
  F --> A[Session and ownership checks]
  A --> I[Text extraction and chunking]
  I --> V[Lexical vectors and optional semantic embeddings]
  V --> D[(PostgreSQL + pgvector or local SQLite)]
  A --> R[Scoped retrieval and reranking]
  D --> R
  R --> E[Exact passage quotations]
  E --> O[Optional Ollama chat model]
  E --> N
  O --> N
```

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, CSS, Lucide |
| API | Python, FastAPI, Pydantic |
| Extraction | pypdf, python-docx |
| Storage | SQLite for development; PostgreSQL/pgvector via psycopg for deployment |
| Retrieval | 384-dimensional deterministic hashed lexical vectors, overlap reranking; optional Ollama semantic embeddings |
| Generation | Extractive default; optional Ollama chat with citation ID validation |
| Tests | Python unittest + FastAPI TestClient; Next.js build and TypeScript |

## Run locally

Prerequisites: Python 3.12 and Node.js 22 or newer.

Terminal 1:

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
# Local frontend origin (PowerShell: $env:FRONTEND_ORIGIN="http://localhost:3000")
export FRONTEND_ORIGIN=http://localhost:3000
python -m uvicorn app:app --reload --port 8000
```

Terminal 2:

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Create a test account, select **Try a sample document**, and ask “How does retrieval work?” or upload a public document. The SQLite database is stored in the backend directory and ignored by Git.

### Optional local semantic embeddings and generation

Install Ollama separately, pull a supported embedding and chat model, and configure the backend process:

```bash
export OLLAMA_BASE_URL=http://localhost:11434
export OLLAMA_EMBED_MODEL=embeddinggemma
export OLLAMA_CHAT_MODEL=gemma3:1b
```

Download models with Ollama before starting DocuMind. Re-ingest documents to populate semantic embeddings. For generation, choose the UI's model option; the backend sends retrieved excerpts to the configured model and validates returned citation IDs. If generation fails, it falls back to extractive evidence. These are implementation options, not confirmed real-model benchmarks. Use non-sensitive files in a demo; model output still requires verification.

## Deployment (free-tier architecture)

1. Create a **separate** Neon PostgreSQL database/project. Enable pgvector (the backend creates extension `vector` at startup).
2. Deploy a Render free Python web service from the repository, root directory `backend`. Build: `pip install -r requirements.txt`. Start: `uvicorn app:app --host 0.0.0.0 --port $PORT`. Health: `/api/health`.
3. Set Render's `DATABASE_URL` secret, `COOKIE_SECURE=true` and `FRONTEND_ORIGIN=https://YOUR-FRONTEND.vercel.app`. Use the generated frontend URL once available. Never commit the database connection string or passwords.
4. Import the repo into Vercel, root directory `frontend`; add `API_BACKEND_URL=https://YOUR-API.onrender.com`, and deploy. The same-origin rewrite proxies API calls and HttpOnly cookies.
5. Check health, signup, document upload, retrieval/citations, isolation, logout, and responsive UI on the actual deployment. Free Render services may cold-start. Keep model variables unset on the free hosted API unless a suitable model server is separately authorized.

Do not upload sensitive or regulated data to this portfolio deployment. Files are limited to 8 MB, 80 PDF pages and 300,000 extracted characters; OCR for scanned images and advanced production abuse mitigation are not implemented. Hosted platform request limits may be lower.

## Test

```bash
cd backend
python -m unittest -v test_app
cd ../frontend
npm ci
npm run build -- --webpack
```

Tests cover scoped access, PDF page citations, DOCX sections, irrelevant question refusal, exact quotes, deleted-document history, logouts, invalid uploads, duplicate accounts, cross-origin protection and local generation fallback. The insights page reports actual citation coverage and refusal counts, **not ground-truth answer accuracy**.

## Roadmap

- **Implemented locally:** document workspace, persistent storage interface, extractive RAG, optional model interfaces, tests and deployment config.
- **Verification pending:** actual PostgreSQL production connection, hosted end-to-end smoke, real-model embeddings/generation, benchmark on a labelled dataset.
- **Future:** OCR for scanned PDFs, document previews, encrypted object storage, async indexing, validated multi-turn follow-ups, human-labelled recall@k and faithfulness evaluations.

## Learning outcomes

Explain parsing and chunk size/overlap, embedding vectors versus LLMs, cosine similarity, metadata filters, citation limitations, account isolation, database persistence, API contracts, test-driven verification and cost-conscious deployment. The retrieval pipeline is intentionally implemented directly rather than hidden behind a framework.
