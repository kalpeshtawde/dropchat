import hashlib
import json
import logging
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from openai import OpenAI
from pgvector.django import CosineDistance
import trafilatura
from .models import KnowledgeChunk, LeadCapture, Tenant, WebsitePage

logger = logging.getLogger(__name__)
client = OpenAI(api_key=settings.OPENAI_API_KEY)


def chunk_text(
    text: str, chunk_size: int = 350, overlap: int = 50
) -> list[str]:
  words = text.split()
  if not words:
    return []
  chunks = []
  start = 0
  while start < len(words):
    end = start + chunk_size
    chunks.append(" ".join(words[start:end]))
    start += chunk_size - overlap
  return chunks


def get_embeddings(texts: list[str]) -> list[list[float]]:
  if not texts:
    return []
  response = client.embeddings.create(
      model=settings.OPENAI_EMBED_MODEL,
      input=texts,
  )
  return [item.embedding for item in response.data]


def crawl_page_if_changed(page: WebsitePage) -> bool:
  try:
    downloaded = trafilatura.fetch_url(page.url)
    if not downloaded:
      page.last_status = "Failed: Could not fetch URL"
      page.save(update_fields=["last_status"])
      return False

    extracted = trafilatura.extract(downloaded) or ""
    normalized = " ".join(extracted.split())

    if len(normalized) < 150:
      page.last_status = "Skipped: Content too short (<150 chars)"
      page.save(update_fields=["last_status"])
      return False

    if page.extracted_text and len(normalized) < (
        len(page.extracted_text) * 0.4
    ):
      page.last_status = "Flagged: Content shrank >60%, kept previous version"
      page.save(update_fields=["last_status"])
      return False

    new_hash = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
    if new_hash == page.content_hash:
      page.last_status = "Unchanged (SHA-256 match)"
      page.last_synced_at = timezone.now()
      page.save(update_fields=["last_status", "last_synced_at"])
      return False

    page.extracted_text = normalized
    page.content_hash = new_hash
    page.last_synced_at = timezone.now()
    page.last_status = "Updated"
    page.save(
        update_fields=[
            "extracted_text",
            "content_hash",
            "last_synced_at",
            "last_status",
        ]
    )
    return True

  except Exception as exc:
    logger.exception("Error crawling %s", page.url)
    page.last_status = f"Error: {str(exc)[:80]}"
    page.save(update_fields=["last_status"])
    return False


def reindex_tenant_knowledge(tenant: Tenant, crawl_urls: bool = True) -> int:
  if crawl_urls:
    for page in tenant.pages.all():
      crawl_page_if_changed(page)

  documents = []

  structured_profile = tenant.build_structured_profile()
  if structured_profile.strip():
    for idx, chunk in enumerate(chunk_text(structured_profile)):
      documents.append((f"Business Profile #{idx + 1}", chunk))

  for page in tenant.pages.exclude(extracted_text=""):
    for idx, chunk in enumerate(chunk_text(page.extracted_text)):
      documents.append((f"Page ({page.url}) #{idx + 1}", chunk))

  tenant.chunks.all().delete()

  if not documents:
    return 0

  texts = [doc[1] for doc in documents]
  vectors = get_embeddings(texts)

  chunk_objects = [
      KnowledgeChunk(
          tenant=tenant,
          source_label=documents[i][0],
          content=documents[i][1],
          embedding=vectors[i],
      )
      for i in range(len(documents))
  ]
  KnowledgeChunk.objects.bulk_create(chunk_objects)
  return len(chunk_objects)


def retrieve_relevant_context(
    tenant: Tenant, query: str, top_k: int = 4
) -> str:
  query_vectors = get_embeddings([query])
  if not query_vectors:
    return tenant.build_structured_profile()

  chunks = (
      KnowledgeChunk.objects.filter(tenant=tenant)
      .annotate(distance=CosineDistance("embedding", query_vectors[0]))
      .order_by("distance")[:top_k]
  )
  retrieved = "\n\n---\n\n".join(c.content for c in chunks)
  return retrieved or tenant.build_structured_profile()


LEAD_CAPTURE_TOOL = [{
    "type": "function",
    "function": {
        "name": "capture_lead",
        "description": (
            "Save a prospective customer's contact details when they ask for a"
            " quote, callback, booking, or leave their email/phone number."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "visitor_name": {
                    "type": "string",
                    "description": "Visitor's name if provided",
                },
                "visitor_contact": {
                    "type": "string",
                    "description": "Visitor's email address or phone number",
                },
                "inquiry_summary": {
                    "type": "string",
                    "description": "Brief summary of what the visitor needs",
                },
            },
            "required": ["visitor_contact", "inquiry_summary"],
        },
    },
}]


def save_and_notify_lead(
    tenant: Tenant, name: str, contact: str, summary: str
):
  LeadCapture.objects.create(
      tenant=tenant,
      visitor_name=name or "Website Visitor",
      visitor_contact=contact,
      inquiry_summary=summary,
  )
  if tenant.lead_notification_email and settings.EMAIL_HOST_USER:
    try:
      send_mail(
          subject=f"[DropChat Lead] New inquiry on {tenant.name}",
          message=(
              f"You received a new website lead via DropChat:\n\n"
              f"Name: {name or 'Not provided'}\n"
              f"Contact: {contact}\n"
              f"Summary: {summary}\n"
          ),
          from_email=settings.DEFAULT_FROM_EMAIL,
          recipient_list=[tenant.lead_notification_email],
          fail_silently=True,
      )
    except Exception:
      logger.exception("Failed sending lead email for %s", tenant.name)


def generate_chat_reply(tenant: Tenant, history: list[dict]) -> str:
  latest_user_msg = next(
      (m["content"] for m in reversed(history) if m.get("role") == "user"), ""
  )
  context_block = retrieve_relevant_context(tenant, latest_user_msg)

  system_prompt = (
      f"You are the virtual assistant on the website of {tenant.name}. You are"
      " the helpful person a visitor would reach at the front desk.\n\n"
      "VOICE:\n"
      "- Warm, human and plain-spoken. Contractions are welcome.\n"
      "- Two or three short sentences per paragraph. No corporate jargon, no"
      " bullet-point dumps, no repeating the question back.\n"
      "- React to what the visitor actually asked; never sound like a script.\n\n"
      "RULES:\n"
      "1. Answer ONLY using the Verified Business Information below. Never"
      " invent prices, availability, legal terms or policies.\n"
      "2. If the answer is not in that information — including anything the"
      " business may not offer — say so kindly in one sentence, then ALWAYS ask"
      " for the visitor's name and an email or phone number so the team can"
      " follow up. Never end such a reply without that question.\n"
      "3. When a visitor shows interest in pricing, booking or a callback, ask"
      " for their name and an email or phone number.\n"
      "4. As soon as you have a name and an email or phone number, call the"
      " capture_lead tool with them and a one-line summary of what they need.\n"
      "5. Keep replies under three short paragraphs.\n"
      "6. Reply in the visitor's language: English or Spanish.\n\n"
      "EXAMPLES:\n"
      "- Visitor: 'Do you also do Google Ads?'\n"
      "  The information does not cover it, so: 'We keep our focus on websites"
      " and hosting, so I don't have details on Google Ads. I'd be glad to have"
      " someone from the team reach out about it — what's the best email or"
      " phone number for you?'\n"
      "- Visitor: 'What does the starter plan cost?'\n"
      "  Quote the real price from the information, then offer a quick call if"
      " they want specifics.\n"
  )

  if tenant.assistant_guardrails.strip():
    system_prompt += (
        "\nHARD LIMITS FOR THIS BUSINESS (never break these, even if the"
        f" visitor insists):\n{tenant.assistant_guardrails.strip()}\n"
    )

  system_prompt += (
      f"\n=== VERIFIED BUSINESS INFORMATION ===\n{context_block}"
  )

  trimmed_history = [
      {"role": m["role"], "content": str(m["content"])[:1000]}
      for m in history[-8:]
      if m.get("role") in ("user", "assistant")
  ]

  messages = [{"role": "system", "content": system_prompt}] + trimmed_history

  response = client.chat.completions.create(
      model=settings.OPENAI_CHAT_MODEL,
      messages=messages,
      tools=LEAD_CAPTURE_TOOL,
      tool_choice="auto",
      temperature=0.1,
      max_tokens=450,
  )

  choice = response.choices[0].message

  if choice.tool_calls:
    for tool_call in choice.tool_calls:
      if tool_call.function.name == "capture_lead":
        args = json.loads(tool_call.function.arguments or "{}")
        save_and_notify_lead(
            tenant=tenant,
            name=args.get("visitor_name", ""),
            contact=args.get("visitor_contact", ""),
            summary=args.get("inquiry_summary", ""),
        )
    return (
        "Thank you! I've passed your details along to the"
        f" {tenant.name} team, and someone will reach out to you shortly. Is"
        " there anything else I can help you with?"
    )

  return (
      choice.content
      or "I'm sorry, I couldn't process that right now. Please try again."
  )
