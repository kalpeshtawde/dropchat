import json
import logging
import mimetypes
from pathlib import Path
from urllib.parse import urlparse
from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import F
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from .models import Tenant
from .services import generate_chat_reply

logger = logging.getLogger(__name__)


def _extract_request_host(request) -> str:
  origin = request.headers.get("Origin") or request.headers.get("Referer") or ""
  if not origin:
    return ""
  parsed = urlparse(origin)
  return (parsed.hostname or "").lower()


def _is_domain_allowed(tenant: Tenant, request) -> bool:
  allowed = tenant.get_allowed_domains_list()
  if "*" in allowed:
    return True
  host = _extract_request_host(request)
  if not host:
    return False
  return any(host == d or host.endswith(f".{d}") for d in allowed)


def _cors_response(response: HttpResponse, request) -> HttpResponse:
  origin = request.headers.get("Origin", "*")
  response["Access-Control-Allow-Origin"] = origin
  response["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
  response["Access-Control-Allow-Headers"] = "Content-Type"
  return response


def _check_monthly_quota(tenant: Tenant) -> bool:
  today = timezone.now().date()
  if (today - tenant.usage_reset_date).days >= 30:
    tenant.messages_used_this_month = 0
    tenant.usage_reset_date = today
    tenant.save(update_fields=["messages_used_this_month", "usage_reset_date"])
  return tenant.messages_used_this_month < tenant.monthly_message_limit


def _check_ip_rate_limit(request, site_id: str, max_per_hour: int = 25) -> bool:
  ip = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[
      0
  ].strip() or request.META.get("REMOTE_ADDR", "unknown")
  cache_key = f"dc_rl_{site_id}_{ip}"
  count = cache.get(cache_key, 0)
  if count >= max_per_hour:
    return False
  cache.set(cache_key, count + 1, timeout=3600)
  return True


@require_GET
def widget_config(request, site_id: str):
  tenant = get_object_or_404(Tenant, site_id=site_id, is_active=True)
  if not _is_domain_allowed(tenant, request):
    return _cors_response(
        JsonResponse({"error": "Domain not authorized"}, status=403), request
    )

  data = {
      "name": tenant.name,
      "primaryColor": tenant.primary_color,
      "welcomeMessage": tenant.welcome_message,
      "title": tenant.widget_title or tenant.name,
      "subtitle": tenant.widget_subtitle,
      "headerColor": tenant.widget_header_color or tenant.primary_color,
      "suggestions": [
          line.strip()
          for line in tenant.widget_suggestions.splitlines()
          if line.strip()
      ],
      "disclaimer": tenant.widget_disclaimer,
      "launcherLabel": tenant.launcher_label,
      "whatsappUrl": tenant.whatsapp_url,
      "messengerUrl": tenant.messenger_url,
  }
  return _cors_response(JsonResponse(data), request)


@csrf_exempt
def chat_endpoint(request, site_id: str):
  if request.method == "OPTIONS":
    return _cors_response(HttpResponse(status=204), request)

  if request.method != "POST":
    return _cors_response(
        JsonResponse({"error": "Method not allowed"}, status=405), request
    )

  tenant = get_object_or_404(Tenant, site_id=site_id, is_active=True)

  if not _is_domain_allowed(tenant, request):
    return _cors_response(
        JsonResponse({"error": "Domain not authorized"}, status=403), request
    )

  if not _check_ip_rate_limit(request, site_id):
    return _cors_response(
        JsonResponse(
            {"reply": "You're sending messages too quickly. Please wait a bit."},
            status=429,
        ),
        request,
    )

  if not _check_monthly_quota(tenant):
    return _cors_response(
        JsonResponse(
            {
                "reply": (
                    "Our automated chat limit for this month has been reached."
                    " Please contact us directly!"
                )
            },
            status=200,
        ),
        request,
    )

  try:
    payload = json.loads(request.body.decode("utf-8"))
    messages = payload.get("messages", [])
  except (json.JSONDecodeError, UnicodeDecodeError):
    return _cors_response(
        JsonResponse({"error": "Invalid JSON payload"}, status=400), request
    )

  if not messages or not isinstance(messages, list):
    return _cors_response(
        JsonResponse({"error": "Messages array required"}, status=400), request
    )

  reply_text = generate_chat_reply(tenant, messages)

  Tenant.objects.filter(pk=tenant.pk).update(
      messages_used_this_month=F("messages_used_this_month") + 1
  )

  return _cors_response(JsonResponse({"reply": reply_text}), request)


@csrf_exempt
@require_POST
def contact_endpoint(request):
  try:
    payload = json.loads(request.body.decode("utf-8"))
  except (json.JSONDecodeError, UnicodeDecodeError):
    return JsonResponse({"error": "Invalid payload"}, status=400)

  name = str(payload.get("name", "")).strip()[:150]
  email = str(payload.get("email", "")).strip()[:254]
  business = str(payload.get("business", "")).strip()[:150]
  phone = str(payload.get("phone", "")).strip()[:50]
  message = str(payload.get("message", "")).strip()[:4000]
  honeypot = str(payload.get("company_website", "")).strip()

  if honeypot:
    return JsonResponse({"ok": True})

  if not name or not message or "@" not in email:
    return JsonResponse(
        {"error": "Please add your name, a valid email and a message."},
        status=400,
    )

  ip = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
  ip = ip or request.META.get("REMOTE_ADDR", "")
  cache_key = f"contact-rate:{ip}"
  sent = cache.get(cache_key, 0)
  if sent >= 5:
    return JsonResponse(
        {"error": "Too many messages from this address. Please email us."},
        status=429,
    )
  cache.set(cache_key, sent + 1, timeout=3600)

  body = (
      "New DropChat enquiry\n\n"
      f"Name: {name}\n"
      f"Email: {email}\n"
      f"Business: {business or '-'}\n"
      f"Phone: {phone or '-'}\n\n"
      f"Message:\n{message}\n"
  )

  try:
    send_mail(
        subject=f"[DropChat] New enquiry from {name}",
        message=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[settings.CONTACT_TO_EMAIL],
        fail_silently=False,
    )
  except Exception:
    logger.exception("Contact form email failed")
    return JsonResponse(
        {"error": "Could not send right now. Please email us directly."},
        status=502,
    )

  return JsonResponse({"ok": True})


@require_GET
def landing_page(request):
  path = Path(settings.BASE_DIR) / "site" / "index.html"
  return HttpResponse(path.read_text(encoding="utf-8"))


@require_GET
def site_asset(request, path):
  base = (Path(settings.BASE_DIR) / "site" / "assets").resolve()
  target = (base / path).resolve()
  if not target.is_relative_to(base) or not target.is_file():
    raise Http404("Asset not found")
  content_type, _ = mimetypes.guess_type(str(target))
  return HttpResponse(target.read_bytes(), content_type=content_type)


@require_GET
def demo_page(request):
  first_tenant = Tenant.objects.filter(is_active=True).first()
  site_id = first_tenant.site_id if first_tenant else "demo"
  html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DropChat Widget Preview</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 48px; color: #111827; max-width: 720px; margin: 0 auto; }}
    code {{ background: #f3f4f6; padding: 4px 8px; border-radius: 6px; font-size: 14px; }}
  </style>
</head>
<body>
  <h1>DropChat by Isha Systems</h1>
  <p>Click the chat bubble in the bottom-right corner to test the embedded assistant.</p>
  <p>Active Site ID: <code>{site_id}</code></p>
  <script src="/static/widget.js" data-site-id="{site_id}" defer></script>
</body>
</html>"""
  return HttpResponse(html)
