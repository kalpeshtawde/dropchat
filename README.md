# DropChat (by Isha Systems)

**DropChat** is a multi-tenant, plug-and-play AI website assistant built with **Python 3.12, Django 5, PostgreSQL 16 (`pgvector`), Docker, and Vanilla JS (Shadow DOM)**.

Business owners get a single `<script>` tag trained on their structured business profile and website pages—featuring strict domain allowlisting, monthly message quotas, SHA-256 change-detected web scraping, and instant email lead capture.

---

## Table of Contents

1. [System Architecture & Tech Stack](#1-system-architecture--tech-stack)
2. [Prerequisites](#2-prerequisites)
3. [Project Structure](#3-project-structure)
4. [Environment Configuration](#4-environment-configuration)
5. [Local Installation & Docker Setup](#5-local-installation--docker-setup)
6. [Database & Admin Setup](#6-database--admin-setup)
7. [Customer Onboarding & Vector Indexing](#7-customer-onboarding--vector-indexing)
8. [Website Embedding Guide](#8-website-embedding-guide)
9. [API Endpoints Reference](#9-api-endpoints-reference)
10. [Local Testing Checklist](#10-local-testing-checklist)
11. [Troubleshooting](#11-troubleshooting)
12. [Production Deployment (VPS + Nginx + SSL)](#12-production-deployment-vps--nginx--ssl)

---

## 1. System Architecture & Tech Stack

- **Backend Framework:** Python 3.12, Django 5.1, Gunicorn, WhiteNoise
- **Database & Vector Search:** PostgreSQL 16 with `pgvector` extension (`text-embedding-3-small`, 1,536 dimensions, cosine similarity)
- **LLM & Function Calling:** OpenAI `gpt-4o-mini` with low-temperature (`0.1`) strict grounding rules and `capture_lead` tool calling
- **Web Scraper & Change Detection:** `trafilatura` for boilerplate-free text extraction + `SHA-256` content hashing with length-shrinkage guardrails
- **Embeddable Frontend:** Zero-dependency Vanilla JS widget inside an isolated Shadow DOM (`static/widget.js`)
- **Security & Cost Guardrails:**
  - Strict `Origin` / `Referer` domain allowlisting per tenant
  - Per-IP hourly rate limiting (`25 messages/hour`)
  - Per-tenant 30-day rolling message cap (`1,000 messages/month` default)
  - Automatic protection against overwriting valid knowledge chunks when a target site returns empty SPA shells or `403`/`503` error pages

---

## 2. Prerequisites

Before running DropChat locally or on a server, ensure you have:

- **Docker** (Docker Desktop on macOS/Windows, or Docker Engine + Compose plugin on Linux)
- **Git** (for version control and deployment)
- **OpenAI API Key** with access to `gpt-4o-mini` and `text-embedding-3-small`
- **SMTP Credentials** *(Optional for local dev, required in production)* for sending lead capture notification emails (e.g., Zoho Mail, AWS SES, or Postmark)

---

## 3. Project Structure

```text
dropchat/
├── docker-compose.yml                # Multi-container setup (PostgreSQL pgvector + Django web)
├── Dockerfile                        # Python 3.12 slim container definition
├── requirements.txt                  # Python dependencies
├── .env.example                      # Environment variable template
├── .gitignore                        # Git ignore rules
├── README.md                         # Project documentation
├── manage.py                         # Django CLI entrypoint
├── config/
│   ├── __init__.py
│   ├── settings.py                   # Django, database, OpenAI, and SMTP settings
│   ├── urls.py                       # Root URL routing
│   └── wsgi.py                       # Gunicorn WSGI entrypoint
├── core/
│   ├── __init__.py
│   ├── admin.py                      # Tenant, WebsitePage, KnowledgeChunk, and LeadCapture admin UI
│   ├── apps.py                       # App config & pgvector extension hook
│   ├── models.py                     # Multi-tenant database models & VectorField
│   ├── services.py                   # Scraper, SHA-256 diffing, embeddings, RAG retrieval, OpenAI chat
│   ├── urls.py                       # Widget config, chat API, and demo page routes
│   ├── views.py                      # CORS, domain allowlist, rate limiting, and API endpoints
│   └── migrations/
│       ├── __init__.py
│       └── 0001_enable_pgvector.py   # Initial migration enabling PostgreSQL vector extension
└── static/
    └── widget.js                     # Self-contained Shadow DOM chat widget
```

---

## 4. Environment Configuration

Copy the template environment file into `.env`:

```bash
cp .env.example .env
```

Open `.env` and populate all required variables:

```env
# Django Core
DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1

# PostgreSQL Database (matches docker-compose.yml service names)
POSTGRES_DB=dropchat
POSTGRES_USER=dropchat
POSTGRES_PASSWORD=dropchat_secret
POSTGRES_HOST=db
POSTGRES_PORT=5432

# OpenAI API
OPENAI_API_KEY=sk-proj-your-actual-openai-api-key
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBED_MODEL=text-embedding-3-small

# SMTP Email Settings for Lead Notifications (e.g., Zoho Mail)
EMAIL_HOST=smtp.zoho.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=notifications@ishasystems.com
EMAIL_HOST_PASSWORD=your-smtp-app-password
DEFAULT_FROM_EMAIL=DropChat by Isha Systems <notifications@ishasystems.com>
```

---

## 5. Local Installation & Docker Setup

### Step 1: Verify Port Availability
`docker-compose.yml` maps host port **`8005`** to container port **`8000`** (`8005:8000`) to avoid conflicts with other local services on port `8000`. If `8005` is also in use, update the `ports` mapping under `web` in `docker-compose.yml`.

### Step 2: Build and Launch the Containers
From the `dropchat/` root directory, run:

```bash
docker compose up -d --build
```

This command:
1. Starts `dropchat_db` using `pgvector/pgvector:pg16` and waits until PostgreSQL passes its health check.
2. Builds the `dropchat_web` Python image.
3. Generates and runs Django migrations (enabling the `vector` extension first).
4. Collects static files into `staticfiles/` for WhiteNoise.
5. Starts Gunicorn with 3 workers on port `8000` (exposed on `http://localhost:8005`).

### Step 3: Verify Container Logs
Confirm both containers are running cleanly without errors:

```bash
docker compose ps
docker compose logs -f web
```

Press `Ctrl+C` to exit the log stream once you see `Listening at: [http://0.0.0.0:8000](http://0.0.0.0:8000)`.

---

## 6. Database & Admin Setup

### Step 1: Create a Superuser Account
Run the Django management command inside the running `web` container:

```bash
docker compose exec web python manage.py createsuperuser
```

Enter your desired username, email address, and password when prompted.

### Step 2: Log Into the Admin Portal
Open your browser and navigate to:
- **Admin URL:** `http://localhost:8005/admin/`

*(Always use `localhost:8005` rather than `0.0.0.0:8005` so Django's `ALLOWED_HOSTS` and the widget's domain allowlist match properly.)*

---

## 7. Customer Onboarding & Vector Indexing

Follow this workflow to onboard a new business client:

1. In Django Admin (`http://localhost:8005/admin/`), go to **Tenants → Add Tenant**.
2. **Account & Security:**
   - **Name:** Customer's business name (e.g., `Isha Systems`).
   - **Allowed domains:** Comma-separated hostnames without `https://` or ports (e.g., `localhost, 127.0.0.1, clientdomain.com, [www.clientdomain.com](https://www.clientdomain.com)`).
   - **Is active:** Keep checked (`True`). Unchecking immediately disables the widget on the client's site.
   - **Lead notification email:** Destination email where captured visitor leads are sent.
3. **Widget Appearance:**
   - **Primary color:** Brand hex color (e.g., `#111827` or `#2563EB`).
   - **Welcome message:** Initial greeting displayed when a visitor opens the chat window.
4. **Fixed Onboarding Questionnaire:**
   - Fill out **Business summary**, **Services and pricing**, **Hours and locations**, **Policies and FAQs**, and **Contact details**. These structured fields act as the guaranteed baseline knowledge source.
5. **Website Pages (Inline Table):**
   - Add the customer's key public URLs (e.g., `[https://clientdomain.com](https://clientdomain.com)`, `[https://clientdomain.com/services](https://clientdomain.com/services)`, `[https://clientdomain.com/faq](https://clientdomain.com/faq)`).
6. Click **Save**.
7. **Index the Knowledge Base:**
   - Return to the **Tenants** list view.
   - Check the box next to the tenant.
   - Select **`Crawl URLs & Re-index Vector Knowledge Base`** from the **Action** dropdown and click **Go**.
   - *(If you only updated the structured questionnaire fields and do not want to re-crawl URLs, choose **`Re-index Vector Knowledge Base (Skip Web Crawl)`** instead.)*

---

## 8. Website Embedding Guide

1. Copy the tenant's auto-generated **Site ID** (format: `dc_xxxxxxxxxxxx`) from the **Tenants** table in Django Admin.
2. Paste this single `<script>` tag right before the closing `</body>` tag of the customer's website (or inside WordPress, Wix, Squarespace, or Shopify custom footer code injection):

### Local Development Embed
```html
<script src="http://localhost:8005/static/widget.js" data-site-id="dc_xxxxxxxxxxxx" defer></script>
```

### Production Embed
```html
<script src="https://dropchat.ishasystems.com/static/widget.js" data-site-id="dc_xxxxxxxxxxxx" defer></script>
```

---

## 9. API Endpoints Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Local preview page rendering the first active tenant's chat widget |
| `GET` | `/admin/` | Django administration dashboard |
| `GET` | `/api/v1/widget/<site_id>/config/` | Returns widget branding (`name`, `primaryColor`, `welcomeMessage`) after validating `Origin` |
| `POST` | `/api/v1/widget/<site_id>/chat/` | Accepts `{"messages": [...]}` JSON, enforces rate/quota limits, runs vector search + OpenAI chat, and returns `{"reply": "..."}` |

---

## 10. Local Testing Checklist

1. Open **`http://localhost:8005/`** in your browser.
2. Click the floating chat icon in the bottom-right corner.
3. **Verify Grounded Q&A:** Ask specific questions about services, pricing, or hours entered in the tenant's profile.
4. **Verify Anti-Hallucination Guardrail:** Ask about a service or policy not present in the knowledge base and confirm the assistant refuses to guess.
5. **Verify Lead Capture:** Type *"Can someone call me about a quote? My name is Alex and my email is alex@example.com"*. Confirm the assistant acknowledges the request and creates a record under **Lead captures** in Django Admin.
6. **Verify Usage Counter:** Refresh the **Tenants** list in Django Admin and confirm `Messages used this month` incremented.

---

## 11. Troubleshooting

- **`DisallowedHost` on `0.0.0.0:8005`:** Access the app via `http://localhost:8005/` instead of `0.0.0.0:8005`, or add `0.0.0.0` to `ALLOWED_HOSTS` in `.env` and the tenant's `Allowed domains`.
- **Chat bubble does not appear on a page:**
  - Verify `Is active` is checked on the Tenant.
  - Ensure the exact hostname (e.g., `localhost` or `[www.example.com](https://www.example.com)`) is listed in `Allowed domains`.
  - Check browser DevTools → Network tab for a `403 Domain not authorized` response on `/config/`.
- **Web page crawl shows `Skipped: Content too short`:** The target URL may block non-browser user agents or rely purely on client-side JavaScript rendering. Paste key text directly into the tenant's **Fixed Onboarding Questionnaire** fields and run `Re-index Vector Knowledge Base (Skip Web Crawl)`.
- **Resetting the local database completely:**
  ```bash
  docker compose down -v
  docker compose up -d --build
  docker compose exec web python manage.py createsuperuser
  ```

---

## 12. Production Deployment (VPS + Nginx + SSL)

### Step 1: DNS & Environment Hardening
1. Point an `A` record for `dropchat.ishasystems.com` to your VPS IP address.
2. Update `.env` on the server:
   ```env
   DEBUG=False
   ALLOWED_HOSTS=dropchat.ishasystems.com
   DJANGO_SECRET_KEY=<generate-a-strong-50-char-random-key>
   ```
3. Start the containers on the server:
   ```bash
   docker compose up -d --build
   ```

### Step 2: Nginx Reverse Proxy Configuration
Create `/etc/nginx/sites-available/dropchat.ishasystems.com`:

```nginx
server {
    listen 80;
    server_name dropchat.ishasystems.com;

    location / {
        proxy_pass http://127.0.0.1:8005;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable the site and issue a free SSL certificate with Certbot:
```bash
sudo ln -s /etc/nginx/sites-available/dropchat.ishasystems.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d dropchat.ishasystems.com
```

### Step 3: Optional Monthly Content Refresh Cron Job
Schedule a monthly cron job on your VPS to re-check client pages (only re-embedding pages whose `SHA-256` text hash has changed):

```bash
0 3 1 * * docker compose -f /opt/dropchat/docker-compose.yml exec -T web python manage.py shell -c "from core.models import Tenant; from core.services import reindex_tenant_knowledge; [reindex_tenant_knowledge(t, True) for t in Tenant.objects.filter(is_active=True)]"
```
