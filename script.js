const messageInput = document.getElementById("messageInput");
const chatForm = document.getElementById("chatForm");
const messages = document.getElementById("messages");
const emptyState = document.getElementById("emptyState");
const notesInput = document.getElementById("notesInput");
const notesCount = document.getElementById("notesCount");

let conversation = [];

/* TIME-BASED GREETING */

function updateGreeting() {
  const hour = new Date().getHours();
  const greeting = document.getElementById("greeting");

  if (hour < 12) {
    greeting.textContent = "Good morning.";
  } else if (hour < 18) {
    greeting.textContent = "Good afternoon.";
  } else {
    greeting.textContent = "Good evening.";
  }
}

updateGreeting();

/* CHAT DISPLAY */

function renderMessages() {
  messages.innerHTML = "";

  conversation.forEach(item => {
    const bubble = document.createElement("div");
    bubble.className = `message ${item.role}`;

    if (item.role === "assistant") {
      const label = document.createElement("div");
      label.className = "message-label";
      label.textContent = "NEXA AI";
      bubble.appendChild(label);
    }

    const content = document.createElement("div");
    content.textContent = item.content;
    bubble.appendChild(content);

    messages.appendChild(bubble);
  });

  const isEmpty = conversation.length === 0;
  emptyState.classList.toggle("hidden", !isEmpty);

  if (!isEmpty) {
    document.getElementById("chatContent").scrollTop =
      document.getElementById("chatContent").scrollHeight;
  }
}

/* SEND MESSAGE */

chatForm.addEventListener("submit", event => {
  event.preventDefault();

  const text = messageInput.value.trim();

  if (!text) return;

  conversation.push({
    role: "user",
    content: text
  });

  renderMessages();

  messageInput.value = "";
  messageInput.style.height = "auto";

  /*
    The interface is ready for a real AI backend.
    Until that backend exists, it clearly reports
    that AI is not connected rather than inventing
    an answer.
  */

  conversation.push({
    role: "assistant",
    content: "Your message has been added to this conversation. The AI connection still needs to be configured before I can generate a response."
  });

  renderMessages();
});

/* ENTER TO SEND, SHIFT + ENTER FOR NEW LINE */

messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

/* AUTOMATIC TEXTAREA HEIGHT */

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height =
    Math.min(messageInput.scrollHeight, 120) + "px";
});

/* NEW CHAT */

function clearConversation() {
  conversation = [];
  renderMessages();
}

document.getElementById("newChatButton")
  .addEventListener("click", clearConversation);

document.getElementById("clearChatButton")
  .addEventListener("click", clearConversation);

/* NOTES */

notesInput.addEventListener("input", () => {
  notesCount.textContent =
    `${notesInput.value.length} characters`;
});

document.getElementById("clearNotesButton")
  .addEventListener("click", () => {
    notesInput.value = "";
    notesCount.textContent = "0 characters";
  });

/* MOBILE PANEL SWITCHING */

const mobileTabs = document.querySelectorAll(".mobile-tab");
const chatPanel = document.getElementById("chatPanel");
const notesPanel = document.getElementById("notesPanel");

mobileTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.mobilePanel;

    mobileTabs.forEach(item =>
      item.classList.remove("active")
    );

    tab.classList.add("active");

    if (target === "notesPanel") {
      notesPanel.classList.add("mobile-visible");
      chatPanel.classList.add("mobile-hidden");
    } else {
      notesPanel.classList.remove("mobile-visible");
      chatPanel.classList.remove("mobile-hidden");
    }
  });
});

/* MOBILE SIDEBAR */

document.getElementById("menuButton")
  .addEventListener("click", () => {
    document.querySelector(".sidebar").classList.toggle("open");
  });

/* NAVIGATION PLACEHOLDER */

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(item =>
      item.classList.remove("active")
    );

    button.classList.add("active");

    if (button.dataset.page !== "ai") {
      alert(button.textContent.trim() + " is part of the next build stage.");
    }

    document.querySelector(".sidebar").classList.remove("open");
  });
});

renderMessages();
