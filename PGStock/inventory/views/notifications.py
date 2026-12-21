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

class NotificationViewSet(viewsets.ModelViewSet):
    queryset = Notification.objects.all()
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]
    ordering = ['-created_at']

    def get_queryset(self):
        """Retourne uniquement les notifications de l'utilisateur connecté"""
        if not self.request.user or not self.request.user.is_authenticated:
            return self.queryset.none()
        return self.queryset.filter(recipient=self.request.user)

    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        """Marquer toutes les notifications comme lues"""
        self.get_queryset().update(is_read=True)
        return Response({'status': 'success'})
        
    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        """Marquer une notification comme lue"""
        notification = self.get_object()
        notification.is_read = True
        notification.save()
        return Response({'status': 'success'})

    @action(detail=False, methods=['get'])
    def unread_count(self, request):
        """Compter les notifications non lues"""
        count = self.get_queryset().filter(is_read=False).count()
        return Response({'count': count})


class DiscountAnalyticsViewSet(viewsets.ViewSet):
    """ViewSet pour les analytics de remises"""
    permission_classes = [permissions.IsAuthenticated]
    
    def list(self, request):
        """
        Retourne les analytics de remises pour un mois donné
        
        Query params:
        - month: Mois (1-12), défaut = mois actuel
        - year: Année, défaut = année actuelle
        - point_of_sale: ID du point de vente (optionnel)
        """
        from ..services.finance_service import FinanceService
        from ..serializers import DiscountAnalyticsSerializer
        from datetime import date
        
        # Récupérer les paramètres
        today = date.today()
        month = int(request.query_params.get('month', today.month))
        year = int(request.query_params.get('year', today.year))
        pos_id = request.query_params.get('point_of_sale')
        
        # Valider les paramètres
        if not (1 <= month <= 12):
            return Response({'error': 'Le mois doit être entre 1 et 12'}, status=400)
        
        # Récupérer le point de vente si spécifié
        point_of_sale = None
        if pos_id:
            try:
                point_of_sale = PointOfSale.objects.get(pk=pos_id)
            except PointOfSale.DoesNotExist:
                return Response({'error': 'Point de vente introuvable'}, status=404)
        
        # Calculer les analytics
        analytics_data = FinanceService.get_discount_analytics(month, year, point_of_sale)
        
        # Sérialiser et retourner
        serializer = DiscountAnalyticsSerializer(analytics_data)
        return Response(serializer.data)

