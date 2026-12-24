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

class InvoiceViewSet(viewsets.ModelViewSet):
    queryset = Invoice.objects.all()
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'invoice_type', 'client', 'point_of_sale']
    search_fields = ['invoice_number', 'client__name']
    ordering_fields = ['date_issued', 'created_at']

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        invoices = self.filter_queryset(self.get_queryset())
        headers = ['Numéro', 'Client', 'Type', 'Date', 'Statut', 'Total', 'Reste à payer']
        data = [[
            i.invoice_number, i.client.name, i.get_invoice_type_display(),
            i.date_issued.strftime('%d/%m/%Y'), i.get_status_display(),
            float(i.total_amount), float(i.get_remaining_amount())
        ] for i in invoices]
        return export_to_excel(headers, data, "Registre des Factures", "Factures")

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        invoices = self.filter_queryset(self.get_queryset())
        headers = ['Numéro', 'Client', 'Date', 'Statut', 'Total', 'Reste à payer']
        data = [[
            i.invoice_number, i.client.name, i.date_issued.strftime('%d/%m/%Y'),
            i.get_status_display(), f"{float(i.total_amount):,.0f} GNF",
            f"{float(i.get_remaining_amount()):,.0f} GNF"
        ] for i in invoices]
        return export_to_pdf(headers, data, "Journal des Ventes", "Ventes")

    @action(detail=True, methods=['get'], renderer_classes=[PDFRenderer])
    def download_pdf(self, request, pk=None):
        invoice = self.get_object()
        from ..pdf_utils import export_invoice_to_pdf
        return export_invoice_to_pdf(invoice)

class ReceiptViewSet(viewsets.ModelViewSet):
    queryset = Receipt.objects.all()
    serializer_class = ReceiptSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['status', 'supplier']

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        receipts = self.filter_queryset(self.get_queryset())
        headers = ['Référence', 'Fournisseur', 'Date Réception', 'Statut', 'Total']
        data = [[
            r.receipt_number, r.supplier.name, r.date_received.strftime('%d/%m/%Y'),
            r.get_status_display(), float(r.total_amount)
        ] for r in receipts]
        return export_to_excel(headers, data, "Registre des Achats", "Achats")

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        receipts = self.filter_queryset(self.get_queryset())
        headers = ['Réf', 'Fournisseur', 'Date', 'Total']
        data = [[
            r.receipt_number, r.supplier.name, r.date_received.strftime('%d/%m/%Y'),
            f"{float(r.total_amount):,.0f} GNF"
        ] for r in receipts]
        return export_to_pdf(headers, data, "Journal des Achats", "Achats")

class PaymentViewSet(viewsets.ModelViewSet):
    queryset = Payment.objects.all()
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['invoice', 'payment_method']

class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.all()
    serializer_class = ExpenseSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['category', 'point_of_sale', 'date']

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        expenses = self.filter_queryset(self.get_queryset())
        headers = ['Référence', 'Catégorie', 'Date', 'Description', 'Montant']
        data = [[
            e.reference, e.category.name, e.date.strftime('%d/%m/%Y'),
            e.description, float(e.amount)
        ] for e in expenses]
        return export_to_excel(headers, data, "Registre des Dépenses", "Depenses")

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        expenses = self.filter_queryset(self.get_queryset())
        headers = ['Date', 'Catégorie', 'Description', 'Montant']
        data = [[
            e.date.strftime('%d/%m/%Y'), e.category.name, e.description,
            f"{float(e.amount):,.0f} GNF"
        ] for e in expenses]
        return export_to_pdf(headers, data, "État des Dépenses", "Depenses")

class MonthlyProfitReportViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = MonthlyProfitReport.objects.all()
    serializer_class = MonthlyProfitReportSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['year', 'month', 'point_of_sale']
    ordering_fields = ['year', 'month']
