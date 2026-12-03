from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from .models import Order, OrderItem


def _sync_order_stock(order):
    """
    Aligne le stock sur le statut de la commande :
    - vente effective (ni brouillon, ni annulée) -> stock déduit
    - brouillon / annulée -> stock restauré
    """
    if order.is_effective and not order.stock_deducted:
        order.deduct_stock()
    elif not order.is_effective and order.stock_deducted:
        order.restore_stock()


def _stock_error(exc):
    if isinstance(exc, DjangoValidationError):
        message = ' '.join(exc.messages)
    else:
        message = str(exc)
    return serializers.ValidationError({'detail': f'Échec de la mise à jour du stock: {message}'})

class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    
    is_wholesale = serializers.BooleanField(required=False)
    
    class Meta:
        model = OrderItem
        fields = [
            'id', 'product', 'product_name', 'product_sku',
            'quantity', 'unit_price', 'discount', 'total_price',
            'is_wholesale', 'purchase_price'
        ]
        read_only_fields = ['total_price', 'purchase_price']

    def validate_discount(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError("La remise doit être comprise entre 0 et 100%.")
        return value

    def validate_quantity(self, value):
        if value is None or value < 1:
            raise serializers.ValidationError("La quantité doit être au moins 1.")
        return value

    def validate_unit_price(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError("Le prix unitaire ne peut pas être négatif.")
        return value


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True)
    client_name = serializers.CharField(source='client.name', read_only=True)
    client_address = serializers.CharField(source='client.address', read_only=True, default='')
    client_phone = serializers.CharField(source='client.phone', read_only=True, default='')
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True, allow_null=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    invoice_type = serializers.CharField(write_only=True, required=False)
    date_issued = serializers.DateField(write_only=True, required=False)
    date_due = serializers.DateField(write_only=True, required=False)


    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 
            'client', 'client_name', 'client_address', 'client_phone',
            'point_of_sale', 'pos_name',
            'order_type', 'invoice_type', 'status', 'payment_status',
            'date_created', 'date_delivery_expected',
            'subtotal', 'discount', 'total_amount',
            'amount_paid', 'payment_method',
            'notes', 'created_by', 'created_by_name',
            'walk_in_name', 'walk_in_phone',
            'items', 'date_issued', 'date_due'
        ]
        read_only_fields = [
            'order_number', 'payment_status', 
            'date_created', 'subtotal', 'total_amount',
            'created_by'
        ]
        extra_kwargs = {
            'point_of_sale': {'required': False, 'allow_null': True},
            'client': {'required': False, 'allow_null': True},
        }

    def validate_discount(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("La remise globale ne peut pas être négative.")
        return value

    def validate_amount_paid(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Le montant payé ne peut pas être négatif.")
        return value

    def validate(self, attrs):
        # En mise à jour partielle (ex : changement de statut), le client existe déjà
        if self.instance is not None:
            return attrs
        if not attrs.get('client') and not attrs.get('walk_in_name'):
            raise serializers.ValidationError("Veuillez sélectionner un client ou saisir un nom pour le client de passage.")
        return attrs

    def create(self, validated_data):
        items_data = validated_data.pop('items')
        
        # Handle field mapping from frontend
        if 'invoice_type' in validated_data and 'order_type' not in validated_data:
            validated_data['order_type'] = validated_data.pop('invoice_type')
        
        # Remove fields not present in Order model
        validated_data.pop('date_issued', None)
        validated_data.pop('date_due', None)
        validated_data.pop('invoice_type', None) # pop if it wasn't popped by order_type mapping
        
        if self.context.get('request') and self.context.get('request').user:
            validated_data['created_by'] = self.context.get('request').user

        # [AUTO-CREATE CLIENT for Walk-ins]
        # If walk_in_name is present, we treat this as a persistent client
        # We try to find an existing client by Name (and phone if possible) or create a new one.
        walk_in_name = validated_data.get('walk_in_name')
        if walk_in_name:
            from inventory.models import Client
            walk_in_phone = validated_data.get('walk_in_phone', '')
            
            # Simple deduplication strategy:
            # 1. Try to find by Phone (uniqueness is high)
            client = None
            if walk_in_phone:
                client = Client.objects.filter(phone=walk_in_phone).first()
            
            # 2. If not found by phone, try by Name
            if not client:
                client = Client.objects.filter(name__iexact=walk_in_name).first()
                
            # 3. If still not found, create new Client
            if not client:
                client = Client.objects.create(
                    name=walk_in_name,
                    phone=walk_in_phone if walk_in_phone else '',
                    client_type='individual',
                    notes="Client créé automatiquement (Passage)"
                )
            
            # Update the order to point to this specific client
            validated_data['client'] = client

        with transaction.atomic():
            order = Order.objects.create(**validated_data)
            self._create_items(order, items_data)

            # Recalculate totals after items are added
            order.update_totals()

            # Le montant encaissé ne peut pas dépasser le total de la vente :
            # l'excédent donné par le client est de la monnaie rendue, pas du CA.
            if order.amount_paid > order.total_amount:
                order.amount_paid = order.total_amount
                order.payment_status = order.compute_payment_status()
                order.save(update_fields=['amount_paid', 'payment_status'])

            # Deduct stock only for effective sales (not drafts / cancelled)
            try:
                _sync_order_stock(order)
            except Exception as e:
                # Annule toute la création (commande + lignes + mouvements)
                raise _stock_error(e)

        return order

    def _create_items(self, order, items_data):
        default_wholesale = (order.order_type == 'wholesale')
        for item_data in items_data:
            item_data = dict(item_data)
            # Chaque ligne peut être vendue en gros (colis) ou au détail (unité),
            # indépendamment du type de la commande (panier mixte au POS).
            if item_data.get('is_wholesale') is None:
                item_data['is_wholesale'] = default_wholesale
            OrderItem.objects.create(order=order, **item_data)

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)

        if 'invoice_type' in validated_data and 'order_type' not in validated_data:
            validated_data['order_type'] = validated_data.pop('invoice_type')
        validated_data.pop('invoice_type', None)
        validated_data.pop('date_issued', None)
        validated_data.pop('date_due', None)

        with transaction.atomic():
            # La gestion du stock est faite ici explicitement : on désactive
            # le signal de changement de statut pour éviter une double gestion.
            instance._skip_stock_signal = True
            try:
                # Si les lignes changent, il faut d'abord restituer le stock
                # correspondant aux anciennes lignes.
                if items_data is not None and instance.stock_deducted:
                    instance.restore_stock()

                for attr, value in validated_data.items():
                    setattr(instance, attr, value)
                instance.save()

                if items_data is not None:
                    instance.items.all().delete()
                    self._create_items(instance, items_data)

                instance.update_totals()
                _sync_order_stock(instance)
            except serializers.ValidationError:
                raise
            except Exception as e:
                raise _stock_error(e)
            finally:
                instance._skip_stock_signal = False

        return instance
