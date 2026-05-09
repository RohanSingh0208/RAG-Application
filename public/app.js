/**
 * NotebookLM RAG — Frontend Application
 * =======================================
 * Handles:
 *  - File upload with drag & drop
 *  - Real-time progress feedback
 *  - Chat interface with markdown rendering
 *  - Source citations (expandable)
 *  - Auto-resizing textarea
 *  - Chat history management
 */

// =====================================================
// DOM ELEMENTS
// =====================================================

const uploadPanel = document.getElementById("uploadPanel");
const chatPanel = document.getElementById("chatPanel");
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const uploadProgress = document.getElementById("uploadProgress");
const progressFilename = document.getElementById("progressFilename");
const progressStatus = document.getElementById("progressStatus");
const progressBar = document.getElementById("progressBar");
const progressDetail = document.getElementById("progressDetail");
const docIndicator = document.getElementById("docIndicator");
const docName = document.getElementById("docName");
const docMeta = document.getElementById("docMeta");
const chatMessages = document.getElementById("chatMessages");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const newDocBtn = document.getElementById("newDocBtn");
const welcomeMessage = document.getElementById("welcomeMessage");

// =====================================================
// STATE
// =====================================================

let currentDocument = null;
let chatHistory = [];
let isProcessing = false;

// =====================================================
// FILE UPLOAD
// =====================================================

// Browse button
browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});

// Dropzone click
dropzone.addEventListener("click", () => {
  fileInput.click();
});

// File input change
fileInput.addEventListener("change", (e) => {
  if (e.target.files.length > 0) {
    handleFileUpload(e.target.files[0]);
  }
});

// Drag & drop events
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
});

dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  if (e.dataTransfer.files.length > 0) {
    handleFileUpload(e.dataTransfer.files[0]);
  }
});

/**
 * Handle the file upload process
 */
async function handleFileUpload(file) {
  if (isProcessing) return;

  // Validate file type
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "txt", "md", "text"].includes(ext)) {
    showError("Unsupported file type. Please upload a PDF or text file.");
    return;
  }

  // Validate file size
  if (file.size > 20 * 1024 * 1024) {
    showError("File too large. Maximum size is 20MB.");
    return;
  }

  isProcessing = true;

  // Show progress
  uploadProgress.classList.remove("hidden");
  progressFilename.textContent = file.name;
  progressStatus.textContent = "Uploading...";
  progressBar.style.width = "10%";
  progressDetail.textContent = "Sending file to server...";

  try {
    // Simulate progress stages
    await simulateProgress(30, "Parsing document...");
    
    const formData = new FormData();
    formData.append("document", file);

    const response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    await simulateProgress(70, "Chunking & embedding...");

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Upload failed.");
    }

    await simulateProgress(100, "Indexing complete!");
    
    progressStatus.textContent = "✓ Complete";
    progressStatus.style.color = "var(--success)";
    progressDetail.textContent = `Created ${data.document.chunks} chunks from ${data.document.pages} page(s)`;

    // Transition to chat after a brief delay
    setTimeout(() => {
      currentDocument = data.document;
      chatHistory = [];
      showChatPanel();
    }, 1000);

  } catch (error) {
    progressStatus.textContent = "✗ Error";
    progressStatus.style.color = "var(--error)";
    progressDetail.textContent = error.message;
    progressBar.style.background = "var(--error)";
    
    setTimeout(() => {
      uploadProgress.classList.add("hidden");
      progressBar.style.width = "0%";
      progressBar.style.background = "";
      progressStatus.style.color = "";
    }, 3000);
  } finally {
    isProcessing = false;
    fileInput.value = "";
  }
}

function simulateProgress(targetPercent, detail) {
  return new Promise((resolve) => {
    progressBar.style.width = targetPercent + "%";
    progressDetail.textContent = detail;
    setTimeout(resolve, 500);
  });
}

// =====================================================
// CHAT INTERFACE
// =====================================================

/**
 * Show the chat panel
 */
function showChatPanel() {
  uploadPanel.classList.add("hidden");
  chatPanel.classList.remove("hidden");

  // Update document info
  docName.textContent = currentDocument.filename;
  docMeta.textContent = `${currentDocument.pages} pages · ${currentDocument.chunks} chunks`;

  // Update header indicator
  docIndicator.classList.add("active");
  docIndicator.querySelector(".indicator-text").textContent = currentDocument.filename;

  // Reset chat
  chatMessages.innerHTML = "";
  chatMessages.appendChild(createWelcomeMessage());

  // Focus input
  chatInput.focus();
}

/**
 * Show the upload panel (for new document)
 */
function showUploadPanel() {
  chatPanel.classList.add("hidden");
  uploadPanel.classList.remove("hidden");
  uploadProgress.classList.add("hidden");
  progressBar.style.width = "0%";
  progressStatus.style.color = "";
  
  // Reset indicator
  docIndicator.classList.remove("active");
  docIndicator.querySelector(".indicator-text").textContent = "No document loaded";

  currentDocument = null;
  chatHistory = [];
}

// New document button
newDocBtn.addEventListener("click", showUploadPanel);

/**
 * Create welcome message element
 */
function createWelcomeMessage() {
  const div = document.createElement("div");
  div.className = "welcome-message";
  div.id = "welcomeMessage";
  div.innerHTML = `
    <div class="welcome-icon">💬</div>
    <h3>Ready to chat!</h3>
    <p>Ask any question about <strong>${currentDocument.filename}</strong> and I'll find the answer from its content.</p>
    <div class="suggested-questions">
      <p class="suggested-label">Try asking:</p>
      <button class="suggested-btn" data-question="What is the main topic of this document?">What is the main topic?</button>
      <button class="suggested-btn" data-question="Can you summarize the key points of this document?">Summarize the key points</button>
      <button class="suggested-btn" data-question="What are the main conclusions or takeaways from this document?">Main conclusions?</button>
    </div>
  `;

  // Add click handlers for suggested questions
  div.querySelectorAll(".suggested-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      chatInput.value = btn.dataset.question;
      sendMessage();
    });
  });

  return div;
}

// --- Chat Input Handling ---

// Auto-resize textarea
chatInput.addEventListener("input", () => {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + "px";
  sendBtn.disabled = chatInput.value.trim().length === 0;
});

// Send on Enter (Shift+Enter for new line)
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (chatInput.value.trim()) {
      sendMessage();
    }
  }
});

// Send button
sendBtn.addEventListener("click", () => {
  if (chatInput.value.trim()) {
    sendMessage();
  }
});

/**
 * Send a message and get a response
 */
async function sendMessage() {
  const question = chatInput.value.trim();
  if (!question || !currentDocument || isProcessing) return;

  isProcessing = true;

  // Hide welcome message
  const welcome = document.getElementById("welcomeMessage");
  if (welcome) welcome.remove();

  // Add user message
  addMessage("user", question);
  chatInput.value = "";
  chatInput.style.height = "auto";
  sendBtn.disabled = true;

  // Show typing indicator
  const typingId = showTypingIndicator();

  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        documentId: currentDocument.id,
        chatHistory: chatHistory.slice(-6),
      }),
    });

    const data = await response.json();

    // Remove typing indicator
    removeTypingIndicator(typingId);

    if (!response.ok) {
      throw new Error(data.error || "Failed to get answer.");
    }

    // Add assistant message with sources
    addMessage("assistant", data.answer, data.sources);

    // Update chat history
    chatHistory.push(
      { role: "user", content: question },
      { role: "assistant", content: data.answer }
    );

  } catch (error) {
    removeTypingIndicator(typingId);
    addMessage("assistant", `⚠️ Error: ${error.message}. Please try again.`);
  } finally {
    isProcessing = false;
  }
}

/**
 * Add a message to the chat
 */
function addMessage(role, content, sources = null) {
  const msg = document.createElement("div");
  msg.className = `message ${role}`;

  const avatarText = role === "user" ? "U" : "AI";
  const renderedContent = role === "assistant" ? renderMarkdown(content) : escapeHtml(content);

  let sourcesHtml = "";
  if (sources && sources.length > 0) {
    const sourceItems = sources
      .map(
        (s) => `
      <div class="source-item">
        <div class="source-meta">
          ${s.pageNumber ? `<span class="source-page">Page ${s.pageNumber}</span>` : ""}
          <span class="source-relevance">${s.relevance}% match</span>
        </div>
        <p class="source-text">"${escapeHtml(s.text)}"</p>
      </div>
    `
      )
      .join("");

    sourcesHtml = `
      <div class="sources">
        <div class="sources-header" onclick="toggleSources(this)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="9 18 15 12 9 6"/>
          </svg>
          ${sources.length} source${sources.length > 1 ? "s" : ""} from document
        </div>
        <div class="sources-list">
          ${sourceItems}
        </div>
      </div>
    `;
  }

  msg.innerHTML = `
    <div class="message-avatar">${avatarText}</div>
    <div class="message-body">
      <div class="message-content">${renderedContent}</div>
      ${sourcesHtml}
    </div>
  `;

  chatMessages.appendChild(msg);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

/**
 * Toggle sources visibility
 */
window.toggleSources = function (headerEl) {
  headerEl.classList.toggle("expanded");
  const list = headerEl.nextElementSibling;
  list.classList.toggle("visible");
};

/**
 * Show typing indicator
 */
function showTypingIndicator() {
  const id = "typing-" + Date.now();
  const div = document.createElement("div");
  div.className = "message assistant";
  div.id = id;
  div.innerHTML = `
    <div class="message-avatar">AI</div>
    <div class="message-body">
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>
  `;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return id;
}

/**
 * Remove typing indicator
 */
function removeTypingIndicator(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

// =====================================================
// UTILITIES
// =====================================================

/**
 * Simple markdown renderer
 */
function renderMarkdown(text) {
  let html = escapeHtml(text);

  // Code blocks (```...```)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');

  // Inline code (`...`)
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold (**...**)
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic (*...*)
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Unordered lists
  html = html.replace(/^[\s]*[-*]\s+(.+)/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Ordered lists
  html = html.replace(/^[\s]*\d+\.\s+(.+)/gm, '<li>$1</li>');

  // Headers
  html = html.replace(/^### (.+)/gm, '<h4>$1</h4>');
  html = html.replace(/^## (.+)/gm, '<h3>$1</h3>');
  html = html.replace(/^# (.+)/gm, '<h2>$1</h2>');

  // Line breaks → paragraphs
  html = html
    .split(/\n\n+/)
    .map((p) => {
      p = p.trim();
      if (!p) return "";
      if (p.startsWith("<h") || p.startsWith("<ul") || p.startsWith("<ol") || p.startsWith("<pre")) {
        return p;
      }
      return `<p>${p.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");

  return html;
}

/**
 * Escape HTML entities
 */
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Show error toast
 */
function showError(message) {
  // Simple alert for now — could be upgraded to a toast system
  alert(message);
}
