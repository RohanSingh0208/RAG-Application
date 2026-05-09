/**
 * Express Server
 * ===============
 * REST API for the NotebookLM RAG application.
 * Works both locally (npm start) and on Vercel (serverless).
 * 
 * Endpoints:
 *   POST /api/upload     - Upload and process a document (PDF or TXT)
 *   POST /api/ask        - Ask a question about an uploaded document
 *   GET  /api/documents  - List all uploaded document collections
 *   DELETE /api/documents/:id - Delete a document collection
 */

import "dotenv/config";
import express from "express";
import multer from "multer";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { ingestPDF, ingestText, answerQuestion } from "./ragPipeline.js";
import { listCollections, deleteCollection, getCollectionInfo } from "./vectorStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Multer configuration — memory storage (works on Vercel serverless)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedTypes = ["application/pdf", "text/plain", "text/markdown"];
    const allowedExts = [".pdf", ".txt", ".md", ".text"];

    if (allowedTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF and plain text files are supported."));
    }
  },
});

// In-memory document registry (maps collectionName → document info)
const documentRegistry = new Map();

// =====================================================
// API ROUTES
// =====================================================

/**
 * POST /api/upload
 * Upload and process a document into the RAG pipeline
 */
app.post("/api/upload", upload.single("document"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const { originalname, buffer, mimetype } = req.file;
    const collectionName = `doc_${Date.now()}`;
    const ext = path.extname(originalname).toLowerCase();

    console.log(`\n📤 Upload received: ${originalname} (${mimetype})`);

    let result;

    if (ext === ".pdf" || mimetype === "application/pdf") {
      result = await ingestPDF(buffer, collectionName, originalname);
    } else {
      result = await ingestText(buffer, collectionName, originalname);
    }

    // Register the document
    documentRegistry.set(collectionName, {
      id: collectionName,
      filename: originalname,
      uploadedAt: new Date().toISOString(),
      pages: result.pages,
      chunks: result.chunks,
    });

    res.json({
      success: true,
      document: documentRegistry.get(collectionName),
    });
  } catch (error) {
    console.error("❌ Upload error:", error);
    res.status(500).json({ error: error.message || "Failed to process document." });
  }
});

/**
 * POST /api/ask
 * Ask a question about an uploaded document
 */
app.post("/api/ask", async (req, res) => {
  try {
    const { question, documentId, chatHistory } = req.body;

    if (!question || !documentId) {
      return res.status(400).json({ error: "Question and documentId are required." });
    }

    const result = await answerQuestion(question, documentId, chatHistory || []);

    res.json({
      success: true,
      answer: result.answer,
      sources: result.sources,
    });
  } catch (error) {
    console.error("❌ Question error:", error);
    res.status(500).json({ error: error.message || "Failed to generate answer." });
  }
});

/**
 * GET /api/documents
 * List all uploaded documents
 */
app.get("/api/documents", async (req, res) => {
  try {
    const docs = Array.from(documentRegistry.values());
    res.json({ success: true, documents: docs });
  } catch (error) {
    console.error("❌ List error:", error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * DELETE /api/documents/:id
 * Delete a document and its collection
 */
app.delete("/api/documents/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await deleteCollection(id);
    documentRegistry.delete(id);
    res.json({ success: true, message: "Document deleted." });
  } catch (error) {
    console.error("❌ Delete error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Serve the frontend for all non-API routes
app.get("/{*splat}", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Error handling middleware
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ error: "File too large. Maximum size is 20MB." });
    }
  }
  res.status(500).json({ error: err.message || "Internal server error." });
});

// Start server only when running locally (not on Vercel)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n🚀 NotebookLM RAG Server running at http://localhost:${PORT}`);
    console.log(`📁 Upload documents and start asking questions!\n`);
  });
}

// Export for Vercel serverless
export default app;
