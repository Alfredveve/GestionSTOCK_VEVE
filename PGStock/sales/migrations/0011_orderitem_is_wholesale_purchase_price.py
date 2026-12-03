from django.db import migrations, models


def backfill_items(apps, schema_editor):
    """
    Renseigne les nouveaux champs pour les lignes existantes :
    - is_wholesale : déduit du type de la commande (ancienne règle de déduction du stock)
    - purchase_price : prix d'achat actuel du produit (meilleure approximation disponible)
    """
    OrderItem = apps.get_model('sales', 'OrderItem')
    for item in OrderItem.objects.select_related('order', 'product').iterator():
        is_wholesale = item.order.order_type == 'wholesale'
        product = item.product
        if is_wholesale:
            price = product.wholesale_purchase_price or (product.purchase_price * product.units_per_box)
        else:
            price = product.purchase_price
        OrderItem.objects.filter(pk=item.pk).update(is_wholesale=is_wholesale, purchase_price=price or 0)


class Migration(migrations.Migration):

    dependencies = [
        ('sales', '0010_remove_order_tax_amount_remove_order_tax_rate'),
        ('inventory', '0040_remove_invoice_apply_tax_remove_invoice_tax_amount_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='orderitem',
            name='is_wholesale',
            field=models.BooleanField(default=False, verbose_name='Vendu en gros (colis)'),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='purchase_price',
            field=models.DecimalField(decimal_places=2, default=0, help_text="Prix d'achat figé au moment de la vente (par colis si vente en gros)", max_digits=20, verbose_name="Prix d'achat unitaire"),
        ),
        migrations.RunPython(backfill_items, migrations.RunPython.noop),
    ]
