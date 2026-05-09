/**
 * Vector Store Service (Qdrant)
 * ==============================
 * Handles all interactions with the Qdrant vector database:
 * - Collection creation and management
 * - Storing document chunks with their embeddings
 * - Similarity search for retrieval
 * 
 * Each uploaded document gets its own collection for isolation.
 * Collections use cosine similarity for matching.
 */

import { QdrantClient } from "@qdrant/js-client-rest";
import { v4 as uuidv4 } from "uuid";
import { EMBEDDING_DIMENSIONS } from "./embeddings.js";

let client;

/**
 * Initialize the Qdrant client
 */
function getClient() {
  if (!client) {
    client = new QdrantClient({
      url: process.env.QDRANT_URL,
      apiKey: process.env.QDRANT_API_KEY,
    });
  }
  return client;
}

/**
 * Create a new collection for a document
 * @param {string} collectionName - Name of the collection
 * @returns {Promise<void>}
 */
export async function createCollection(collectionName) {
  const qdrant = getClient();

  // Check if collection already exists
  const collections = await qdrant.getCollections();
  const exists = collections.collections.some(c => c.name === collectionName);

  if (!exists) {
    await qdrant.createCollection(collectionName, {
      vectors: {
        size: EMBEDDING_DIMENSIONS,
        distance: "Cosine",
      },
    });
    console.log(`✅ Created collection: ${collectionName}`);
  } else {
    console.log(`ℹ️  Collection already exists: ${collectionName}`);
  }
}

/**
 * Store document chunks with their embeddings in Qdrant
 * @param {string} collectionName - Target collection
 * @param {Object[]} chunks - Array of {text, metadata} objects
 * @param {number[][]} embeddings - Corresponding embedding vectors
 * @returns {Promise<void>}
 */
export async function storeChunks(collectionName, chunks, embeddings) {
  const qdrant = getClient();

  const points = chunks.map((chunk, i) => ({
    id: uuidv4(),
    vector: embeddings[i],
    payload: {
      text: chunk.text,
      ...chunk.metadata,
    },
  }));

  // Upsert in batches of 100 to avoid payload limits
  const BATCH_SIZE = 100;
  for (let i = 0; i < points.length; i += BATCH_SIZE) {
    const batch = points.slice(i, i + BATCH_SIZE);
    await qdrant.upsert(collectionName, { points: batch });
  }

  console.log(`✅ Stored ${points.length} chunks in collection: ${collectionName}`);
}

/**
 * Search for the most similar chunks to a query embedding
 * @param {string} collectionName - Collection to search
 * @param {number[]} queryEmbedding - Query vector
 * @param {number} topK - Number of results to return (default: 5)
 * @returns {Promise<Object[]>} Array of {text, score, metadata} results
 */
export async function searchSimilar(collectionName, queryEmbedding, topK = 5) {
  const qdrant = getClient();

  const results = await qdrant.search(collectionName, {
    vector: queryEmbedding,
    limit: topK,
    with_payload: true,
  });

  return results.map(result => ({
    text: result.payload.text,
    score: result.score,
    metadata: {
      pageNumber: result.payload.pageNumber,
      chunkIndex: result.payload.chunkIndex,
      totalChunks: result.payload.totalChunks,
      filename: result.payload.filename,
      fileType: result.payload.fileType,
    },
  }));
}

/**
 * Delete a collection
 * @param {string} collectionName - Collection to delete
 */
export async function deleteCollection(collectionName) {
  const qdrant = getClient();
  await qdrant.deleteCollection(collectionName);
  console.log(`🗑️  Deleted collection: ${collectionName}`);
}

/**
 * List all collections
 * @returns {Promise<string[]>} Array of collection names
 */
export async function listCollections() {
  const qdrant = getClient();
  const collections = await qdrant.getCollections();
  return collections.collections.map(c => c.name);
}

/**
 * Get collection info (point count, etc.)
 * @param {string} collectionName
 * @returns {Promise<Object>}
 */
export async function getCollectionInfo(collectionName) {
  const qdrant = getClient();
  return await qdrant.getCollection(collectionName);
}
