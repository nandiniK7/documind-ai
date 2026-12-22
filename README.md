# DocuMind AI

**Research with evidence.** A full-stack document intelligence workspace that ingests PDF, DOCX, TXT and Markdown, indexes passages, retrieves relevant text, and answers questions with source quotations and location citations.

**Live demo:** [documind-ai-ochre.vercel.app](https://documind-ai-ochre.vercel.app) · [API health](https://documind-ai-ochre.vercel.app/api/health)

**Status (22 December 2026):** deployed and verified on Vercel Hobby with a dedicated Neon Free PostgreSQL + pgvector database. [12 backend integration tests, optimized Next.js build and TypeScript CI passed](https://github.com/nandiniK7/documind-ai/actions/runs/50743300423). Production smoke testing confirmed signup, sample document ingestion, passage citations, insufficient-evidence refusal, analytics, persistent history and document library across reload and sign-out/sign-in. The hosted default is extractive evidence retrieval, not an LLM-generated chatbot. Optional Ollama semantic embeddings and generation are implemented but not configured or validated with a real model.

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

**Verified production:** [Vercel Services deployment](https://vercel.com/nandinikasiraju-5329s-projects/documind-ai/AJLo5PkfXoEBkVdn81Qy1EpdNcMc). The repository root `vercel.json` defines a Next.js frontend service and FastAPI service with same-origin `/api/*` routing. Vercel Services is currently Beta.

1. Import this repository into Vercel from its root. Keep the two service roots and route definitions in `vercel.json`.
2. Create a dedicated Neon Free PostgreSQL project and connect it to this Vercel project for Production. The Neon integration injects `DATABASE_URL` securely. The backend initializes the pgvector extension and tables.
3. Set `COOKIE_SECURE=true` for HTTPS. Keep the database secret server-side only; never commit it. Do not point untrusted preview deployments at production data.
4. Redeploy after environment changes. Check `/api/health` for `ok: true` and `storage: postgresql+pgvector`. The live production health check confirmed both on 22 December 2026.
5. Create a synthetic account, ingest the sample, ask a grounded and unrelated question, check citations and insights, reload and sign out/in. These tests passed in production. Actual PDF/DOCX file parsing is covered by backend tests, not a live file upload test.

An alternative split deployment may use Render for FastAPI and Vercel for Next.js with `API_BACKEND_URL` and `FRONTEND_ORIGIN`; it is not the verified hosted architecture. Keep model variables unset unless a suitable private model endpoint is independently configured. Free services may cold-start.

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
- **Verified in production:** Vercel frontend and API, Neon PostgreSQL/pgvector health, signup and sign-in, sample ingestion, grounded citations, refusal, insights, persistence and sign-out.
- **Verification pending:** live actual PDF/DOCX file-upload smoke, real-model embeddings/generation, labelled retrieval benchmark, production security/load review.
- **Future:** OCR for scanned PDFs, document previews, encrypted object storage, async indexing, validated multi-turn follow-ups, human-labelled recall@k and faithfulness evaluations.

## Learning outcomes

Explain parsing and chunk size/overlap, embedding vectors versus LLMs, cosine similarity, metadata filters, citation limitations, account isolation, database persistence, API contracts, test-driven verification and cost-conscious deployment. The retrieval pipeline is intentionally implemented directly rather than hidden behind a framework.
