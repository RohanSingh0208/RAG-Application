/**
 * RAG Pipeline
 * =============
 * Orchestrates the full RAG (Retrieval-Augmented Generation) pipeline:
 * 
 * INGESTION PHASE:
 *   1. Parse uploaded document (PDF or TXT)
 *   2. Chunk the text using recursive character splitting
 *   3. Generate embeddings for each chunk via Google Gemini
 *   4. Store chunks + embeddings in Qdrant vector database
 * 
 * RETRIEVAL + GENERATION PHASE:
 *   1. Embed the user's question
 *   2. Search Qdrant for the top-K most similar chunks
 *   3. Construct a prompt with the retrieved context
 *   4. Send to Gemini LLM to generate a grounded answer
 *   5. Return the answer with source citations
 */

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");
import { chunkDocument, chunkPDFPages } from "./chunker.js";
import { embedText, embedBatch } from "./embeddings.js";
import { createCollection, storeChunks, searchSimilar } from "./vectorStore.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const LLM_MODEL = "gemini-2.5-flash-lite";

// =====================================================
// INGESTION: Document → Chunks → Embeddings → Qdrant
// =====================================================

/**
 * Ingest a PDF file into the RAG pipeline
 * @param {Buffer} fileBuffer - PDF file contents as a Buffer
 * @param {string} collectionName - Qdrant collection name
 * @param {string} originalFilename - Original filename for metadata
 * @returns {Promise<Object>} Ingestion result with stats
 */
export async function ingestPDF(fileBuffer, collectionName, originalFilename) {
  console.log(`📄 Processing PDF: ${originalFilename}`);

  // Step 1: Parse PDF from buffer
  const pdfData = await pdf(fileBuffer);

  // Extract text page by page using the raw PDF text
  // pdf-parse provides full text — we split by common page separators
  const fullText = pdfData.text;
  const numPages = pdfData.numpages;

  // Create page-level splits
  const pages = [];
  if (numPages === 1) {
    pages.push({ text: fullText, pageNumber: 1 });
  } else {
    // Split the full text roughly by pages
    const avgCharsPerPage = Math.ceil(fullText.length / numPages);
    for (let i = 0; i < numPages; i++) {
      const start = i * avgCharsPerPage;
      const end = Math.min((i + 1) * avgCharsPerPage, fullText.length);
      const pageText = fullText.slice(start, end);
      if (pageText.trim()) {
        pages.push({ text: pageText, pageNumber: i + 1 });
      }
    }
  }

  // Step 2: Chunk the document
  const chunks = chunkPDFPages(pages, {
    filename: originalFilename,
    fileType: "pdf",
    totalPages: numPages,
  }, {
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  console.log(`📝 Created ${chunks.length} chunks from ${numPages} pages`);

  // Step 3: Create collection
  await createCollection(collectionName);

  // Step 4: Generate embeddings in batches
  const EMBED_BATCH_SIZE = 20;
  const allEmbeddings = [];

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const texts = batch.map(c => c.text);
    const embeddings = await embedBatch(texts);
    allEmbeddings.push(...embeddings);
    console.log(`🔢 Embedded ${Math.min(i + EMBED_BATCH_SIZE, chunks.length)}/${chunks.length} chunks`);
  }

  // Step 5: Store in Qdrant
  await storeChunks(collectionName, chunks, allEmbeddings);

  return {
    filename: originalFilename,
    pages: numPages,
    chunks: chunks.length,
    collection: collectionName,
  };
}

/**
 * Ingest a plain text file into the RAG pipeline
 * @param {Buffer} fileBuffer - Text file contents as a Buffer
 * @param {string} collectionName - Qdrant collection name
 * @param {string} originalFilename - Original filename for metadata
 * @returns {Promise<Object>} Ingestion result with stats
 */
export async function ingestText(fileBuffer, collectionName, originalFilename) {
  console.log(`📄 Processing text file: ${originalFilename}`);

  // Step 1: Read the text from buffer
  const text = fileBuffer.toString("utf-8");

  // Step 2: Chunk the document
  const chunks = chunkDocument(text, {
    filename: originalFilename,
    fileType: "text",
    pageNumber: 1,
  }, {
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  console.log(`📝 Created ${chunks.length} chunks`);

  // Step 3: Create collection
  await createCollection(collectionName);

  // Step 4: Generate embeddings in batches
  const EMBED_BATCH_SIZE = 20;
  const allEmbeddings = [];

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const texts = batch.map(c => c.text);
    const embeddings = await embedBatch(texts);
    allEmbeddings.push(...embeddings);
    console.log(`🔢 Embedded ${Math.min(i + EMBED_BATCH_SIZE, chunks.length)}/${chunks.length} chunks`);
  }

  // Step 5: Store in Qdrant
  await storeChunks(collectionName, chunks, allEmbeddings);

  return {
    filename: originalFilename,
    pages: 1,
    chunks: chunks.length,
    collection: collectionName,
  };
}

// =====================================================
// RETRIEVAL + GENERATION: Query → Search → LLM Answer
// =====================================================

/**
 * Answer a user question using the RAG pipeline
 * @param {string} question - User's natural language question
 * @param {string} collectionName - Qdrant collection to search
 * @param {Object[]} chatHistory - Previous conversation messages
 * @returns {Promise<Object>} Answer with sources
 */
export async function answerQuestion(question, collectionName, chatHistory = []) {
  console.log(`❓ Question: "${question}" → Collection: ${collectionName}`);

  // Step 1: Embed the question
  const queryEmbedding = await embedText(question);

  // Step 2: Retrieve top-K relevant chunks from Qdrant
  const results = await searchSimilar(collectionName, queryEmbedding, 5);

  if (results.length === 0) {
    return {
      answer: "I couldn't find any relevant information in the uploaded document to answer your question.",
      sources: [],
    };
  }

  // Step 3: Construct the context from retrieved chunks
  const contextParts = results.map((r, i) => {
    const pageInfo = r.metadata.pageNumber ? `[Page ${r.metadata.pageNumber}]` : "";
    return `--- Source ${i + 1} ${pageInfo} (Relevance: ${(r.score * 100).toFixed(1)}%) ---\n${r.text}`;
  });

  const context = contextParts.join("\n\n");

  // Step 4: Build the system prompt
  const systemPrompt = `You are a helpful document assistant. Your job is to answer questions ONLY based on the provided context from the uploaded document.

CRITICAL RULES:
1. ONLY use information from the provided context to answer questions.
2. If the context doesn't contain enough information to answer, say "I couldn't find enough information in the document to answer this question."
3. DO NOT use your general knowledge to answer. Every claim must be traceable to the context.
4. When referencing information, mention the source page number if available.
5. Be thorough but concise in your answers.
6. If the question is ambiguous, interpret it in the context of the document.
7. Use markdown formatting for better readability (bold, lists, code blocks if relevant).

RETRIEVED CONTEXT FROM DOCUMENT:
${context}`;

  // Step 5: Build chat history for Gemini
  const history = chatHistory.slice(-6).map(msg => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));

  // Step 6: Generate answer with Gemini
  const model = genAI.getGenerativeModel({
    model: LLM_MODEL,
    systemInstruction: systemPrompt,
    generationConfig: {
      temperature: 0.3, // Low temperature for more factual answers
      maxOutputTokens: 1500,
    },
  });

  const chat = model.startChat({ history });
  const response = await chat.sendMessage(question);
  const answer = response.response.text();

  // Step 7: Format sources for the frontend
  const sources = results.map(r => ({
    text: r.text.substring(0, 200) + (r.text.length > 200 ? "..." : ""),
    pageNumber: r.metadata.pageNumber,
    relevance: (r.score * 100).toFixed(1),
  }));

  console.log(`✅ Generated answer with ${sources.length} sources`);

  return { answer, sources };
}
