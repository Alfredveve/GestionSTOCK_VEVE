from decimal import Decimal

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from .models import Category, Supplier, Product, Inventory, StockMovement, Client, PointOfSale, Settings, Notification

class SettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Settings
        fields = [
            'id', 'company_name', 'language', 'currency', 
            'default_order_type', 'email_notifications', 'daily_reports', 
            'new_customer_notifications', 'smart_rounding'
        ]

class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(source='get_product_count', read_only=True)
    
    class Meta:
        model = Category
        fields = ['id', 'name', 'description', 'product_count', 'created_at']

class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = '__all__'

class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = '__all__'

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'is_superuser', 'is_staff',
                  'is_active', 'date_joined', 'last_login']
        read_only_fields = fields

class PointOfSaleSerializer(serializers.ModelSerializer):
    manager_username = serializers.CharField(source='manager.username', read_only=True)
    
    class Meta:
        model = PointOfSale
        fields = ['id', 'name', 'code', 'address', 'city', 'phone', 'manager', 'manager_username', 'manager_name', 'is_active', 'is_warehouse', 'created_at']


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True, allow_null=True)
    current_stock = serializers.SerializerMethodField()
    stock_status = serializers.CharField(source='get_stock_status', read_only=True)
    stock_analysis = serializers.SerializerMethodField()

    def get_current_stock(self, obj):
        """Calculer le stock basé sur le point de vente si présent dans les paramètres"""
        request = self.context.get('request')
        if request:
            pos_id = request.query_params.get('point_of_sale') or request.query_params.get('pos_id')
            if pos_id:
                try:
                    from .models import Inventory
                    inv = Inventory.objects.get(product=obj, point_of_sale_id=pos_id)
                    return inv.quantity
                except Exception:
                    return 0
        return obj.get_total_stock_quantity()
    
    def get_stock_analysis(self, obj):
        """Retourne les données d'analyse du stock (Colis, Unités, Analyse)"""
        return obj.get_analysis_data()
    
    class Meta:
        model = Product
        fields = [
            'id', 'name', 'sku', 'description', 
            'category', 'category_name',
            'supplier', 'supplier_name',
            'purchase_price', 'selling_price', 'margin',
            'packaging_type', 'units_per_box', 'wholesale_purchase_price', 
            'wholesale_selling_price', 'wholesale_margin',
            'image', 'current_stock', 'stock_status', 'stock_analysis',
            'reorder_level', 'created_at', 'updated_at'
        ]
        extra_kwargs = {
            'sku': {'required': False, 'allow_blank': True}
        }

    def validate(self, attrs):
        # Valeurs finales (celles envoyées, sinon celles du produit existant)
        def value(field, default=None):
            if field in attrs:
                return attrs[field]
            return getattr(self.instance, field, default) if self.instance else default

        candidate = Product(
            purchase_price=value('purchase_price', 0),
            selling_price=value('selling_price', 0),
            units_per_box=value('units_per_box', 1),
            wholesale_purchase_price=value('wholesale_purchase_price', 0),
            wholesale_selling_price=value('wholesale_selling_price', 0),
        )
        packaging = value('packaging_type', 'other')
        if packaging in Product.PACKAGING_UNITS:
            candidate.units_per_box = Product.PACKAGING_UNITS[packaging]
            attrs['units_per_box'] = candidate.units_per_box

        errors = candidate.get_wholesale_price_errors()
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

class InventorySerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    selling_price = serializers.DecimalField(source='product.selling_price', read_only=True, max_digits=12, decimal_places=2)
    total_value = serializers.SerializerMethodField()
    stock_analysis = serializers.SerializerMethodField()
    
    def get_total_value(self, obj):
        """Calcule la valeur monétaire totale de cet inventaire (quantité * prix de vente)"""
        try:
            return float(obj.quantity * obj.product.selling_price)
        except (TypeError, ValueError, AttributeError):
            return 0.0
        
    def get_stock_analysis(self, obj):
        """Retourne les données d'analyse du stock (Colis, Unités, Analyse) pour cet inventaire"""
        return obj.get_analysis_data()
    
    class Meta:
        model = Inventory
        fields = [
            'id', 'product', 'product_name', 'product_sku',
            'point_of_sale', 'pos_name',
            'quantity', 'reorder_level', 'location', 
            'last_updated', 'status_label', 'stock_analysis',
            'selling_price', 'total_value'
        ]

class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    from_pos_name = serializers.CharField(source='from_point_of_sale.name', read_only=True)
    to_pos_name = serializers.CharField(source='to_point_of_sale.name', read_only=True, allow_null=True)
    user_name = serializers.CharField(source='user.username', read_only=True)
    type_display = serializers.CharField(source='get_movement_type_display', read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            'id', 'product', 'product_name',
            'movement_type', 'type_display',
            'quantity', 'is_wholesale',
            'from_point_of_sale', 'from_pos_name',
            'to_point_of_sale', 'to_pos_name',
            'reference', 'notes', 'user', 'user_name',
            'created_at'
        ]

from .models import Invoice, InvoiceItem, Receipt, ReceiptItem, Payment, Expense, ExpenseCategory, MonthlyProfitReport, Quote, QuoteItem


def _to_drf_error(exc):
    """Convertit une erreur métier (stock insuffisant, etc.) en erreur 400 lisible."""
    if isinstance(exc, DjangoValidationError):
        return serializers.ValidationError({'detail': ' '.join(exc.messages)})
    return serializers.ValidationError({'detail': str(exc)})

class InvoiceItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    
    class Meta:
        model = InvoiceItem
        fields = [
            'id', 'product', 'product_name', 'product_sku',
            'quantity', 'unit_price', 'is_wholesale',
            'discount', 'total', 'margin', 'purchase_price'
        ]
        read_only_fields = ['total', 'margin', 'purchase_price']

    def validate_discount(self, value):
        if value is not None and (value < 0 or value > 100):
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


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(source='invoiceitem_set', many=True, required=False)
    client_name = serializers.CharField(source='client.name', read_only=True)
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True, allow_null=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    balance = serializers.DecimalField(source='get_remaining_amount', max_digits=20, decimal_places=2, read_only=True)
    date_issued = serializers.DateField(required=False, allow_null=True)
    date_due = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.CharField(write_only=True, required=False, allow_blank=True)
    amount_paid = serializers.DecimalField(write_only=True, required=False, max_digits=20, decimal_places=2)
    
    class Meta:
        model = Invoice
        fields = [
            'id', 'invoice_number', 'client', 'client_name',
            'invoice_type', 'point_of_sale', 'pos_name',
            'date_issued', 'date_due', 'status', 
            'subtotal', 'discount_amount', 'total_amount', 'total_profit',
            'balance', 'notes', 
            'created_by', 'created_by_name',
            'created_at', 'items', 'payment_method', 'amount_paid'
        ]
        read_only_fields = ['invoice_number', 'subtotal', 'total_amount', 'total_profit', 'created_by']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Le frontend calcule le reste à payer avec amount_paid : on expose donc
        # le montant réellement encaissé (somme des paiements). Avant, ce champ
        # était en écriture seule et le reste à payer affiché était toujours le total.
        data['amount_paid'] = str(instance.get_amount_paid())
        return data

    def validate_discount_amount(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("La remise globale ne peut pas être négative.")
        return value

    def validate_amount_paid(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Le montant payé ne peut pas être négatif.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        from datetime import date, timedelta
        
        # Extract items data
        items_data = validated_data.pop('items', [])
        # Also check for 'invoiceitem_set' which matches the error
        if 'invoiceitem_set' in validated_data:
             items_data = validated_data.pop('invoiceitem_set')
        
        payment_method = validated_data.pop('payment_method', None)
        amount_paid = validated_data.pop('amount_paid', None)
        
        # Set default dates if missing
        if 'date_issued' not in validated_data:
            validated_data['date_issued'] = date.today()
        if 'date_due' not in validated_data:
            validated_data['date_due'] = date.today() + timedelta(days=30)
            
        # Set created_by
        request = self.context.get('request')
        if request and request.user:
            validated_data['created_by'] = request.user
            
        # Generate invoice number if missing
        # We don't need to create a dummy instance just to generate ID if we have the logic
        if 'invoice_number' not in validated_data:
             temp_instance = Invoice()
             validated_data['invoice_number'] = temp_instance.generate_invoice_number()
        
        # Get point of sale for reference (validation logic removed)
        point_of_sale = validated_data.get('point_of_sale')
        
        # Fallback for point_of_sale if not present in validated_data
        if not point_of_sale and 'point_of_sale' in self.initial_data:
            try:
                pos_id = self.initial_data.get('point_of_sale')
                if pos_id:
                     point_of_sale = PointOfSale.objects.get(pk=pos_id)
            except PointOfSale.DoesNotExist:
                pass

        try:
            # Create the invoice
            invoice = Invoice.objects.create(**validated_data)

            # Create items
            for item_data in items_data:
                # Let the model handle calculations (total, purchase_price, margin)
                InvoiceItem.objects.create(
                    invoice=invoice,
                    **item_data
                )

            # Recalculate totals (déclenche la déduction du stock si payée/envoyée)
            invoice.calculate_totals()
        except (DjangoValidationError, ValueError) as e:
            raise _to_drf_error(e)

        # Handle payment if provided (montant > 0, plafonné au total : l'excédent
        # remis par le client est de la monnaie rendue, pas un encaissement)
        if payment_method and amount_paid is not None and amount_paid > 0:
            amount_paid = min(Decimal(str(amount_paid)), invoice.total_amount)
        else:
            amount_paid = None
        if amount_paid:
            Payment.objects.create(
                invoice=invoice,
                amount=amount_paid,
                payment_date=date.today(),
                payment_method=payment_method,
                reference=f"POS - {invoice.invoice_number}",
                notes="Paiement enregistré depuis le POS",
                created_by=invoice.created_by
            )
            
            # Update status based on balance
            invoice.update_status()
            
        return invoice

    @transaction.atomic
    def update(self, instance, validated_data):
        items_data = validated_data.pop('invoiceitem_set', None)
        validated_data.pop('items', None)
        validated_data.pop('payment_method', None)
        validated_data.pop('amount_paid', None)

        new_status = validated_data.pop('status', instance.status)
        try:
            # Restituer le stock des anciennes lignes avant de les remplacer
            if items_data is not None and instance.stock_deducted:
                instance.restore_stock()

            for attr, value in validated_data.items():
                setattr(instance, attr, value)

            if items_data is not None:
                instance.invoiceitem_set.all().delete()
                for item_data in items_data:
                    InvoiceItem.objects.create(invoice=instance, **item_data)

            # Le statut est appliqué en dernier, une fois les lignes à jour :
            # calculate_totals() sauvegarde et synchronise le stock avec le statut.
            instance.status = new_status
            instance.calculate_totals()
        except (DjangoValidationError, ValueError) as e:
            raise _to_drf_error(e)
        return instance

class ReceiptItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    is_wholesale = serializers.BooleanField(required=False, default=True)
    
    class Meta:
        model = ReceiptItem
        fields = ['id', 'product', 'product_name', 'quantity', 'unit_cost', 'is_wholesale', 'total']
        read_only_fields = ['total']

    def validate_quantity(self, value):
        if value is None or value < 1:
            raise serializers.ValidationError("La quantité doit être au moins 1.")
        return value

    def validate_unit_cost(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError("Le coût unitaire ne peut pas être négatif.")
        return value


class ReceiptSerializer(serializers.ModelSerializer):
    """
    Bon de réception (achat fournisseur).

    Avant correction, les lignes envoyées par le frontend étaient ignorées
    (champ en lecture seule) : le bon était créé sans article, avec un total de 0,
    sans numéro et sans entrée en stock.
    """
    STOCK_STATUSES = ('received', 'validated')

    items = ReceiptItemSerializer(source='receiptitem_set', many=True, required=False)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True, allow_null=True)
    # Alias envoyés par le frontend
    reference = serializers.CharField(write_only=True, required=False, allow_blank=True)
    status = serializers.CharField(required=False)
    date_received = serializers.DateField(required=False)
    
    class Meta:
        model = Receipt
        fields = [
            'id', 'receipt_number', 'supplier', 'supplier_name',
            'point_of_sale', 'pos_name',
            'date_received', 'supplier_reference', 'reference', 'status',
            'total_amount', 'delivery_costs', 'notes',
            'created_at', 'items'
        ]
        read_only_fields = ['receipt_number', 'total_amount']

    def validate_status(self, value):
        # 'pending' (frontend) correspond au brouillon côté backend
        if value == 'pending':
            value = 'draft'
        if value not in dict(Receipt.STATUS_CHOICES):
            raise serializers.ValidationError(f"Statut invalide : {value}")
        return value

    def validate_delivery_costs(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Les frais de livraison ne peuvent pas être négatifs.")
        return value

    def validate(self, attrs):
        status = attrs.get('status', getattr(self.instance, 'status', 'draft'))
        items = attrs.get('receiptitem_set')
        has_items = bool(items) if items is not None else (
            self.instance is not None and self.instance.receiptitem_set.exists()
        )
        if status in self.STOCK_STATUSES:
            if not has_items:
                raise serializers.ValidationError("Impossible de réceptionner un bon sans articles.")
            pos = attrs.get('point_of_sale', getattr(self.instance, 'point_of_sale', None))
            if not pos:
                raise serializers.ValidationError("Un point de vente est requis pour réceptionner la marchandise.")
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Le frontend ne connaît que 'pending' / 'received'
        if data.get('status') == 'draft':
            data['status'] = 'pending'
        return data

    @staticmethod
    def _create_items(receipt, items_data):
        for item_data in items_data:
            ReceiptItem.objects.create(receipt=receipt, **item_data)

    @staticmethod
    def _sync_stock(receipt):
        if receipt.status in ReceiptSerializer.STOCK_STATUSES and not receipt.stock_added:
            receipt.add_stock()  # répartit aussi les frais de livraison (une seule fois)
        elif receipt.status not in ReceiptSerializer.STOCK_STATUSES and receipt.stock_added:
            receipt.revert_stock()

    @transaction.atomic
    def create(self, validated_data):
        from datetime import date
        items_data = validated_data.pop('receiptitem_set', [])
        reference = validated_data.pop('reference', None)
        if reference and not validated_data.get('supplier_reference'):
            validated_data['supplier_reference'] = reference
        validated_data.setdefault('date_received', date.today())
        validated_data.setdefault('status', 'draft')

        request = self.context.get('request')
        if request and getattr(request, 'user', None) and request.user.is_authenticated:
            validated_data['created_by'] = request.user

        receipt = Receipt(**validated_data)
        receipt.receipt_number = receipt.generate_receipt_number()
        try:
            receipt.save()
            self._create_items(receipt, items_data)
            receipt.calculate_total()
            self._sync_stock(receipt)
        except (DjangoValidationError, ValueError) as e:
            raise _to_drf_error(e)
        return receipt

    @transaction.atomic
    def update(self, instance, validated_data):
        items_data = validated_data.pop('receiptitem_set', None)
        reference = validated_data.pop('reference', None)
        if reference is not None and 'supplier_reference' not in validated_data:
            validated_data['supplier_reference'] = reference

        try:
            if items_data is not None:
                # Annuler l'entrée en stock des anciennes lignes avant de les remplacer
                if instance.stock_added:
                    instance.revert_stock()
                instance.receiptitem_set.all().delete()
                # Les nouvelles lignes sont saisies hors frais : les frais seront
                # répartis à nouveau lors de l'entrée en stock.
                instance.delivery_costs_distributed = False

            for attr, value in validated_data.items():
                setattr(instance, attr, value)
            if 'delivery_costs' in validated_data and not instance.stock_added:
                instance.delivery_costs_distributed = False
            instance.save()

            if items_data is not None:
                self._create_items(instance, items_data)
            instance.calculate_total()
            self._sync_stock(instance)
        except (DjangoValidationError, ValueError) as e:
            raise _to_drf_error(e)
        return instance

class PaymentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    payment_date = serializers.DateField(required=False)
    
    class Meta:
        model = Payment
        fields = ['id', 'invoice', 'amount', 'payment_date', 'payment_method', 'reference', 'notes', 'created_by_name', 'created_at']

    def validate(self, attrs):
        invoice = attrs.get('invoice', getattr(self.instance, 'invoice', None))
        amount = attrs.get('amount', getattr(self.instance, 'amount', None))
        if amount is None or amount <= 0:
            raise serializers.ValidationError({'amount': "Le montant doit être strictement positif."})
        if invoice is not None:
            if invoice.status == 'cancelled':
                raise serializers.ValidationError({'invoice': "Impossible d'encaisser une facture annulée."})
            # Reste à payer réel (hors paiement en cours de modification)
            already_paid = invoice.get_amount_paid()
            if self.instance is not None:
                already_paid -= self.instance.amount
            remaining = invoice.total_amount - already_paid
            if amount > remaining:
                raise serializers.ValidationError({
                    'amount': f"Le montant ({amount}) dépasse le reste à payer ({max(remaining, Decimal('0'))})."
                })
        return attrs

    def create(self, validated_data):
        from datetime import date
        validated_data.setdefault('payment_date', date.today())
        request = self.context.get('request')
        if request and getattr(request, 'user', None) and request.user.is_authenticated:
            validated_data['created_by'] = request.user
        return super().create(validated_data)

class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseCategory
        fields = '__all__'

class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    
    class Meta:
        model = Expense
        fields = [
            'id', 'reference', 'category', 'category_name',
            'point_of_sale', 'pos_name',
            'amount', 'date', 'description',
            'created_by', 'created_by_name', 'created_at'
        ]

class MonthlyProfitReportSerializer(serializers.ModelSerializer):
    pos_name = serializers.CharField(source='point_of_sale.name', read_only=True)
    
    class Meta:
        model = MonthlyProfitReport
        fields = [
            'month', 'year', 'point_of_sale', 'pos_name',
            'total_sales_brut', 'total_discounts',
            'total_cost_of_goods', 'total_expenses',
            'gross_profit', 'net_interest', 'generated_at'
        ]

class QuoteItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    
    class Meta:
        model = QuoteItem
        fields = ['id', 'product', 'product_name', 'product_sku', 'quantity', 'unit_price', 'is_wholesale', 'discount', 'total']
        read_only_fields = ['total']

class QuoteSerializer(serializers.ModelSerializer):
    items = QuoteItemSerializer(source='quoteitem_set', many=True, required=False)
    client_name = serializers.CharField(source='client.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    date_issued = serializers.DateField(required=False, allow_null=True)
    valid_until = serializers.DateField(required=False, allow_null=True)
    
    class Meta:
        model = Quote
        fields = [
            'id', 'quote_number', 'client', 'client_name',
            'quote_type', 'date_issued', 'valid_until', 'status',
            'subtotal', 'total_amount',
            'notes', 'created_by', 'created_by_name',
            'created_at', 'items'
        ]
        read_only_fields = ['quote_number', 'subtotal', 'total_amount', 'created_by']

    def create(self, validated_data):
        from .models import QuoteItem
        from datetime import date
        
        items_data = validated_data.pop('quoteitem_set', [])
        
        # Set default dates if missing or null
        if not validated_data.get('date_issued'):
            validated_data['date_issued'] = date.today()
            
        if not validated_data.get('valid_until'):
            from datetime import timedelta
            validated_data['valid_until'] = date.today() + timedelta(days=30)
            
        # Set created_by
        request = self.context.get('request')
        if request and request.user:
            validated_data['created_by'] = request.user
            
        # Generate quote number
        temp_instance = Quote()
        validated_data['quote_number'] = temp_instance.generate_quote_number()
        
        quote = Quote.objects.create(**validated_data)
        
        for item_data in items_data:
            QuoteItem.objects.create(quote=quote, **item_data)
            
        quote.calculate_totals()
        return quote

    def update(self, instance, validated_data):
        from .models import QuoteItem
        
        items_data = validated_data.pop('quoteitem_set', None)
        
        # Update basic fields
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        
        # Update items if provided
        if items_data is not None:
            # Simple approach: delete existing and recreateto ensure consistency
            instance.quoteitem_set.all().delete()
            for item_data in items_data:
                QuoteItem.objects.create(quote=instance, **item_data)
            
            instance.calculate_totals()
            
        return instance


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'recipient', 'title', 'message', 'notification_type', 'link', 'is_read', 'created_at']
        read_only_fields = ['created_at']


class DiscountAnalyticsSerializer(serializers.Serializer):
    """Serializer pour les analytics de remises"""
    month = serializers.IntegerField()
    year = serializers.IntegerField()
    gross_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    net_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    total_discounts = serializers.DecimalField(max_digits=20, decimal_places=2)
    discount_rate = serializers.DecimalField(max_digits=5, decimal_places=2)
    invoice_count = serializers.IntegerField()
    order_count = serializers.IntegerField()
    point_of_sale_id = serializers.IntegerField(required=False, allow_null=True)
    point_of_sale_name = serializers.CharField(required=False, allow_null=True)
    by_point_of_sale = serializers.ListField(required=False)

