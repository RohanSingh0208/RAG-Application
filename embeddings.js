/**
 * Embedding Service (Google Gemini)
 * ==================================
 * Handles generating vector embeddings using Google's text-embedding-004 model.
 * 
 * - Supports batch embedding for efficient processing of multiple chunks
 * - Each embedding is a 768-dimensional vector (text-embedding-004)
 * - Used during both ingestion (indexing documents) and retrieval (embedding queries)
 */

import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 3072;

/**
 * Generate embedding for a single text
 * @param {string} text - Text to embed
 * @returns {Promise<number[]>} Embedding vector
 */
export async function embedText(text) {
  const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
  const result = await model.embedContent(text);
  return result.embedding.values;
}

/**
 * Generate embeddings for multiple texts in batch
 * @param {string[]} texts - Array of texts to embed
 * @returns {Promise<number[][]>} Array of embedding vectors
 */
export async function embedBatch(texts) {
  const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });
  const result = await model.batchEmbedContents({
    requests: texts.map(text => ({
      content: { parts: [{ text }] },
    })),
  });
  return result.embeddings.map(e => e.values);
}

export { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS };
