import uuid
from django.db import models
from django.utils import timezone
from pgvector.django import VectorField


def generate_site_id():
  return f"dc_{uuid.uuid4().hex[:12]}"


class Tenant(models.Model):
  name = models.CharField(
      max_length=150, help_text="Business Name (e.g., Mavi Collision Center)"
  )
  site_id = models.CharField(
      max_length=32, unique=True, default=generate_site_id, editable=False
  )
  allowed_domains = models.TextField(
      help_text=(
          "Comma-separated allowed domains without https:// (e.g.,"
          " example.com, www.example.com, localhost)"
      )
  )
  is_active = models.BooleanField(
      default=True, help_text="Disable if subscription lapses"
  )

  primary_color = models.CharField(max_length=7, default="#111827")
  welcome_message = models.CharField(
      max_length=255,
      default="Hi there! How can I help you with our products or services today?",
  )

  widget_title = models.CharField(
      max_length=100,
      blank=True,
      help_text="Header title (defaults to the business name)",
  )
  widget_subtitle = models.CharField(
      max_length=160,
      blank=True,
      help_text="Small line under the title (e.g. what the assistant knows)",
  )
  widget_header_color = models.CharField(
      max_length=7,
      default="#0F1F4D",
      help_text="Header background hex color",
  )
  widget_suggestions = models.TextField(
      blank=True,
      help_text="Suggested questions, one per line. Hidden once chat starts.",
  )
  widget_disclaimer = models.CharField(
      max_length=200,
      blank=True,
      help_text="Small note under the input box",
  )
  launcher_label = models.CharField(
      max_length=60,
      blank=True,
      help_text="Text on the closed launcher pill (blank shows the icon only)",
  )
  whatsapp_url = models.URLField(
      blank=True, help_text="Optional WhatsApp handoff link"
  )
  messenger_url = models.URLField(
      blank=True, help_text="Optional Facebook Messenger handoff link"
  )

  business_summary = models.TextField(
      blank=True, help_text="What the business does and who it serves"
  )
  services_and_pricing = models.TextField(
      blank=True, help_text="Core products, services, and price ranges"
  )
  hours_and_locations = models.TextField(
      blank=True, help_text="Addresses, service areas, and operating hours"
  )
  policies_and_faqs = models.TextField(
      blank=True, help_text="Refunds, warranties, privacy/terms highlights, FAQs"
  )
  contact_details = models.TextField(
      blank=True, help_text="Public phone, support email, booking links"
  )
  assistant_guardrails = models.TextField(
      blank=True,
      help_text=(
          "Per-tenant limits the assistant must never break (refunds, pricing,"
          " claims). Sent to the model as hard rules."
      ),
  )

  lead_notification_email = models.EmailField(
      help_text="Email where captured visitor leads are sent"
  )
  monthly_message_limit = models.PositiveIntegerField(default=1000)
  messages_used_this_month = models.PositiveIntegerField(default=0)
  usage_reset_date = models.DateField(default=timezone.now)

  created_at = models.DateTimeField(auto_now_add=True)

  def get_allowed_domains_list(self):
    return [
        d.strip().lower() for d in self.allowed_domains.split(",") if d.strip()
    ]

  def build_structured_profile(self) -> str:
    sections = [
        f"Business Name: {self.name}",
        f"Overview:\n{self.business_summary}" if self.business_summary else "",
        (
            f"Products & Services:\n{self.services_and_pricing}"
            if self.services_and_pricing
            else ""
        ),
        (
            f"Hours & Locations:\n{self.hours_and_locations}"
            if self.hours_and_locations
            else ""
        ),
        (
            f"Policies & FAQs:\n{self.policies_and_faqs}"
            if self.policies_and_faqs
            else ""
        ),
        (
            f"Contact Information:\n{self.contact_details}"
            if self.contact_details
            else ""
        ),
    ]
    return "\n\n".join(s for s in sections if s)

  def __str__(self):
    return f"{self.name} ({self.site_id})"


class WebsitePage(models.Model):
  tenant = models.ForeignKey(
      Tenant, on_delete=models.CASCADE, related_name="pages"
  )
  url = models.URLField(max_length=500)
  extracted_text = models.TextField(blank=True)
  content_hash = models.CharField(max_length=64, blank=True, editable=False)
  last_synced_at = models.DateTimeField(null=True, blank=True)
  last_status = models.CharField(max_length=100, default="Pending")

  class Meta:
    unique_together = ("tenant", "url")

  def __str__(self):
    return f"{self.tenant.name} - {self.url}"


class KnowledgeChunk(models.Model):
  tenant = models.ForeignKey(
      Tenant, on_delete=models.CASCADE, related_name="chunks"
  )
  source_label = models.CharField(max_length=255)
  content = models.TextField()
  embedding = VectorField(dimensions=1536)
  created_at = models.DateTimeField(auto_now_add=True)

  def __str__(self):
    return f"{self.tenant.name} | {self.source_label}"


class LeadCapture(models.Model):
  tenant = models.ForeignKey(
      Tenant, on_delete=models.CASCADE, related_name="leads"
  )
  visitor_name = models.CharField(max_length=150, blank=True)
  visitor_contact = models.CharField(max_length=200)
  inquiry_summary = models.TextField()
  created_at = models.DateTimeField(auto_now_add=True)

  def __str__(self):
    return f"Lead for {self.tenant.name}: {self.visitor_contact}"
