import json
import mimetypes
from pathlib import Path
from urllib.parse import urlparse
from django.conf import settings
from django.core.cache import cache
from django.db.models import F
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET
from .models import Tenant
from .services import generate_chat_reply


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
