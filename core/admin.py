from django.contrib import admin, messages
from .models import KnowledgeChunk, LeadCapture, Tenant, WebsitePage
from .services import reindex_tenant_knowledge


class WebsitePageInline(admin.TabularInline):
  model = WebsitePage
  extra = 1
  readonly_fields = ("content_hash", "last_synced_at", "last_status")


@admin.register(Tenant)
class TenantAdmin(admin.ModelAdmin):
  list_display = (
      "name",
      "site_id",
      "is_active",
      "messages_used_this_month",
      "monthly_message_limit",
      "created_at",
  )
  readonly_fields = ("site_id", "messages_used_this_month", "created_at")
  search_fields = ("name", "site_id", "allowed_domains")
  inlines = [WebsitePageInline]
  actions = ["action_crawl_and_reindex", "action_reindex_without_crawl"]

  fieldsets = (
      (
          "Account & Security",
          {
              "fields": (
                  "name",
                  "site_id",
                  "is_active",
                  "allowed_domains",
                  "lead_notification_email",
              )
          },
      ),
      ("Widget Appearance", {"fields": ("primary_color", "welcome_message")}),
      (
          "Widget Header & Handoff",
          {
              "fields": (
                  "widget_title",
                  "widget_subtitle",
                  "widget_header_color",
                  "widget_suggestions",
                  "widget_disclaimer",
                  "launcher_label",
                  "whatsapp_url",
                  "messenger_url",
              )
          },
      ),
      (
          "Fixed Onboarding Questionnaire",
          {
              "fields": (
                  "business_summary",
                  "services_and_pricing",
                  "hours_and_locations",
                  "policies_and_faqs",
                  "contact_details",
              )
          },
      ),
      (
          "Assistant Guardrails",
          {"fields": ("assistant_guardrails",)},
      ),
      (
          "Usage & Limits",
          {
              "fields": (
                  "monthly_message_limit",
                  "messages_used_this_month",
                  "usage_reset_date",
              )
          },
      ),
  )

  @admin.action(description="Crawl URLs & Re-index Vector Knowledge Base")
  def action_crawl_and_reindex(self, request, queryset):
    for tenant in queryset:
      count = reindex_tenant_knowledge(tenant, crawl_urls=True)
      self.message_user(
          request,
          f"{tenant.name}: Indexed {count} vector chunks.",
          messages.SUCCESS,
      )

  @admin.action(
      description="Re-index Vector Knowledge Base (Skip Web Crawl)"
  )
  def action_reindex_without_crawl(self, request, queryset):
    for tenant in queryset:
      count = reindex_tenant_knowledge(tenant, crawl_urls=False)
      self.message_user(
          request,
          f"{tenant.name}: Indexed {count} vector chunks.",
          messages.SUCCESS,
      )


@admin.register(LeadCapture)
class LeadCaptureAdmin(admin.ModelAdmin):
  list_display = (
      "tenant",
      "visitor_name",
      "visitor_contact",
      "inquiry_summary",
      "created_at",
  )
  list_filter = ("tenant", "created_at")
  readonly_fields = (
      "tenant",
      "visitor_name",
      "visitor_contact",
      "inquiry_summary",
      "created_at",
  )


@admin.register(KnowledgeChunk)
class KnowledgeChunkAdmin(admin.ModelAdmin):
  list_display = ("tenant", "source_label", "word_count", "created_at")
  list_filter = ("tenant",)
  search_fields = ("source_label", "content")
  readonly_fields = (
      "tenant",
      "source_label",
      "content",
      "created_at",
      "embedding_preview",
  )
  exclude = ("embedding",)
  ordering = ("tenant", "id")

  @admin.display(description="Words")
  def word_count(self, obj):
    return len(obj.content.split())

  @admin.display(description="Embedding")
  def embedding_preview(self, obj):
    values = ", ".join(f"{v:+.4f}" for v in obj.embedding[:5])
    return f"{len(obj.embedding)} dims · [{values}, ...]"

  def has_add_permission(self, request):
    return False
