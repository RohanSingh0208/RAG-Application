# 📚 NotebookLM RAG — Document Intelligence

A full-stack RAG (Retrieval-Augmented Generation) application inspired by Google NotebookLM. Upload any document and have an AI-powered conversation grounded entirely in its content.

![NotebookLM RAG](https://img.shields.io/badge/RAG-Powered-818cf8?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs)
![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4.1-412991?style=for-the-badge&logo=openai)
![Qdrant](https://img.shields.io/badge/Qdrant-Vector_DB-DC382D?style=for-the-badge)

## 🎯 Features

- **Document Upload** — Supports PDF and plain text files (drag & drop or browse)
- **Smart Chunking** — Recursive character text splitting with configurable overlap
- **Vector Embeddings** — OpenAI `text-embedding-3-large` (3072 dimensions)
- **Vector Database** — Qdrant Cloud for persistent, scalable storage
- **Grounded Answers** — GPT-4.1-mini generates responses strictly from document content
- **Source Citations** — Every answer includes expandable source references with page numbers
- **Conversational** — Multi-turn chat with context-aware follow-up questions
- **Beautiful UI** — Dark mode, glassmorphism, ambient animations, fully responsive

## 🏗️ Architecture — RAG Pipeline

```
┌──────────────────── INGESTION PHASE ────────────────────┐
│                                                          │
│  📄 Document Upload                                      │
│       ↓                                                  │
│  📝 Text Extraction (pdf-parse / fs.readFile)            │
│       ↓                                                  │
│  ✂️  Chunking (Recursive Character Text Splitting)       │
│       ↓                                                  │
│  🔢 Embedding (OpenAI text-embedding-3-large)            │
│       ↓                                                  │
│  💾 Storage (Qdrant Vector Database)                     │
│                                                          │
└──────────────────────────────────────────────────────────┘

┌──────────────── RETRIEVAL + GENERATION ─────────────────┐
│                                                          │
│  ❓ User Question                                        │
│       ↓                                                  │
│  🔢 Query Embedding (OpenAI text-embedding-3-large)      │
│       ↓                                                  │
│  🔍 Similarity Search (Qdrant — top 5 chunks)           │
│       ↓                                                  │
│  📋 Context Assembly (retrieved chunks + metadata)       │
│       ↓                                                  │
│  🧠 LLM Generation (GPT-4.1-mini with strict grounding) │
│       ↓                                                  │
│  💬 Answer + Source Citations                            │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

## ✂️ Chunking Strategy — Recursive Character Text Splitting

The chunking strategy is implemented in [`chunker.js`](./chunker.js) and uses **recursive character splitting with overlap**:

### How It Works

1. **Hierarchical Separators** — The algorithm tries to split text by the most semantically meaningful separator first:
   - `\n\n` → Paragraph boundaries (most meaningful)
   - `\n` → Line breaks
   - `. ` → Sentence boundaries
   - `? ` / `! ` → Question/exclamation boundaries
   - `; ` / `, ` → Clause/phrase boundaries
   - ` ` → Word boundaries
   - `""` → Character level (last resort)

2. **Recursive Fallback** — If a chunk produced by a separator is still too large, the algorithm recursively splits it using the next separator in the hierarchy.

3. **Configurable Overlap** — Consecutive chunks share a configurable number of characters (default: 200) to preserve context at boundaries and prevent information loss.

### Configuration
| Parameter | Default | Description |
|-----------|---------|-------------|
| `chunkSize` | 1000 | Maximum characters per chunk |
| `chunkOverlap` | 200 | Overlap between consecutive chunks |
| `separators` | See above | Ordered list of separators |

### Why This Strategy?
- **Preserves semantics** — Splits at natural language boundaries (paragraphs, sentences)
- **Handles variety** — Works well with structured docs, prose, code, and mixed content
- **Overlap prevents loss** — Information at chunk boundaries remains retrievable
- **Efficient retrieval** — ~1000 char chunks balance specificity vs. context

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- OpenAI API key
- Qdrant Cloud account (free tier available at [cloud.qdrant.io](https://cloud.qdrant.io))

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/YOUR_USERNAME/notebooklm-rag.git
   cd notebooklm-rag
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your credentials:
   ```
   OPENAI_API_KEY=sk-...
   QDRANT_URL=https://your-cluster.qdrant.io
   QDRANT_API_KEY=your-qdrant-api-key
   PORT=3000
   ```

4. **Start the server**
   ```bash
   npm start
   ```

5. **Open in browser**
   ```
   http://localhost:3000
   ```

### Development
```bash
npm run dev  # Starts with --watch for auto-reload
```

## 📁 Project Structure

```
notebooklm-rag/
├── server.js          # Express REST API server
├── ragPipeline.js     # Full RAG pipeline orchestrator
├── chunker.js         # Recursive text splitting strategy
├── embeddings.js      # OpenAI embedding service
├── vectorStore.js     # Qdrant vector database service
├── package.json       # Dependencies and scripts
├── .env.example       # Environment variable template
├── .gitignore
├── README.md
└── public/
    ├── index.html     # Main HTML page
    ├── style.css      # Design system and styles
    └── app.js         # Frontend JavaScript
```

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload and process a document |
| `POST` | `/api/ask` | Ask a question about a document |
| `GET` | `/api/documents` | List all processed documents |
| `DELETE` | `/api/documents/:id` | Delete a document collection |

### Example: Upload a Document
```bash
curl -X POST http://localhost:3000/api/upload \
  -F "document=@./my-document.pdf"
```

### Example: Ask a Question
```bash
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "What is the main topic?", "documentId": "doc_123456"}'
```

## 🛠️ Tech Stack

| Component | Technology |
|-----------|-----------|
| **Backend** | Node.js + Express |
| **LLM** | OpenAI GPT-4.1-mini |
| **Embeddings** | OpenAI text-embedding-3-large |
| **Vector Database** | Qdrant Cloud |
| **PDF Parsing** | pdf-parse |
| **Frontend** | Vanilla HTML/CSS/JS |

## 📄 License

MIT
