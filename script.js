
"use strict";

/* =========================================
   NEXA — APPLICATION CORE
========================================= */

const $ = id => document.getElementById(id);

const STORAGE_KEY = "nexa_workspace_v1";

const defaultData = {
  folders: [
    { id: "general", name: "General" },
    { id: "science", name: "Science" },
    { id: "ideas", name: "Ideas" }
  ],
  notes: []
};

let data = loadData();
let currentNoteId = null;
let currentPage = "dashboard";
let currentFolder = null;
let toastTimer = null;
let saveTimer = null;
let recorder = null;
let recordingStream = null;
let recordingChunks = [];
let recordingUrl = null;
let recognition = null;

/* =========================================
   STORAGE
========================================= */

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return structuredClone(defaultData);

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed.notes) ||
        !Array.isArray(parsed.folders)) {
      throw new Error("Invalid workspace");
    }

    return parsed;
  } catch (error) {
    console.error("Could not load workspace:", error);
    return structuredClone(defaultData);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    $("saveStatus").textContent = "Saved";
    return true;
  } catch (error) {
    console.error(error);
    $("saveStatus").textContent = "Storage error";
    toast("Unable to save. Export your workspace as a backup.");
    return false;
  }
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/* =========================================
   UTILITIES
========================================= */

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2400);
}

function wordCount(text) {
  return text.trim()
    ? text.trim().split(/\s+/).length
    : 0;
}

function dateText(timestamp) {
  return new Date(timestamp).toLocaleDateString(
    undefined,
    { day: "numeric", month: "short", year: "numeric" }
  );
}

function getFolderName(id) {
  return data.folders.find(f => f.id === id)?.name || "General";
}

function getNote(id) {
  return data.notes.find(note => note.id === id);
}

/* =========================================
   NAVIGATION
========================================= */

function navigate(page) {
  if (!$(page)) return;

  currentPage = page;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle("active", section.id === page);
  });

  document.querySelectorAll(".nav-item[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const names = {
    dashboard: "Overview",
    notes: "All notes",
    editor: "Note editor",
    audio: "Audio studio",
    insights: "Insights"
  };

  $("pageName").textContent = names[page] || page;

  $("sidebar").classList.remove("open");

  if (page === "dashboard") renderDashboard();
  if (page === "notes") renderNotes();
  if (page === "insights") renderInsights();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    currentFolder = null;
    navigate(button.dataset.page);
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    currentFolder = null;
    navigate(button.dataset.goto);
  });
});

$("menuButton").addEventListener("click", () => {
  $("sidebar").classList.add("open");
});

$("closeSidebar").addEventListener("click", () => {
  $("sidebar").classList.remove("open");
});

/* =========================================
   FOLDERS
========================================= */

function renderFolders() {
  $("folderList").innerHTML = data.folders.map(folder => {
    const count = data.notes.filter(
      note => note.folderId === folder.id
    ).length;

    return `
      <button class="folder-item ${currentFolder === folder.id ? "active" : ""}"
        data-folder="${escapeHTML(folder.id)}">
        <span>▱ ${escapeHTML(folder.name)}</span>
        <span>${count}</span>
      </button>
    `;
  }).join("");

  document.querySelectorAll("[data-folder]").forEach(button => {
    button.addEventListener("click", () => {
      currentFolder = button.dataset.folder;
      $("notesHeading").textContent = getFolderName(currentFolder);
      $("notesSubtitle").textContent = "Notes in this collection.";
      navigate("notes");
      renderFolders();
    });
  });
}

$("addFolder").addEventListener("click", () => {
  const name = prompt("Enter a folder name:");

  if (!name || !name.trim()) return;

  const cleanName = name.trim();

  if (data.folders.some(f =>
    f.name.toLowerCase() === cleanName.toLowerCase()
  )) {
    toast("A folder with that name already exists.");
    return;
  }

  data.folders.push({
    id: makeId(),
    name: cleanName
  });

  persist();
  renderAll();
  toast("Folder created.");
});

/* =========================================
   NOTES
========================================= */

function createNote() {
  const note = {
    id: makeId(),
    title: "",
    body: "",
    folderId: currentFolder || "general",
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  data.notes.unshift(note);
  persist();
  openNote(note.id);
}

function openNote(id) {
  const note = getNote(id);

  if (!note) return;

  currentNoteId = id;

  $("noteTitle").value = note.title;
  $("noteBody").value = note.body;
  $("noteUpdated").textContent = "Updated " + dateText(note.updatedAt);

  renderFolderSelect(note.folderId);
  updateWordCount();
  $("analysisResult").hidden = true;

  navigate("editor");
}

function renderFolderSelect(selected) {
  $("noteFolder").innerHTML = data.folders.map(folder => `
    <option value="${escapeHTML(folder.id)}"
      ${folder.id === selected ? "selected" : ""}>
      ${escapeHTML(folder.name)}
    </option>
  `).join("");
}

function saveCurrentNote() {
  const note = getNote(currentNoteId);
  if (!note) return;

  note.title = $("noteTitle").value.trim();
  note.body = $("noteBody").value;
  note.folderId = $("noteFolder").value;
  note.updatedAt = Date.now();

  persist();
  $("noteUpdated").textContent = "Updated just now";

  updateWordCount();
  renderFolders();
}

function scheduleSave() {
  $("saveStatus").textContent = "Saving...";

  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    saveCurrentNote();
  }, 350);
}

function updateWordCount() {
  const count = wordCount($("noteBody").value);
  $("wordCount").textContent = count + " words";
}

$("noteTitle").addEventListener("input", scheduleSave);

$("noteBody").addEventListener("input", () => {
  updateWordCount();
  scheduleSave();
});

$("noteFolder").addEventListener("change", saveCurrentNote);

$("newNote").addEventListener("click", createNote);
$("topNewNote").addEventListener("click", createNote);
$("firstNote").addEventListener("click", createNote);

$("backNotes").addEventListener("click", () => {
  saveCurrentNote();
  navigate("notes");
});

$("deleteNote").addEventListener("click", () => {
  const note = getNote(currentNoteId);
  if (!note) return;

  if (!confirm("Delete this note permanently?")) return;

  data.notes = data.notes.filter(n => n.id !== currentNoteId);

  currentNoteId = null;
  persist();
  renderAll();
  navigate("notes");
  toast("Note deleted.");
});

/* =========================================
   NOTE CARDS
========================================= */

function makeNoteCard(note) {
  const preview = note.body.trim().slice(0, 140) ||
    "No content yet. Open to start writing.";

  return `
    <article class="note-card" data-open-note="${escapeHTML(note.id)}">
      <div class="note-category">${escapeHTML(getFolderName(note.folderId))}</div>
      <h3>${escapeHTML(note.title || "Untitled note")}</h3>
      <p>${escapeHTML(preview)}</p>
      <small>${wordCount(note.body)} words · ${dateText(note.updatedAt)}</small>
    </article>
  `;
}

function bindNoteCards() {
  document.querySelectorAll("[data-open-note]").forEach(card => {
    card.addEventListener("click", () => {
      openNote(card.dataset.openNote);
    });
  });
}

function renderDashboard() {
  $("totalNotes").textContent = data.notes.length;
  $("totalFolders").textContent = data.folders.length;

  $("totalWords").textContent = data.notes.reduce(
    (sum, note) => sum + wordCount(note.body), 0
  ).toLocaleString();

  const recent = [...data.notes]
    .sort((a,b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  $("recentNotes").innerHTML = recent.map(makeNoteCard).join("");

  $("dashboardEmpty").hidden = data.notes.length > 0;

  bindNoteCards();
}

function renderNotes() {
  let notes = [...data.notes];

  if (currentFolder) {
    notes = notes.filter(n => n.folderId === currentFolder);
  }

  const query = $("searchInput").value.trim().toLowerCase();

  if (query) {
    notes = notes.filter(note =>
      note.title.toLowerCase().includes(query) ||
      note.body.toLowerCase().includes(query) ||
      getFolderName(note.folderId).toLowerCase().includes(query)
    );
  }

  const sort = $("sortNotes").value;

  if (sort === "updated") {
    notes.sort((a,b) => b.updatedAt - a.updatedAt);
  } else if (sort === "created") {
    notes.sort((a,b) => a.createdAt - b.createdAt);
  } else {
    notes.sort((a,b) => a.title.localeCompare(b.title));
  }

  $("noteCount").textContent =
    notes.length + (notes.length === 1 ? " note" : " notes");

  $("allNotes").innerHTML = notes.map(makeNoteCard).join("") ||
    `<div class="empty-state">
      <h3>No notes found.</h3>
      <p>Create a note or try another search.</p>
    </div>`;

  bindNoteCards();
}

/* =========================================
   SEARCH
========================================= */

$("searchInput").addEventListener("input", () => {
  const query = $("searchInput").value.trim();

  if (query && currentPage !== "notes") {
    currentFolder = null;
    navigate("notes");
  }

  if (currentPage === "notes") renderNotes();
});

$("sortNotes").addEventListener("change", renderNotes);

document.addEventListener("keydown", event => {
  if (event.key === "/" &&
      !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $("searchInput").focus();
  }

  if ((event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveCurrentNote();
    toast("Note saved.");
  }
});

/* =========================================
   LOCAL NOTE ANALYSIS
========================================= */

function analyseText(text) {
  const words = text.toLowerCase().match(/[a-z0-9']+/g) || [];

  const stopWords = new Set([
    "the","and","for","that","this","with","from","are","was",
    "were","have","has","had","you","your","they","them","their",
    "but","not","can","will","would","could","should","what",
    "when","where","which","who","how","why","its","into","about",
    "then","than","there","here","also","some","more","very",
    "just","been","being","our","out","all","one","two","use",
    "using","used","each","such","like","because","while","these"
  ]);

  const counts = {};

  words.forEach(word => {
    if (word.length > 3 && !stopWords.has(word)) {
      counts[word] = (counts[word] || 0) + 1;
    }
  });

  const keywords = Object.entries(counts)
    .sort((a,b) => b[1] - a[1])
    .slice(0, 6);

  const sentences = text
    .split(/[.!?]+/)
    .map(s => s.trim())
    .filter(s => s.length > 20);

  return { words, keywords, sentences };
}

function showAnalysis(text, target) {
  const result = analyseText(text);

  target.hidden = false;

  if (!result.words.length) {
    target.textContent = "Write something first to analyse it.";
    return;
  }

  const keywordHTML = result.keywords.map(
    ([word,count]) =>
      `<span class="keyword">${escapeHTML(word)} · ${count}</span>`
  ).join(" ");

  const preview = result.sentences.slice(0,3).map(
    sentence => `<li>${escapeHTML(sentence)}</li>`
  ).join("");

  target.innerHTML = `
    <h3>Quick analysis</h3>
    <p><strong>${result.words.length}</strong> words detected.</p>
    <h4>Frequent terms</h4>
    <div class="keyword-list">${keywordHTML}</div>
    <h4>Extracted sentences</h4>
    <ul>${preview || "<li>No longer sentences detected.</li>"}</ul>
    <p><small>This is local text analysis, not an AI-generated interpretation.</small></p>
  `;
}

$("analyseNote").addEventListener("click", () => {
  showAnalysis($("noteBody").value, $("analysisResult"));
});

/* =========================================
   INSIGHTS
========================================= */

function renderInsights() {
  const total = data.notes.length;

  const words = data.notes.reduce(
    (sum,n) => sum + wordCount(n.body), 0
  );

  $("averageWords").textContent =
    total ? Math.round(words / total) : 0;

  $("insightNotes").textContent = total;

  const combined = data.notes.map(n => n.body).join(" ");
  const analysis = analyseText(combined);

  $("keywordList").innerHTML = analysis.keywords.map(
    ([word,count]) =>
      `<span class="keyword">${escapeHTML(word)} · ${count}</span>`
  ).join("") || "<p>No data yet.</p>";

  const recent = [...data.notes]
    .sort((a,b) => b.updatedAt - a.updatedAt)
    .slice(0, 8);

  $("activityList").innerHTML = recent.map(note => `
    <div class="activity-item">
      <strong>${escapeHTML(note.title || "Untitled note")}</strong>
      <span>${dateText(note.updatedAt)}</span>
    </div>
  `).join("") || "<p>No activity yet.</p>";
}

/* =========================================
   AUDIO RECORDING
========================================= */

$("recordButton").addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder) {
    toast("Audio recording isn't supported in this browser.");
    return;
  }

  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    recordingChunks = [];

    recorder = new MediaRecorder(recordingStream);

    recorder.ondataavailable = event => {
      if (event.data.size > 0) recordingChunks.push(event.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(recordingChunks, {
        type: recorder.mimeType || "audio/webm"
      });

      if (recordingUrl) URL.revokeObjectURL(recordingUrl);

      recordingUrl = URL.createObjectURL(blob);

      $("audioPlayer").src = recordingUrl;
      $("audioPlayer").hidden = false;

      const download = document.createElement("a");
      download.href = recordingUrl;
      download.download = "nexa-recording.webm";
      download.textContent = "Download recording";
      download.className = "text-btn";

      document.querySelector(".audio-card").appendChild(download);

      recordingStream?.getTracks().forEach(track => track.stop());
      recordingStream = null;

      toast("Recording ready.");
    };

    recorder.start();

    $("recordButton").disabled = true;
    $("stopButton").disabled = false;
    $("recordIndicator").classList.add("recording");
    $("recordIndicator").innerHTML = "<span></span> RECORDING";

  } catch (error) {
    console.error(error);
    toast("Microphone permission was denied or unavailable.");
  }
});

$("stopButton").addEventListener("click", () => {
  if (recorder && recorder.state !== "inactive") {
    recorder.stop();
  }

  $("recordButton").disabled = false;
  $("stopButton").disabled = true;
  $("recordIndicator").classList.remove("recording");
  $("recordIndicator").innerHTML = "<span></span> READY";
});

/* =========================================
   AUDIO IMPORT
========================================= */

$("importAudioButton").addEventListener("click", () => {
  $("audioFile").click();
});

$("audioFile").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("audio/")) {
    toast("Please choose an audio file.");
    return;
  }

  if (recordingUrl) URL.revokeObjectURL(recordingUrl);

  recordingUrl = URL.createObjectURL(file);
  $("audioPlayer").src = recordingUrl;
  $("audioPlayer").hidden = false;

  toast("Audio imported for playback.");
  event.target.value = "";
});

/* =========================================
   LIVE SPEECH RECOGNITION
========================================= */

$("speechButton").addEventListener("click", () => {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    toast("Live speech recognition isn't supported here.");
    return;
  }

  if (recognition) {
    recognition.stop();
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = event => {
    let finalText = "";

    for (let i = event.resultIndex;
         i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        finalText += event.results[i][0].transcript + " ";
      }
    }

    $("transcript").value += finalText;
  };

  recognition.onend = () => {
    recognition = null;
    $("speechButton").textContent = "◉ Start live transcription";
  };

  recognition.onerror = event => {
    console.error(event.error);
    toast("Speech recognition error: " + event.error);
  };

  recognition.start();
  $("speechButton").textContent = "■ Stop transcription";
});

$("copyTranscript").addEventListener("click", async () => {
  const text = $("transcript").value;

  try {
    await navigator.clipboard.writeText(text);
    toast("Transcript copied.");
  } catch {
    toast("Clipboard access unavailable.");
  }
});

$("saveTranscript").addEventListener("click", () => {
  const text = $("transcript").value.trim();

  if (!text) {
    toast("There is no transcript to save.");
    return;
  }

  const note = {
    id: makeId(),
    title: "Audio transcript — " + new Date().toLocaleString(),
    body: text,
    folderId: "general",
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  data.notes.unshift(note);

  persist();
  renderAll();
  openNote(note.id);
  toast("Transcript saved as a note.");
});

/* =========================================
   THEME
========================================= */

function setTheme(theme) {
  document.body.classList.toggle("light", theme === "light");

  localStorage.setItem("nexa_theme", theme);

  document.querySelector('meta[name="theme-color"]')
    .content = theme === "light" ? "#f5f5f8" : "#101114";
}

$("themeToggle").addEventListener("click", () => {
  const next = document.body.classList.contains("light")
    ? "dark"
    : "light";

  setTheme(next);
});

/* =========================================
   EXPORT / IMPORT
========================================= */

$("exportData").addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "nexa-workspace-backup.json";
  link.click();

  URL.revokeObjectURL(url);
  toast("Workspace exported.");
});

$("importButton").addEventListener("click", () => {
  $("importFile").click();
});

$("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const imported = JSON.parse(await file.text());

    if (!Array.isArray(imported.notes) ||
        !Array.isArray(imported.folders)) {
      throw new Error("Invalid backup format.");
    }

    if (!confirm("Replace your current workspace with this backup?")) {
      return;
    }

    data = imported;
    currentNoteId = null;
    currentFolder = null;

    persist();
    renderAll();
    navigate("dashboard");
    toast("Workspace imported.");

  } catch (error) {
    console.error(error);
    toast("Invalid workspace backup.");
  }

  event.target.value = "";
});

/* =========================================
   INITIALISATION
========================================= */

function renderAll() {
  renderFolders();
  renderDashboard();
  renderNotes();
  renderInsights();
}

function initialise() {
  setTheme(localStorage.getItem("nexa_theme") || "dark");

  $("currentDate").textContent =
    new Date().toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  renderAll();
  navigate("dashboard");

  if ("serviceWorker" in navigator &&
      location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.warn("Offline setup:", error));
  }
}

initialise();
