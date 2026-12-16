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
    title: "Assistant",
    subtitle: "",
    primaryColor: "#111827",
    headerColor: "#0F1F4D",
    welcomeMessage: "Hi! How can I help you today?",
    suggestions: [],
    disclaimer: "",
    launcherLabel: "",
    whatsappUrl: "",
    messengerUrl: "",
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

  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[c])
    );

  const ICON_CHAT = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
  const ICON_CLOSE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
  const ICON_SEND = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21.85 12 3.4 3.6l.01 6.53L16 12 3.41 13.87z"/></svg>`;
  const ICON_WA = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>`;
  const ICON_MS = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.373 0 0 4.974 0 11.111c0 3.498 1.744 6.614 4.469 8.654V24l4.088-2.242c1.092.3 2.246.464 3.443.464 6.627 0 12-4.975 12-11.111C24 4.974 18.627 0 12 0zm1.191 14.963-3.055-3.26-5.963 3.26L10.732 8.1l3.13 3.26L19.752 8.1l-6.561 6.863z"/></svg>`;

  function renderWidget() {
    const primary = config.primaryColor || "#111827";
    const header = config.headerColor || primary;
    const suggestions = Array.isArray(config.suggestions)
      ? config.suggestions.filter(Boolean)
      : [];

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
        .dc-launcher-wrap {
          position: fixed; bottom: 22px; right: 22px; z-index: 2147483000;
          display: flex; align-items: center; gap: 10px;
        }
        .dc-launcher-pill {
          border: none; background: #fff; color: #0F1F4D; cursor: pointer;
          font-size: 17px; font-weight: 600; letter-spacing: -0.2px;
          padding: 17px 26px; border-radius: 999px; white-space: nowrap;
          box-shadow: 0 12px 30px rgba(15,31,77,0.16), 0 2px 6px rgba(15,31,77,0.08);
          transition: transform .15s ease, box-shadow .15s ease;
        }
        .dc-launcher-pill:hover {
          transform: translateY(-1px);
          box-shadow: 0 16px 36px rgba(15,31,77,0.20), 0 2px 6px rgba(15,31,77,0.08);
        }
        .dc-launcher-wrap.open .dc-launcher-pill { display: none; }

        .dc-launcher {
          position: relative; flex: 0 0 auto;
          width: 62px; height: 62px; border-radius: 50%; border: none;
          background: ${primary}; color: #fff; cursor: pointer;
          box-shadow: 0 10px 28px rgba(15,31,77,0.28);
          display: flex; align-items: center; justify-content: center;
          transition: transform .15s ease, box-shadow .15s ease;
        }
        .dc-launcher:hover { transform: scale(1.05); }
        .dc-launcher svg { width: 26px; height: 26px; }
        .dc-dot {
          position: absolute; right: 1px; bottom: 1px;
          width: 15px; height: 15px; border-radius: 50%;
          background: #10B981; border: 2.5px solid #fff;
        }
        .dc-launcher-wrap.open .dc-dot { display: none; }
        @media (max-width: 460px) { .dc-launcher-pill { display: none; } }

        .dc-window {
          position: fixed; bottom: 96px; right: 22px; z-index: 2147483000;
          width: 392px; max-width: calc(100vw - 28px);
          height: 580px; max-height: calc(100vh - 120px);
          background: #fff; border-radius: 18px; overflow: hidden;
          border: 1px solid #E9EEF5;
          box-shadow: 0 24px 60px rgba(15,31,77,0.20), 0 4px 12px rgba(15,31,77,0.08);
          display: none; flex-direction: column;
        }
        .dc-window.open { display: flex; }

        .dc-header {
          background: ${header}; color: #fff;
          padding: 16px 16px 16px 18px;
          display: flex; align-items: center; gap: 12px;
        }
        .dc-header.dc-compact { padding: 11px 14px; gap: 10px; }
        .dc-header.dc-compact .dc-avatar { width: 34px; height: 34px; }
        .dc-header.dc-compact .dc-avatar svg { width: 18px; height: 18px; }
        .dc-header.dc-compact .dc-title { font-size: 17px; }
        .dc-avatar {
          flex: 0 0 auto; width: 44px; height: 44px; border-radius: 50%;
          background: ${primary}; color: #fff;
          display: flex; align-items: center; justify-content: center;
        }
        .dc-headtext { flex: 1; min-width: 0; }
        .dc-title {
          font-size: 19px; font-weight: 700; letter-spacing: -0.2px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .dc-sub {
          font-size: 13px; color: rgba(255,255,255,0.72); margin-top: 2px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .dc-close {
          flex: 0 0 auto; background: none; border: none; color: #fff;
          opacity: .85; cursor: pointer; padding: 6px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
        }
        .dc-close:hover { opacity: 1; background: rgba(255,255,255,0.10); }

        .dc-messages {
          flex: 1; overflow-y: auto; background: #F7F9FC;
          padding: 16px; display: flex; flex-direction: column; gap: 12px;
        }
        .dc-msg {
          max-width: 88%; padding: 14px 16px; border-radius: 16px;
          font-size: 15px; line-height: 1.55; white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .dc-msg.bot {
          background: #fff; color: #0F1F4D; border: 1px solid #E6EBF2;
          align-self: flex-start; box-shadow: 0 1px 2px rgba(15,31,77,0.04);
        }
        .dc-msg.user { background: ${primary}; color: #fff; align-self: flex-end; }
        .dc-msg.typing { color: #94A3B8; }

        .dc-suggestions { display: flex; flex-direction: column; gap: 10px; margin-top: 2px; }
        .dc-suggestion {
          width: 100%; text-align: left; cursor: pointer;
          background: #fff; color: #0F1F4D; font-size: 15px;
          border: 1px solid #E2E8F0; border-radius: 14px; padding: 14px 16px;
          transition: border-color .15s ease, box-shadow .15s ease;
        }
        .dc-suggestion:hover { border-color: #C7D2E0; box-shadow: 0 2px 6px rgba(15,31,77,0.06); }

        .dc-footer { background: #fff; padding: 10px 16px 12px; }

        .dc-handoff {
          display: flex; align-items: center; flex-wrap: nowrap; gap: 6px;
          font-size: 12.5px; color: #94A3B8; padding: 2px 0 10px;
        }
        .dc-handoff-label {
          flex: 0 1 auto; min-width: 0; white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis; margin-right: 2px;
        }
        .dc-pill {
          flex: 0 0 auto;
          display: inline-flex; align-items: center; gap: 5px;
          border-radius: 999px; padding: 6px 10px; font-size: 12.5px;
          font-weight: 600; text-decoration: none; line-height: 1;
        }
        .dc-pill svg { width: 14px; height: 14px; }
        .dc-pill.wa { background: #E9F9F0; color: #12A150; }
        .dc-pill.ms { background: #E9F2FF; color: #1877F2; }
        .dc-pill:hover { filter: brightness(0.97); }
        @media (max-width: 430px) { .dc-handoff-label { display: none; } }

        .dc-form { display: flex; align-items: center; gap: 10px; }
        .dc-input {
          flex: 1; min-width: 0; font-size: 15px; color: #0F1F4D;
          border: 1px solid #E2E8F0; border-radius: 12px;
          padding: 14px 14px; outline: none; background: #fff;
          transition: border-color .15s ease, box-shadow .15s ease;
        }
        .dc-input::placeholder { color: #94A3B8; }
        .dc-input:focus {
          border-color: ${primary};
          box-shadow: 0 0 0 3px ${hexToRgba(primary, 0.15)};
        }
        .dc-send {
          flex: 0 0 auto; width: 50px; height: 50px; border: none;
          border-radius: 12px; background: ${primary}; color: #fff;
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: opacity .15s ease;
        }
        .dc-send:hover { opacity: .92; }
        .dc-send:disabled { opacity: .45; cursor: not-allowed; }

        .dc-disclaimer {
          text-align: center; font-size: 11.5px; line-height: 1.45;
          color: #94A3B8; padding: 8px 4px 0;
        }
      </style>

      <div class="dc-window" id="dcWindow" role="dialog" aria-label="${esc(config.title)}">
        <div class="dc-header${config.subtitle ? "" : " dc-compact"}">
          <div class="dc-avatar">${ICON_CHAT}</div>
          <div class="dc-headtext">
            <div class="dc-title">${esc(config.title)}</div>
            ${config.subtitle ? `<div class="dc-sub">${esc(config.subtitle)}</div>` : ""}
          </div>
          <button class="dc-close" id="dcClose" aria-label="Close chat">${ICON_CLOSE}</button>
        </div>

        <div class="dc-messages" id="dcMessages"></div>

        <div class="dc-footer">
          ${
            config.whatsappUrl || config.messengerUrl
              ? `<div class="dc-handoff">
                   <span class="dc-handoff-label">Prefer to chat directly?</span>
                   ${config.whatsappUrl ? `<a class="dc-pill wa" href="${esc(config.whatsappUrl)}" target="_blank" rel="noopener">${ICON_WA}WhatsApp</a>` : ""}
                   ${config.messengerUrl ? `<a class="dc-pill ms" href="${esc(config.messengerUrl)}" target="_blank" rel="noopener">${ICON_MS}Messenger</a>` : ""}
                 </div>`
              : ""
          }
          <form class="dc-form" id="dcForm">
            <input class="dc-input" id="dcInput" type="text" placeholder="Ask about pricing, terms or privacy..." autocomplete="off" />
            <button class="dc-send" id="dcSend" type="submit" aria-label="Send message">${ICON_SEND}</button>
          </form>
          ${config.disclaimer ? `<div class="dc-disclaimer">${esc(config.disclaimer)}</div>` : ""}
        </div>
      </div>

      <div class="dc-launcher-wrap" id="dcLauncherWrap">
        ${config.launcherLabel ? `<button class="dc-launcher-pill" id="dcLauncherPill" type="button">${esc(config.launcherLabel)}</button>` : ""}
        <button class="dc-launcher" id="dcLauncher" aria-label="Open chat">
          <span id="dcLauncherIcon">${ICON_CHAT}</span>
          <span class="dc-dot" aria-hidden="true"></span>
        </button>
      </div>
    `;

    const win = shadow.getElementById("dcWindow");
    const launcherWrap = shadow.getElementById("dcLauncherWrap");
    const launcher = shadow.getElementById("dcLauncher");
    const launcherPill = shadow.getElementById("dcLauncherPill");
    const launcherIcon = shadow.getElementById("dcLauncherIcon");
    const closeBtn = shadow.getElementById("dcClose");
    const msgBox = shadow.getElementById("dcMessages");
    const form = shadow.getElementById("dcForm");
    const input = shadow.getElementById("dcInput");
    const sendBtn = shadow.getElementById("dcSend");

    function appendBubble(role, text) {
      const div = document.createElement("div");
      div.className = `dc-msg ${role === "user" ? "user" : "bot"}`;
      if (role === "typing") div.className = "dc-msg bot typing";
      div.textContent = text;
      msgBox.appendChild(div);
      msgBox.scrollTop = msgBox.scrollHeight;
      return div;
    }

    let suggestionWrap = null;
    function renderSuggestions() {
      if (!suggestions.length || history.length) return;
      suggestionWrap = document.createElement("div");
      suggestionWrap.className = "dc-suggestions";
      suggestions.forEach((q) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dc-suggestion";
        btn.textContent = q;
        btn.addEventListener("click", () => {
          input.value = q;
          form.dispatchEvent(new Event("submit", { cancelable: true }));
        });
        suggestionWrap.appendChild(btn);
      });
      msgBox.appendChild(suggestionWrap);
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    appendBubble("assistant", config.welcomeMessage);
    history.forEach((m) => appendBubble(m.role, m.content));
    renderSuggestions();

    function setLauncher(open) {
      launcherWrap.classList.toggle("open", open);
      launcherIcon.innerHTML = open ? ICON_CLOSE : ICON_CHAT;
      launcher.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    }

    function toggleWindow() {
      const open = win.classList.toggle("open");
      setLauncher(open);
      if (open) input.focus();
    }

    launcher.addEventListener("click", toggleWindow);
    if (launcherPill) launcherPill.addEventListener("click", toggleWindow);

    closeBtn.addEventListener("click", () => {
      win.classList.remove("open");
      setLauncher(false);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;

      if (suggestionWrap) {
        suggestionWrap.remove();
        suggestionWrap = null;
      }

      input.value = "";
      sendBtn.disabled = true;
      appendBubble("user", text);
      history.push({ role: "user", content: text });
      saveHistory();

      const typingEl = appendBubble("typing", "Typing...");

      try {
        const res = await fetch(`${apiBase}/api/v1/widget/${siteId}/chat/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
        });
        const data = await res.json();
        const reply = data.reply || "Sorry, something went wrong.";
        typingEl.classList.remove("typing");
        typingEl.textContent = reply;
        history.push({ role: "assistant", content: reply });
        saveHistory();
      } catch (err) {
        typingEl.classList.remove("typing");
        typingEl.textContent = "Network error. Please try again.";
      } finally {
        sendBtn.disabled = false;
        msgBox.scrollTop = msgBox.scrollHeight;
        input.focus();
      }
    });
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex).replace("#", "");
    if (clean.length !== 6) return `rgba(17,24,39,${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  fetch(`${apiBase}/api/v1/widget/${siteId}/config/`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data) => {
      config = { ...config, ...data };
      renderWidget();
    })
    .catch(() => {});
})();
