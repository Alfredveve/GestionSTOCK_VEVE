from django.db import migrations, models


def mark_existing_distributed(apps, schema_editor):
    """
    Les bons déjà entrés en stock ont déjà eu leurs frais de livraison répartis
    sur le coût unitaire des lignes (ancienne logique de add_stock).
    """
    Receipt = apps.get_model('inventory', 'Receipt')
    Receipt.objects.filter(stock_added=True, delivery_costs__gt=0).update(delivery_costs_distributed=True)


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0040_remove_invoice_apply_tax_remove_invoice_tax_amount_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='receipt',
            name='delivery_costs_distributed',
            field=models.BooleanField(default=False, help_text='Indique si les frais de livraison ont déjà été intégrés au coût unitaire des lignes', verbose_name='Frais répartis'),
        ),
        migrations.RunPython(mark_existing_distributed, migrations.RunPython.noop),
    ]
