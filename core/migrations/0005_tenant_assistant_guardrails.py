from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0004_tenant_launcher_label'),
    ]

    operations = [
        migrations.AddField(
            model_name='tenant',
            name='assistant_guardrails',
            field=models.TextField(blank=True, help_text='Per-tenant limits the assistant must never break (refunds, pricing, claims). Sent to the model as hard rules.'),
        ),
    ]
