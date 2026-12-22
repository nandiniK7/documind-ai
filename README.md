# DocuMind AI

**Research with evidence.** A full-stack document intelligence workspace that ingests PDF, DOCX, TXT and Markdown, indexes passages, retrieves relevant text, and answers questions with source quotations and location citations.

**Live demo:** [documind-ai-ochre.vercel.app](https://documind-ai-ochre.vercel.app) · [API health](https://documind-ai-ochre.vercel.app/api/health)

**Status (22 December 2026):** deployed and verified on Vercel Hobby with a dedicated Neon Free PostgreSQL + pgvector database. [12 backend integration tests, optimized Next.js build and TypeScript CI passed](https://github.com/nandiniK7/documind-ai/actions/runs/50743300423). Production smoke testing confirmed signup, sample document ingestion, passage citations, insufficient-evidence refusal, analytics, persistent history and document library across reload and sign-out/sign-in. The hosted default is extractive evidence retrieval, not an LLM-generated chatbot. Optional Ollama semantic embeddings and generation are implemented but not configured or validated with a real model.

## Features

- Private account workspace, hashed passwords and revocable HttpOnly sessions.
- Document upload and text extraction; PDF page references and logical DOCX/TXT sections.
- Overlapping chunks, deterministic lexical-vector retrieval, optional cloud or local semantic embeddings.
- SQLite local mode; PostgreSQL with pgvector for hosted persistence.
- Evidence-only answers with quotations, source links by filename/location, explicit insufficient-evidence responses, and optional citation-validated generation via Vercel AI Gateway, Gemini API or Ollama.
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
  E --> O[Opt-in model provider: Gateway, Gemini or Ollama]
  E --> N
  O --> N
```

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, CSS, Lucide |
| API | Python, FastAPI, Pydantic |
| Extraction | pypdf, python-docx |
| Storage | SQLite for development; PostgreSQL/pgvector via psycopg for deployment |
| Retrieval | 384-dimensional deterministic hashed lexical vectors, overlap reranking; optional cloud/local semantic embeddings |
| Generation | Extractive default; opt-in Vercel AI Gateway / Gemini API / Ollama with citation ID validation |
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

### Cloud AI configuration

Cloud AI is disabled by default. Use the existing Vercel server-side environment settings, not frontend `NEXT_PUBLIC_*` variables. To enable access with Vercel AI Gateway, first verify available free credits, model access and spend limits; do not enable automatic paid top-ups. The production runtime can use its OIDC token without a long-lived API key:

```dotenv
DOCUMIND_CLOUD_PROVIDER=vercel
DOCUMIND_CHAT_MODEL=google/gemini-2.5-flash-lite
DOCUMIND_EMBED_MODEL=openai/text-embedding-3-small
DOCUMIND_GLOBAL_MODEL_LIMIT=100
DOCUMIND_USER_MODEL_LIMIT=60
```

`AI_GATEWAY_API_KEY` is optional for local tests; Vercel uses `VERCEL_OIDC_TOKEN` when no key is set. The model IDs above were verified in the Gateway's live catalog; access depends on the account and current credits. For direct Google Gemini instead, use `DOCUMIND_CLOUD_PROVIDER=gemini`, a valid server-side `GEMINI_API_KEY` and provider-specific model IDs (verify current model availability and free tier before enabling). Do not commit credentials.

Enable **Generate with model** to send the question and retrieved excerpts to the cloud provider. Upload with AI mode enabled and explicitly confirm to opt into semantic indexing; sample text is synthetic. Existing lexical-only uploads work without reindexing. The cloud index bounds model requests to at most 24 chunks per upload; larger files remain lexical. External calls are capped transactionally per user and deployment per UTC day. The app defaults to evidence-only and falls back on provider failures, quota exhaustion, or invalid citation IDs. Valid IDs are not proof of factual faithfulness. Only public or non-sensitive documents should be used; provider data policies apply and the demo does not promise zero retention.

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

An alternative split deployment may use Render for FastAPI and Vercel for Next.js with `API_BACKEND_URL` and `FRONTEND_ORIGIN`; it is not the verified hosted architecture. Keep model variables unset until model access and budgets are confirmed. Free services may cold-start.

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

## Labelled evaluation

```bash
cd backend
python -m unittest -v test_app
python evaluate.py --output evidence-evaluation.json
# Only after configuring/authorizing the real model and quota:
python evaluate.py --url https://documind-ai-ochre.vercel.app --model --output live-evaluation.json
```

The benchmark creates five synthetic TXT, PDF and DOCX fixtures and 14 labelled questions (10 answerable; 4 unsupported), including paraphrases, missing facts and a malicious instruction embedded in a document. It uses the same corpus and questions for evidence and model modes. The live runner uses the deployed API and deletes the synthetic files/history at completion. It fails if no real-model generated answers or, when configured, no semantic queries succeed. Run the `DocuMind CI` workflow manually with `live_model=true` only after model configuration; routine CI evaluates evidence without paid requests.

Local evidence baseline (22 December 2026; 14 questions, SQLite):

| Metric | Evidence mode |
|---|---:|
| Recall@5 (one gold passage per answerable case) | 90% (9/10) |
| Mean reciprocal rank | 0.80 |
| Gold location cited | 90% (9/10) |
| Answer-key match | 70% (7/10) |
| Supported-answer proxy (key + gold citation + exact quote) | 70% (7/10) |
| Unsupported-question refusal | 50% (2/4) |
| Exact source provenance among cited responses | 100% |

These labels are intentionally small and synthetic; metrics are reproducible checks, not human-rated semantic faithfulness, broad accuracy, or production latency benchmarks. Model-enabled scores must be recorded from an actual live run, not mocked tests.

## Roadmap

- **Implemented locally:** document workspace, persistent storage interface, extractive RAG, optional model interfaces, tests and deployment config.
- **Verified in production:** Vercel frontend and API, Neon PostgreSQL/pgvector health, signup and sign-in, sample ingestion, grounded citations, refusal, insights, persistence and sign-out.
- **Verification pending:** live actual PDF/DOCX file-upload smoke, real-model access and live comparative benchmark; production security/load review. Local labelled evidence benchmark and mocked model contract tests are implemented.
- **Future:** OCR for scanned PDFs, document previews, encrypted object storage, async indexing, validated multi-turn follow-ups, larger independent human-labelled recall@k and faithfulness evaluations.

## Learning outcomes

Explain parsing and chunk size/overlap, embedding vectors versus LLMs, cosine similarity, metadata filters, citation limitations, account isolation, database persistence, API contracts, test-driven verification and cost-conscious deployment. The retrieval pipeline is intentionally implemented directly rather than hidden behind a framework.
