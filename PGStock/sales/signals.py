"""
Sales App Signals

Handles signals for the sales application:
- Order creation notifications
- Order status change notifications
- Order validation with stock deduction
- Order cancellation with stock restoration
"""

from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.db import transaction

from sales.models import Order
from inventory.services import NotificationService, OrderService
import logging

logger = logging.getLogger(__name__)


# Initialize services
notification_service = NotificationService()
order_service = OrderService()


@receiver(post_save, sender=Order)
def notify_order_created(sender, instance, created, **kwargs):
    """
    Create notification when a new order is created.
    Only send notification after order items are added and total is calculated.
    """
    # Send notification only when:
    # 1. Order is being updated (not just created)
    # 2. Order has a non-zero total amount (items have been added)
    # 3. Order doesn't have a _notification_sent flag (to avoid duplicate notifications)
    if not created and instance.total_amount > 0 and not hasattr(instance, '_notification_sent'):
        # Mark as notified to prevent duplicate notifications
        instance._notification_sent = True
        notification_service.notify_order_created(instance)


@receiver(pre_save, sender=Order)
def track_order_status_change(sender, instance, **kwargs):
    """
    Track order status changes before save.
    """
    if instance.pk:
        try:
            old_instance = Order.objects.get(pk=instance.pk)
            if old_instance.status != instance.status:
                # Store old status for post_save signal
                instance._old_status = old_instance.status
        except Order.DoesNotExist:
            pass


@receiver(post_save, sender=Order)
def handle_order_status_change(sender, instance, created, **kwargs):
    """
    Handle order status changes:
    - Notify staff of status change
    - Deduct stock when validated
    - Restore stock when cancelled
    """
    if not created and hasattr(instance, '_old_status'):
        old_status = instance._old_status
        new_status = instance.status
        
        # Notify status change
        notification_service.notify_order_status_changed(instance, old_status, new_status)
        
        # Handle stock based on status change
        # (ignoré quand l'appelant gère déjà le stock, ex : OrderSerializer.update)
        if getattr(instance, '_skip_stock_signal', False):
            pass
        elif instance.is_effective and not instance.stock_deducted:
            # Vente effective (ni brouillon, ni annulée) -> déduire le stock
            try:
                with transaction.atomic():
                    order_service.deduct_stock(instance, instance.created_by)
            except Exception as e:
                # Log error but don't fail the save
                logger.exception("Erreur de déduction du stock pour la commande %s : %s", instance.order_number, e)

        elif not instance.is_effective and instance.stock_deducted:
            # Retour en brouillon ou annulation -> restaurer le stock
            try:
                with transaction.atomic():
                    order_service.restore_stock(instance, instance.created_by)
            except Exception as e:
                # Log error but don't fail the save
                logger.exception("Erreur de restauration du stock pour la commande %s : %s", instance.order_number, e)

        # Clean up temporary attribute
        if hasattr(instance, '_old_status'):
            delattr(instance, '_old_status')


@receiver(post_save, sender=Order)
def update_profit_report_on_order(sender, instance, created, **kwargs):
    """
    Met à jour le rapport de profit mensuel du point de vente quand une commande
    change (création, total, statut). Les ventes POS sont des commandes : sans ce
    signal, le rapport mensuel ne reflétait pas les ventes du jour.
    """
    update_fields = kwargs.get('update_fields')
    if update_fields is not None and not {'status', 'total_amount', 'discount'} & set(update_fields):
        return
    if not instance.point_of_sale or not instance.date_created:
        return
    try:
        from inventory.services.finance_service import FinanceService
        d = instance.date_created
        FinanceService.generate_monthly_report(d.month, d.year, instance.point_of_sale)
    except Exception as e:
        logger.exception("Erreur de mise à jour du rapport de profit (commande %s) : %s", instance.order_number, e)
