(function () {
  const scriptTag = document.currentScript;
  if (!scriptTag) return;

  const siteId = scriptTag.getAttribute("data-site-id");
  if (!siteId) return;

  const scriptUrl = new URL(scriptTag.src);
  const apiBase = `${scriptUrl.protocol}//${scriptUrl.host}`;
  const storageKey = `dropchat_history_${siteId}`;

  const host = document.createElement("div");
  host.id = "dropchat-widget-host";
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  let config = {
    name: "Assistant",
    primaryColor: "#111827",
    welcomeMessage: "Hi! How can I help you today?",
  };

  let history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
  } catch (e) {
    history = [];
  }

  function saveHistory() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(history.slice(-12)));
    } catch (e) {}
  }

  function renderWidget() {
    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        .dc-launcher {
          position: fixed; bottom: 20px; right: 20px; z-index: 999999;
          width: 56px; height: 56px; border-radius: 50%; border: none;
          background: ${config.primaryColor}; color: #fff; cursor: pointer;
          box-shadow: 0 8px 24px rgba(0,0,0,0.18); display: flex;
          align-items: center; justify-content: center; transition: transform 0.15s ease;
        }
        .dc-launcher:hover { transform: scale(1.05); }
        .dc-window {
          position: fixed; bottom: 88px; right: 20px; z-index: 999999;
          width: 360px; max-width: calc(100vw - 32px); height: 490px; max-height: calc(100vh - 110px);
          background: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px;
          box-shadow: 0 16px 40px rgba(0,0,0,0.16); display: none;
          flex-direction: column; overflow: hidden;
        }
        .dc-window.open { display: flex; }
        .dc-header {
          background: ${config.primaryColor}; color: #fff; padding: 14px 16px;
          display: flex; justify-content: space-between; align-items: center;
        }
        .dc-title { font-weight: 600; font-size: 15px; }
        .dc-sub { font-size: 11px; opacity: 0.85; }
        .dc-close { background: none; border: none; color: #fff; font-size: 20px; cursor: pointer; line-height: 1; }
        .dc-messages {
          flex: 1; padding: 14px; overflow-y: auto; background: #f9fafb;
          display: flex; flex-direction: column; gap: 10px;
        }
        .dc-msg {
          max-width: 82%; padding: 10px 13px; border-radius: 12px;
          font-size: 14px; line-height: 1.45; white-space: pre-wrap; word-wrap: break-word;
        }
        .dc-msg.bot { background: #ffffff; color: #111827; border: 1px solid #e5e7eb; align-self: flex-start; }
        .dc-msg.user { background: ${config.primaryColor}; color: #ffffff; align-self: flex-end; }
        .dc-form {
          display: flex; border-top: 1px solid #e5e7eb; padding: 10px; background: #fff; gap: 8px;
        }
        .dc-input {
          flex: 1; border: 1px solid #d1d5db; border-radius: 8px; padding: 9px 12px;
          font-size: 14px; outline: none;
        }
        .dc-input:focus { border-color: ${config.primaryColor}; }
        .dc-send {
          background: ${config.primaryColor}; color: #fff; border: none;
          border-radius: 8px; padding: 0 14px; font-weight: 600; font-size: 13px; cursor: pointer;
        }
        .dc-send:disabled { opacity: 0.5; cursor: not-allowed; }
        .dc-footer {
          text-align: center; font-size: 10px; color: #9ca3af; padding: 4px 0 6px; background: #fff;
        }
      </style>

      <div class="dc-window" id="dcWindow">
        <div class="dc-header">
          <div>
            <div class="dc-title">${config.name}</div>
            <div class="dc-sub">Ask us anything</div>
          </div>
          <button class="dc-close" id="dcClose" aria-label="Close chat">&times;</button>
        </div>
        <div class="dc-messages" id="dcMessages"></div>
        <form class="dc-form" id="dcForm">
          <input class="dc-input" id="dcInput" type="text" placeholder="Type your question..." autocomplete="off" required />
          <button class="dc-send" id="dcSend" type="submit">Send</button>
        </form>
        <div class="dc-footer">Powered by DropChat • Isha Systems</div>
      </div>

      <button class="dc-launcher" id="dcLauncher" aria-label="Open chat">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
      </button>
    `;

    const win = shadow.getElementById("dcWindow");
    const launcher = shadow.getElementById("dcLauncher");
    const closeBtn = shadow.getElementById("dcClose");
    const msgBox = shadow.getElementById("dcMessages");
    const form = shadow.getElementById("dcForm");
    const input = shadow.getElementById("dcInput");
    const sendBtn = shadow.getElementById("dcSend");

    function appendBubble(role, text) {
      const div = document.createElement("div");
      div.className = `dc-msg ${role === "user" ? "user" : "bot"}`;
      div.textContent = text;
      msgBox.appendChild(div);
      msgBox.scrollTop = msgBox.scrollHeight;
      return div;
    }

    appendBubble("assistant", config.welcomeMessage);
    history.forEach((m) => appendBubble(m.role, m.content));

    launcher.addEventListener("click", () => {
      win.classList.toggle("open");
      if (win.classList.contains("open")) input.focus();
    });

    closeBtn.addEventListener("click", () => win.classList.remove("open"));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;

      input.value = "";
      sendBtn.disabled = true;
      appendBubble("user", text);
      history.push({ role: "user", content: text });
      saveHistory();

      const typingEl = appendBubble("assistant", "Typing...");

      try {
        const res = await fetch(`${apiBase}/api/v1/widget/${siteId}/chat/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
        });
        const data = await res.json();
        const reply = data.reply || "Sorry, something went wrong.";
        typingEl.textContent = reply;
        history.push({ role: "assistant", content: reply });
        saveHistory();
      } catch (err) {
        typingEl.textContent = "Network error. Please try again.";
      } finally {
        sendBtn.disabled = false;
        input.focus();
      }
    });
  }

  fetch(`${apiBase}/api/v1/widget/${siteId}/config/`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data) => {
      config = { ...config, ...data };
      renderWidget();
    })
    .catch(() => {});
})();
