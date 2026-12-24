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

class UserViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = User.objects.all().order_by('username')
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Seuls les administrateurs voient la liste des comptes (emails, statuts).
        # Un utilisateur simple ne voit que son propre compte.
        user = self.request.user
        if user.is_staff or user.is_superuser:
            return User.objects.all().order_by('username')
        return User.objects.filter(pk=user.pk)

    @action(detail=False, methods=['get'])
    def me(self, request):
        serializer = self.get_serializer(request.user)
        data = serializer.data
        
        # Add role and POS info
        from ..permissions import get_user_role, get_user_pos
        data['role'] = get_user_role(request.user)
        
        pos = get_user_pos(request.user)
        if pos:
            data['point_of_sale'] = {
                'id': pos.id,
                'name': pos.name,
                'code': pos.code
            }
        else:
            data['point_of_sale'] = None

        return Response(data)

    @action(detail=False, methods=['post'])
    def change_password(self, request):
        """Change le mot de passe de l'utilisateur connecté (page Paramètres > Sécurité)."""
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError

        current = request.data.get('current_password') or ''
        new = request.data.get('new_password') or ''
        user = request.user

        if not user.check_password(current):
            return Response({"current_password": ["Le mot de passe actuel est incorrect."]}, status=400)
        if current == new:
            return Response({"new_password": ["Le nouveau mot de passe doit être différent de l'actuel."]}, status=400)
        try:
            validate_password(new, user=user)
        except DjangoValidationError as e:
            return Response({"new_password": list(e.messages)}, status=400)

        user.set_password(new)
        user.save(update_fields=['password'])
        return Response({"message": "Mot de passe modifié avec succès."})

    @action(detail=True, methods=['post'])
    def set_active(self, request, pk=None):
        """Active ou désactive un compte (Paramètres > Utilisateurs). Réservé aux administrateurs."""
        from ..permissions import is_admin
        if not is_admin(request.user):
            return Response({"error": "Seul un administrateur peut activer ou désactiver un compte."}, status=403)
        user = self.get_object()
        active = request.data.get('is_active')
        if not isinstance(active, bool):
            return Response({"is_active": ["Valeur attendue : true ou false."]}, status=400)
        if user == request.user and not active:
            return Response({"error": "Vous ne pouvez pas désactiver votre propre compte."}, status=400)
        user.is_active = active
        user.save(update_fields=['is_active'])
        return Response(self.get_serializer(user).data)
from ..renderers import PDFRenderer

class SettingsViewSet(viewsets.ModelViewSet):
    queryset = Settings.objects.all()
    serializer_class = SettingsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def list(self, request, *args, **kwargs):
        # Always return the first (and only) settings object
        settings = Settings.objects.first()
        if not settings:
            settings = Settings.objects.create()
        serializer = self.get_serializer(settings)
        return Response(serializer.data)

    @action(detail=False, methods=['get', 'patch', 'put'])
    def current(self, request):
        settings = Settings.objects.first()
        if not settings:
            settings = Settings.objects.create()

        if request.method in ['PATCH', 'PUT']:
            from ..permissions import is_admin
            if not is_admin(request.user):
                return Response({"error": "Seul un administrateur peut modifier les paramètres."}, status=403)

            serializer = self.get_serializer(settings, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)

        serializer = self.get_serializer(settings)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def reset_application(self, request):
        """Réinitialise l'application en supprimant les produits et les transactions"""
        from ..permissions import is_admin
        if not is_admin(request.user):
            return Response({"error": "Action réservée aux administrateurs."}, status=403)

        from ..models import (
            Product, Category, Inventory, StockMovement, Invoice, 
            Receipt, Payment, Expense, MonthlyProfitReport, Quote,
            Notification
        )
        from sales.models import Order, OrderItem

        try:
            with transaction.atomic():
                # On suit l'ordre inverse des dépendances pour éviter les erreurs de contrainte
                # 1. Transactions et rapports
                MonthlyProfitReport.objects.all().delete()
                Payment.objects.all().delete()

                # 2. Commandes et Factures
                OrderItem.objects.all().delete()
                Order.objects.all().delete()
                Invoice.objects.all().delete()
                Quote.objects.all().delete()

                # 3. Achats et Dépenses
                Receipt.objects.all().delete()
                Expense.objects.all().delete()

                # 4. Mouvements de stock et notifications
                StockMovement.objects.all().delete()
                Notification.objects.all().delete()

                # 5. Inventaire et Produits
                Inventory.objects.all().delete()
                Product.objects.all().delete()

                # 6. Catégories (Optionnel, mais logique pour un "reset")
                Category.objects.all().delete()

                return Response({"success": True, "message": "Application réinitialisée avec succès"})
        except Exception as e:
            return Response({"success": False, "message": str(e)}, status=500)

