import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import Tenant, WebsitePage
from core.services import reindex_tenant_knowledge

TENANT_FIELDS = {
    "name",
    "allowed_domains",
    "is_active",
    "primary_color",
    "welcome_message",
    "widget_title",
    "widget_subtitle",
    "widget_header_color",
    "widget_suggestions",
    "widget_disclaimer",
    "launcher_label",
    "whatsapp_url",
    "messenger_url",
    "business_summary",
    "services_and_pricing",
    "hours_and_locations",
    "policies_and_faqs",
    "contact_details",
    "assistant_guardrails",
    "lead_notification_email",
    "monthly_message_limit",
}
META_KEYS = {"pages", "notes", "pending_confirmation"}
REQUIRED_KEYS = ("name", "allowed_domains", "lead_notification_email")


class Command(BaseCommand):
    help = "Create or update a tenant from a JSON seed file."

    def add_arguments(self, parser):
        parser.add_argument("seed", type=Path, help="Path to the tenant JSON file")
        parser.add_argument(
            "--site-id",
            help="Update this site_id instead of matching by business name",
        )
        parser.add_argument(
            "--reindex",
            action="store_true",
            help="Rebuild the vector knowledge base after saving",
        )
        parser.add_argument(
            "--crawl",
            action="store_true",
            help="Crawl website pages while reindexing (implies --reindex)",
        )

    def handle(self, *args, **options):
        seed_path = options["seed"]
        if not seed_path.is_file():
            raise CommandError(f"Seed file not found: {seed_path}")

        try:
            data = json.loads(seed_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise CommandError(f"Invalid JSON in {seed_path}: {exc}") from exc

        unknown = set(data) - TENANT_FIELDS - META_KEYS
        if unknown:
            raise CommandError(
                f"Unknown keys in {seed_path.name}: {', '.join(sorted(unknown))}"
            )

        missing = [key for key in REQUIRED_KEYS if not data.get(key)]
        if missing:
            raise CommandError(f"Missing required keys: {', '.join(missing)}")

        with transaction.atomic():
            tenant, created = self._upsert_tenant(data, options["site_id"])
            page_count, new_pages = self._sync_pages(tenant, data.get("pages") or [])

        verb = "Created" if created else "Updated"
        self.stdout.write(
            self.style.SUCCESS(
                f"{verb} tenant {tenant.name} ({tenant.site_id}):"
                f" {page_count} page(s), {new_pages} new"
            )
        )

        if options["reindex"] or options["crawl"]:
            chunks = reindex_tenant_knowledge(
                tenant, crawl_urls=options["crawl"]
            )
            self.stdout.write(
                self.style.SUCCESS(f"Indexed {chunks} knowledge chunk(s)")
            )

    def _upsert_tenant(self, data, site_id):
        if site_id:
            try:
                tenant = Tenant.objects.get(site_id=site_id)
            except Tenant.DoesNotExist:
                raise CommandError(f"No tenant with site_id {site_id}")
            created = False
        else:
            tenant = (
                Tenant.objects.filter(name=data["name"])
                .order_by("created_at")
                .first()
            )
            created = tenant is None
            if created:
                tenant = Tenant(name=data["name"])

        for field in TENANT_FIELDS:
            if field in data:
                setattr(tenant, field, data[field])

        tenant.full_clean()
        tenant.save()
        return tenant, created

    def _sync_pages(self, tenant, pages):
        created = 0
        for page in pages:
            url = page["url"] if isinstance(page, dict) else page
            _, was_created = WebsitePage.objects.get_or_create(
                tenant=tenant, url=url
            )
            created += int(was_created)
        return tenant.pages.count(), created
