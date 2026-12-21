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

class QuoteViewSet(viewsets.ModelViewSet):
    queryset = Quote.objects.all()
    serializer_class = QuoteSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = {
        'status': ['exact'],
        'quote_type': ['exact'],
        'client': ['exact'],
        'date_issued': ['gte', 'lte'],
    }
    search_fields = ['quote_number', 'client__name']
    ordering_fields = ['date_issued', 'created_at']

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        quotes = self.filter_queryset(self.get_queryset())
        headers = ['Numéro', 'Client', 'Type', 'Date', 'Statut', 'Total', 'Valide Jusqu\'au']
        data = [[
            q.quote_number, q.client.name, q.get_quote_type_display(),
            q.date_issued.strftime('%d/%m/%Y'), q.get_status_display(),
            float(q.total_amount), q.valid_until.strftime('%d/%m/%Y') if q.valid_until else "N/A"
        ] for q in quotes]
        return export_to_excel(headers, data, "Registre des Devis", "Devis")

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        quotes = self.filter_queryset(self.get_queryset())
        headers = ['Numéro', 'Client', 'Date', 'Statut', 'Total']
        data = [[
            q.quote_number, q.client.name, q.date_issued.strftime('%d/%m/%Y'),
            q.get_status_display(), f"{float(q.total_amount):,.0f} GNF"
        ] for q in quotes]
        return export_to_pdf(headers, data, "Journal des Devis", "Devis")

    @action(detail=True, methods=['get'], renderer_classes=[PDFRenderer])
    def download_pdf(self, request, pk=None):
        """Exportation d'un devis unique en PDF"""
        quote = self.get_object()
        from ..pdf_utils import export_quote_to_pdf
        return export_quote_to_pdf(quote)

    @action(detail=True, methods=['post'])
    def convert(self, request, pk=None):
        """Convertit un devis en facture via l'API"""
        quote = self.get_object()
        if quote.status == 'converted':
            return Response({"error": "Ce devis est déjà converti en facture."}, status=400)
        
        invoice = quote.convert_to_invoice()
        if invoice:
            return Response({
                "message": "Devis converti avec succès.",
                "invoice_id": invoice.id,
                "invoice_number": invoice.invoice_number
            })
        return Response({"error": "Échec de la conversion du devis."}, status=500)

