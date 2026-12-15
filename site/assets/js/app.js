/* DropChat marketing site — interactions.
   Sections: 1. nav & scroll spy  2. reveal animations  3. hero tilt
             4. scripted chat demo  5. lead toast  6. modals
   No dependencies; runs as a single IIFE on DOM parse. */

(function () {
  'use strict';

  // Set current year cleanly
  const yearEl = document.getElementById('footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // -------------------------------------------------------------------
  // 3. FAQ Accessible Accordion (Smooth Grid Height Transition)
  // -------------------------------------------------------------------
  document.querySelectorAll('.faq-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      const item = btn.closest('.faq-item');
      const grid = item ? item.querySelector('.faq-content-grid') : null;
      const chevron = btn.querySelector('.faq-chevron');

      btn.setAttribute('aria-expanded', String(!expanded));
      if (grid) grid.classList.toggle('is-open', !expanded);
      if (chevron) chevron.classList.toggle('rotate-180', !expanded);
    });
  });

  // -------------------------------------------------------------------
  // 3b. Scroll Reveal & Active Nav Highlighting (IntersectionObserver)
  // -------------------------------------------------------------------
  const revealEls = document.querySelectorAll('.reveal');
  if (!prefersReducedMotion && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // Active navigation link spy
  const navLinks = document.querySelectorAll('[data-nav-target]');
  const trackedSections = ['how-it-works', 'live-demo', 'lead-capture', 'pricing']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ('IntersectionObserver' in window && trackedSections.length) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const activeId = entry.target.id;
            navLinks.forEach((link) => {
              link.classList.toggle('is-active', link.getAttribute('data-nav-target') === activeId);
            });
          }
        });
      },
      { rootMargin: '-30% 0px -55% 0px' }
    );
    trackedSections.forEach((sec) => navObserver.observe(sec));
  }

  // Subtle Interactive Parallax Tilt on Hero Widget
  const heroStage = document.getElementById('hero-parallax-stage');
  const heroTiltCard = document.getElementById('hero-tilt-card');
  if (!prefersReducedMotion && heroStage && heroTiltCard) {
    heroStage.addEventListener('mousemove', (e) => {
      const rect = heroStage.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width - 0.5;
      const relY = (e.clientY - rect.top) / rect.height - 0.5;
      const rotateY = relX * 7;
      const rotateX = -relY * 7;
      heroTiltCard.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) rotate(-1deg)`;
    });
    heroStage.addEventListener('mouseleave', () => {
      heroTiltCard.style.transform = '';
    });
  }

  // -------------------------------------------------------------------
  // 4. Interactive Scripted Chat Demo Simulation
  // -------------------------------------------------------------------
  const messagesContainer = document.getElementById('demo-chat-messages');
  const chatForm = document.getElementById('demo-chat-form');
  const chatInput = document.getElementById('demo-chat-input');
  const leadToast = document.getElementById('lead-captured-toast');
  const leadTbody = document.getElementById('lead-captures-tbody');
  const leadTableBadge = document.getElementById('lead-table-badge');

  const INITIAL_BOT_GREETING =
    'Hi! I can help with DropChat pricing, what’s included, and how it’s trained on your business. What would you like to know?';

  const SUGGESTION_CHIPS = [
    "What does DropChat cost?",
    'How is it trained on my business?',
    'How do leads reach me?'
  ];

  let isTyping = false;
  let awaitingLeadContact = false;
  let leadAlreadyCaptured = false;
  let lastQuestionBeforeLead = 'Asked about Google Ads management';

  function scrollChatToBottom() {
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  function createBotBubble(text) {
    const div = document.createElement('div');
    div.className =
      'bubble-animate bg-white border border-[#E6EBF2] rounded-[16px] px-4 py-3.5 text-[15px] leading-[1.55] text-[#0F1F4D] max-w-[93%] self-start';
    div.textContent = text;
    return div;
  }

  function createUserBubble(text) {
    const div = document.createElement('div');
    div.className =
      'bubble-animate bg-[#EA580C] text-white rounded-[16px] px-4 py-3.5 text-[15px] leading-[1.55] max-w-[85%] self-end';
    div.textContent = text;
    return div;
  }

  function createUserBubble(text) {
    const div = document.createElement('div');
    div.className =
      'bg-[#EA580C] text-white rounded-[16px] px-4 py-3.5 text-[15px] leading-[1.55] max-w-[85%] self-end';
    div.textContent = text;
    return div;
  }

  function createTypingBubble() {
    const div = document.createElement('div');
    div.id = 'demo-typing-indicator';
    div.setAttribute('aria-label', 'Assistant is typing');
    div.className =
      'bg-white border border-[#E6EBF2] rounded-[16px] px-4 py-3.5 self-start inline-flex items-center gap-1.5';
    div.innerHTML =
      '<span class="typing-dot w-2 h-2 rounded-full bg-[#0F1F4D]"></span>' +
      '<span class="typing-dot w-2 h-2 rounded-full bg-[#0F1F4D]"></span>' +
      '<span class="typing-dot w-2 h-2 rounded-full bg-[#0F1F4D]"></span>';
    return div;
  }

  function renderInitialState() {
    if (!messagesContainer) return;
    messagesContainer.innerHTML = '';
    awaitingLeadContact = false;
    isTyping = false;

    messagesContainer.appendChild(createBotBubble(INITIAL_BOT_GREETING));

    const chipsWrap = document.createElement('div');
    chipsWrap.id = 'demo-initial-chips';
    chipsWrap.className = 'flex flex-col gap-2 mt-1';

    SUGGESTION_CHIPS.forEach((chipText) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'w-full bg-white hover:bg-[#F7F9FC] border border-[#E2E8F0] hover:border-[#0F1F4D]/30 rounded-[14px] px-4 py-3.5 text-[15px] font-medium text-[#0F1F4D] text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]';
      btn.textContent = chipText;
      btn.addEventListener('click', () => {
        handleUserMessage(chipText);
      });
      chipsWrap.appendChild(btn);
    });

    messagesContainer.appendChild(chipsWrap);
    if (messagesContainer) messagesContainer.scrollTop = 0;
  }

  function recordLeadInAdminMock(rawContactText) {
    if (leadToast) {
      leadToast.classList.remove('hidden');
    }
    if (leadAlreadyCaptured || !leadTbody) return;
    leadAlreadyCaptured = true;

    // Extract email or phone cleanly
    const emailMatch = rawContactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const phoneMatch = rawContactText.match(/(\+?\d[\d\s().-]{7,}\d)/);
    const extractedContact = emailMatch
      ? emailMatch[0]
      : phoneMatch
      ? phoneMatch[0].trim()
      : rawContactText.trim();

    const visitorName =
      extractedContact.toLowerCase().startsWith('sarah@') ? 'Sarah (Live Demo)' : 'Live Demo Visitor';

    const tr = document.createElement('tr');
    tr.className = 'bg-[#FFF7ED]/70';
    tr.innerHTML =
      '<td class="py-3.5 px-4 font-semibold text-[#0F1F4D] whitespace-nowrap">' +
      escapeHtml(visitorName) +
      '</td>' +
      '<td class="py-3.5 px-4 text-[#0F172A] whitespace-nowrap">' +
      escapeHtml(extractedContact) +
      '</td>' +
      '<td class="py-3.5 px-4 text-[#64748B]">' +
      escapeHtml(lastQuestionBeforeLead) +
      '</td>' +
      '<td class="py-3.5 px-4 text-[#EA580C] font-semibold whitespace-nowrap">Just now</td>';

    leadTbody.insertBefore(tr, leadTbody.firstChild);
    if (leadTableBadge) {
      leadTableBadge.textContent = 'Admin log · 4 recent';
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function resolveBotResponse(userText) {
    const lower = userText.toLowerCase().trim();
    const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(userText);
    const hasPhone = /\d{3}[-.\s)]*\d{3}[-.\s]*\d{4}/.test(userText);

    // 3) Contact details provided
    if (hasEmail || hasPhone || (awaitingLeadContact && lower.startsWith('yes'))) {
      awaitingLeadContact = false;
      return {
        text: "Thanks! I've passed your details to the team and someone will reach out shortly.",
        capturedLead: true
      };
    }

    // 1) Pricing
    if (lower.includes('9.99') || lower.includes('cost') || lower.includes('price') || lower.includes('included')) {
      awaitingLeadContact = false;
      return {
        text: 'DropChat is $9.99 per month, flat — one plan and no setup fee. That includes an assistant trained on your services, prices, hours and policies, lead capture with email notification, WhatsApp and Messenger handoff, and up to 1,000 answered messages per month.',
        capturedLead: false
      };
    }

    // Training
    if (lower.includes('train') || lower.includes('knowledge') || lower.includes('learn')) {
      awaitingLeadContact = false;
      return {
        text: 'We train it on two things: a fixed onboarding questionnaire (your services, pricing, hours, policies and contact details) and your key website pages. Answers come only from that approved content — if something is not there, it says so instead of guessing.',
        capturedLead: false
      };
    }

    // Leads
    if (lower.includes('lead') || lower.includes('capture')) {
      awaitingLeadContact = false;
      return {
        text: 'When a visitor asks for a quote, a callback or a booking, the assistant asks for a name and an email or phone number, then saves the lead and emails it to you. Every lead is also kept in the admin, so nothing is lost if they close the tab.',
        capturedLead: false
      };
    }

    // Cancel anytime question
    if (lower.includes('cancel')) {
      awaitingLeadContact = false;
      return {
        text: "Yes, you can cancel anytime with 14 days' notice before your next billing date. There are no long-term lock-in contracts or cancellation fees.",
        capturedLead: false
      };
    }

    // Spanish greeting / question
    if (lower.includes('hola') || lower.includes('precio') || lower.includes('español')) {
      awaitingLeadContact = false;
      return {
        text: '¡Hola! DropChat cuesta $9.99 al mes, sin costo de instalación. Incluye un asistente entrenado con tus servicios, precios, horarios y políticas, captura de leads y hasta 1,000 mensajes respondidos al mes. ¿Te gustaría que alguien te contacte?',
        capturedLead: false
      };
    }

    // 2) Unknown question / Google Ads / out of scope -> refuse to guess & offer callback
    lastQuestionBeforeLead = 'Asked: "' + userText.slice(0, 65) + '"';
    awaitingLeadContact = true;
    return {
      text: "I don't have that exact detail. I can have the team follow up with you — would you like to leave a name and email or phone number?",
      capturedLead: false
    };
  }

  function handleUserMessage(rawText) {
    const text = rawText.trim();
    if (!text || isTyping || !messagesContainer) return;

    // Remove initial chips once conversation starts
    const initialChips = document.getElementById('demo-initial-chips');
    if (initialChips) initialChips.remove();

    messagesContainer.appendChild(createUserBubble(text));
    scrollChatToBottom();

    isTyping = true;
    const typingEl = createTypingBubble();
    messagesContainer.appendChild(typingEl);
    scrollChatToBottom();

    const delay = prefersReducedMotion ? 150 : 900;

    setTimeout(() => {
      const existingTyping = document.getElementById('demo-typing-indicator');
      if (existingTyping) existingTyping.remove();

      const reply = resolveBotResponse(text);
      messagesContainer.appendChild(createBotBubble(reply.text));
      isTyping = false;
      scrollChatToBottom();

      if (reply.capturedLead) {
        recordLeadInAdminMock(text);
      }
    }, delay);
  }

  if (chatForm && chatInput) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = chatInput.value;
      if (!val.trim()) return;
      chatInput.value = '';
      handleUserMessage(val);
    });
  }

  // Chips below the window fill the input and focus it
  document.querySelectorAll('[data-fill-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prompt = btn.getAttribute('data-fill-prompt') || '';
      if (chatInput) {
        chatInput.value = prompt;
        chatInput.focus();
      }
    });
  });

  // Right-column "Test this ->" buttons send the scenario directly
  document.querySelectorAll('[data-send-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prompt = btn.getAttribute('data-send-prompt') || '';
      handleUserMessage(prompt);
    });
  });

  // Reset buttons
  ['demo-reset-icon-btn', 'demo-reset-text-btn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', () => {
        renderInitialState();
        if (chatInput) chatInput.value = '';
      });
    }
  });

  // Floating bottom-right launcher scrolls smoothly to Live Demo and focuses input
  const floatingLauncherBtn = document.getElementById('floating-launcher-btn');
  const liveDemoSection = document.getElementById('live-demo');
  if (floatingLauncherBtn && liveDemoSection) {
    floatingLauncherBtn.addEventListener('click', () => {
      liveDemoSection.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      setTimeout(() => {
        if (chatInput) chatInput.focus({ preventScroll: true });
      }, 450);
    });
  }

  // Initialize demo chat state on load
  renderInitialState();

  // -------------------------------------------------------------------
  // 5. Accessible Modals (Book a Demo + Legal / Handoff Notices)
  // -------------------------------------------------------------------
  const bookingModal = document.getElementById('booking-modal');
  const bookingFormView = document.getElementById('booking-form-view');
  const bookingSuccessView = document.getElementById('booking-success-view');
  const bookingForm = document.getElementById('booking-form');
  const bookingPlanInput = document.getElementById('booking-plan-input');
  const bookingSuccessMsg = document.getElementById('booking-success-msg');

  let lastFocusedEl = null;

  function openBookingModal(planName) {
    if (!bookingModal) return;
    lastFocusedEl = document.activeElement;
    if (bookingPlanInput) bookingPlanInput.value = planName || '';
    if (bookingFormView) bookingFormView.classList.remove('hidden');
    if (bookingSuccessView) bookingSuccessView.classList.add('hidden');
    bookingModal.classList.remove('hidden');
    const nameField = document.getElementById('booking-name');
    if (nameField) nameField.focus();
  }

  function closeBookingModal() {
    if (!bookingModal) return;
    bookingModal.classList.add('hidden');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  document.querySelectorAll('[data-open-booking]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const plan = btn.getAttribute('data-plan') || '';
      openBookingModal(plan);
    });
  });

  ['close-booking-modal', 'close-booking-done'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', closeBookingModal);
  });

  if (bookingModal) {
    bookingModal.addEventListener('click', (e) => {
      if (e.target === bookingModal) closeBookingModal();
    });
  }

  if (bookingForm) {
    bookingForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (document.getElementById('booking-name').value || '').trim();
      const email = (document.getElementById('booking-email').value || '').trim();
      const plan = bookingPlanInput ? bookingPlanInput.value : '';

      if (bookingSuccessMsg) {
        bookingSuccessMsg.textContent =
          'Thanks' +
          (name ? ', ' + name : '') +
          '! Isha Systems will reach out to ' +
          email +
          (plan ? ' regarding ' + plan : '') +
          ' to confirm a 15-minute demo call.';
      }

      bookingFormView.classList.add('hidden');
      bookingSuccessView.classList.remove('hidden');
      bookingForm.reset();
    });
  }

  // Info Modal (for WhatsApp/Messenger handoff preview & Privacy/Terms links)
  const infoModal = document.getElementById('info-modal');
  const infoModalTitle = document.getElementById('info-modal-title');
  const infoModalBody = document.getElementById('info-modal-body');

  function openInfoModal(title, body) {
    if (!infoModal) return;
    lastFocusedEl = document.activeElement;
    infoModalTitle.textContent = title;
    infoModalBody.textContent = body;
    infoModal.classList.remove('hidden');
    const okBtn = document.getElementById('info-modal-ok');
    if (okBtn) okBtn.focus();
  }

  function closeInfoModal() {
    if (!infoModal) return;
    infoModal.classList.add('hidden');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  document.querySelectorAll('[data-handoff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const channel = btn.getAttribute('data-handoff');
      openInfoModal(
        channel + ' Direct Handoff',
        'On a live client site, clicking ' +
          channel +
          ' opens your business ' +
          channel +
          ' thread directly so visitors who prefer a human can message your team right away.'
      );
    });
  });

  document.querySelectorAll('[data-legal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-legal');
      if (type === 'privacy') {
        openInfoModal(
          'Privacy Policy — DropChat by Isha Systems LLC',
          'DropChat processes visitor questions solely to return grounded answers from each business client’s approved content and to deliver requested callback leads to that business.'
        );
      } else {
        openInfoModal(
          'Terms of Service — DropChat by Isha Systems LLC',
          'DropChat is provided as a domain-locked website assistant with configurable monthly message caps and per-IP rate limiting. Answers are strictly grounded in client-approved website and onboarding content.'
        );
      }
    });
  });

  ['close-info-modal', 'info-modal-ok'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', closeInfoModal);
  });

  if (infoModal) {
    infoModal.addEventListener('click', (e) => {
      if (e.target === infoModal) closeInfoModal();
    });
  }

  // Hide the floating launcher while the hero mock is visible, so it does
  // not overlap the chat window showcase.
  const floatingLauncher = document.getElementById('floating-launcher');
  const heroSection = document.getElementById('hero-section');
  if (floatingLauncher && heroSection && 'IntersectionObserver' in window) {
    const heroObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          floatingLauncher.classList.toggle('hero-hidden', entry.isIntersecting);
        });
      },
      { threshold: 0.15 }
    );
    heroObserver.observe(heroSection);
  }

  // Close modals on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (bookingModal && !bookingModal.classList.contains('hidden')) closeBookingModal();
      if (infoModal && !infoModal.classList.contains('hidden')) closeInfoModal();
    }
  });
})();
