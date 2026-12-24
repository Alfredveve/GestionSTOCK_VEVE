from rest_framework import viewsets, filters, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from django.contrib.auth.models import User
from ..models import Category, Supplier, Product, Inventory, StockMovement, Invoice, Receipt, Payment, Expense, MonthlyProfitReport, Quote, Client, PointOfSale, ExpenseCategory, Settings, Notification
from ..excel_utils import export_to_excel
from ..services.import_service import ProductImportService
from ..pdf_utils import export_to_pdf
from django.db import transaction
from decimal import Decimal
from ..serializers import (
    CategorySerializer, SupplierSerializer, ProductSerializer, 
    InventorySerializer, StockMovementSerializer, InvoiceSerializer,
    ReceiptSerializer, PaymentSerializer, ExpenseSerializer, MonthlyProfitReportSerializer,
    QuoteSerializer, ClientSerializer, PointOfSaleSerializer, ExpenseCategorySerializer,
    SettingsSerializer, NotificationSerializer, UserSerializer
)

from ..renderers import PDFRenderer
from django.db.models import F, Sum, Count, Value, DecimalField
from django.db.models.functions import Coalesce

class InventoryViewSet(viewsets.ModelViewSet):
    queryset = Inventory.objects.select_related('product', 'point_of_sale').order_by('product__name', 'point_of_sale__name', 'id')
    serializer_class = InventorySerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['point_of_sale', 'product']

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        inventory = self.filter_queryset(self.get_queryset())
        headers = [
            'ID', 'Produit', 'SKU', 'Point de Vente', 
            'Quantité', 'P.U Vente', 'Montant Total', 'Seuil Réappro.', 'Dernière Mise à jour', 'Statut'
        ]
        
        data = []
        for item in inventory:
            data.append([
                item.id,
                item.product.name,
                item.product.sku,
                item.point_of_sale.name,
                item.quantity,
                float(item.product.selling_price),
                float(item.quantity * item.product.selling_price),
                item.reorder_level,
                item.last_updated.strftime('%d/%m/%Y %H:%M'),
                item.get_status_display()
            ])
            
        return export_to_excel(headers, data, "État des Stocks par Point de Vente", "InventairePOS")

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        inventory = self.filter_queryset(self.get_queryset())
        headers = ['Produit', 'SKU', 'Magasin', 'Quantité', 'Prix Vente', 'Montant Total', 'Statut']
        
        data = []
        for item in inventory:
            data.append([
                item.product.name,
                item.product.sku,
                item.point_of_sale.name,
                item.quantity,
                f"{float(item.product.selling_price):,.0f} GNF",
                f"{float(item.quantity * item.product.selling_price):,.0f} GNF",
                item.get_status_display()
            ])
            
        return export_to_pdf(headers, data, "Rapport d'Inventaire par Emplacement", "InventairePOS")

class StockMovementViewSet(viewsets.ModelViewSet):
    queryset = StockMovement.objects.all()
    serializer_class = StockMovementSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter, filters.SearchFilter]
    filterset_fields = ['product', 'movement_type', 'from_point_of_sale', 'to_point_of_sale']
    search_fields = ['product__name', 'reference', 'notes']
    ordering_fields = ['created_at']

    def get_queryset(self):
        queryset = StockMovement.objects.all().order_by('-created_at')
        
        # Date filtering support
        date_param = self.request.query_params.get('date')
        start_date_param = self.request.query_params.get('start_date')
        end_date_param = self.request.query_params.get('end_date')
        
        if date_param:
            # Single date filter
            try:
                from datetime import datetime
                filter_date = datetime.strptime(date_param, '%Y-%m-%d').date()
                queryset = queryset.filter(created_at__date=filter_date)
            except ValueError:
                pass
        elif start_date_param or end_date_param:
            # Date range filter
            try:
                from datetime import datetime
                if start_date_param:
                    start_date = datetime.strptime(start_date_param, '%Y-%m-%d').date()
                    queryset = queryset.filter(created_at__date__gte=start_date)
                if end_date_param:
                    end_date = datetime.strptime(end_date_param, '%Y-%m-%d').date()
                    queryset = queryset.filter(created_at__date__lte=end_date)
            except ValueError:
                pass
        
        return queryset


