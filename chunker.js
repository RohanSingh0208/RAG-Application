/**
 * Recursive Character Text Splitter
 * ===================================
 * Chunking Strategy: Recursive Character Splitting with Overlap
 * 
 * This module implements a recursive text splitting strategy that:
 * 1. Tries to split text by the most semantically meaningful separator first
 *    (paragraphs → sentences → words → characters)
 * 2. If a chunk is still too large, it recursively splits using the next separator
 * 3. Maintains configurable overlap between chunks to preserve context at boundaries
 * 
 * Why this strategy?
 * - Preserves paragraph and sentence boundaries when possible
 * - Maintains semantic coherence within each chunk
 * - Overlap ensures that information at chunk boundaries isn't lost during retrieval
 * - Recursive approach gracefully handles documents with varying structure
 * 
 * Configuration:
 * - chunkSize: Target maximum size of each chunk (default: 1000 characters)
 * - chunkOverlap: Number of overlapping characters between consecutive chunks (default: 200)
 * - separators: Ordered list of separators to try, from most to least meaningful
 */

const DEFAULT_SEPARATORS = [
  "\n\n",   // Double newline — paragraph boundaries (most meaningful)
  "\n",     // Single newline — line breaks
  ". ",     // Period + space — sentence boundaries
  "? ",     // Question mark — sentence boundaries
  "! ",     // Exclamation — sentence boundaries  
  "; ",     // Semicolon — clause boundaries
  ", ",     // Comma — phrase boundaries
  " ",      // Space — word boundaries
  ""        // Character level — last resort
];

/**
 * Split text into chunks using recursive character splitting
 * @param {string} text - The text to split
 * @param {Object} options - Configuration options
 * @param {number} options.chunkSize - Maximum chunk size in characters (default: 1000)
 * @param {number} options.chunkOverlap - Overlap between chunks in characters (default: 200)
 * @param {string[]} options.separators - Ordered separators to try
 * @returns {string[]} Array of text chunks
 */
export function splitText(text, options = {}) {
  const {
    chunkSize = 1000,
    chunkOverlap = 200,
    separators = DEFAULT_SEPARATORS
  } = options;

  if (!text || text.trim().length === 0) return [];
  if (text.length <= chunkSize) return [text.trim()];

  return recursiveSplit(text, chunkSize, chunkOverlap, separators);
}

/**
 * Core recursive splitting logic
 */
function recursiveSplit(text, chunkSize, chunkOverlap, separators) {
  const chunks = [];

  // Find the best separator that actually exists in the text
  let bestSeparator = "";
  let remainingSeparators = [];

  for (let i = 0; i < separators.length; i++) {
    if (separators[i] === "" || text.includes(separators[i])) {
      bestSeparator = separators[i];
      remainingSeparators = separators.slice(i + 1);
      break;
    }
  }

  // Split by the best separator
  const parts = bestSeparator === "" ? [...text] : text.split(bestSeparator);

  let currentChunk = "";

  for (const part of parts) {
    const candidate = currentChunk
      ? currentChunk + bestSeparator + part
      : part;

    if (candidate.length <= chunkSize) {
      currentChunk = candidate;
    } else {
      // Save current chunk if it has content
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }

      // If this part alone exceeds chunkSize, recursively split it
      if (part.length > chunkSize && remainingSeparators.length > 0) {
        const subChunks = recursiveSplit(part, chunkSize, chunkOverlap, remainingSeparators);
        chunks.push(...subChunks);
        currentChunk = "";
      } else {
        currentChunk = part;
      }
    }
  }

  // Don't forget the last chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  // Apply overlap between consecutive chunks
  if (chunkOverlap > 0 && chunks.length > 1) {
    return applyOverlap(chunks, chunkOverlap);
  }

  return chunks;
}

/**
 * Apply overlap between consecutive chunks to preserve boundary context
 * @param {string[]} chunks - Array of text chunks
 * @param {number} overlap - Number of characters to overlap
 * @returns {string[]} Chunks with overlap applied
 */
function applyOverlap(chunks, overlap) {
  const result = [chunks[0]];

  for (let i = 1; i < chunks.length; i++) {
    const prevChunk = chunks[i - 1];
    // Take the last 'overlap' characters from the previous chunk
    const overlapText = prevChunk.slice(-Math.min(overlap, prevChunk.length));
    const merged = overlapText + " " + chunks[i];
    result.push(merged.trim());
  }

  return result;
}

/**
 * Process a document into chunks with metadata
 * @param {string} text - Document text
 * @param {Object} metadata - Document metadata (filename, etc.)
 * @param {Object} options - Chunking options
 * @returns {Object[]} Array of chunk objects with text and metadata
 */
export function chunkDocument(text, metadata = {}, options = {}) {
  const chunks = splitText(text, options);

  return chunks.map((chunk, index) => ({
    text: chunk,
    metadata: {
      ...metadata,
      chunkIndex: index,
      totalChunks: chunks.length,
      chunkSize: chunk.length
    }
  }));
}

/**
 * Process a PDF document with page-level chunking
 * Each page is first treated independently, then further split if needed
 * @param {Object[]} pages - Array of {text, pageNumber} objects
 * @param {Object} metadata - Document metadata
 * @param {Object} options - Chunking options
 * @returns {Object[]} Array of chunk objects with text and metadata
 */
export function chunkPDFPages(pages, metadata = {}, options = {}) {
  const allChunks = [];
  let globalIndex = 0;

  for (const page of pages) {
    if (!page.text || page.text.trim().length === 0) continue;

    const pageChunks = splitText(page.text, options);

    for (const chunk of pageChunks) {
      allChunks.push({
        text: chunk,
        metadata: {
          ...metadata,
          pageNumber: page.pageNumber,
          chunkIndex: globalIndex,
          chunkSize: chunk.length
        }
      });
      globalIndex++;
    }
  }

  // Add totalChunks to all
  return allChunks.map(c => ({
    ...c,
    metadata: { ...c.metadata, totalChunks: allChunks.length }
  }));
}
