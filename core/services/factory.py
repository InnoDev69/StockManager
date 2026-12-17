from core.bd.bdInstance import db
from core.bd.unit_of_work import UnitOfWork
from core.bd.repositories.sales import SaleRepository
from core.bd.repositories.inventory import InventoryRepository
from core.bd.repositories.credits import CreditsRepository
from core.bd.repositories.notifications import NotificationsRepository
from core.services.inventory_alert_service import InventoryAlertService
from core.services.sales_service import SaleService
from core.services.inventory_service import InventoryService


def build_sale_service():
    uow = UnitOfWork(db)
    inventory_repo = InventoryRepository()
    inventory_alert_service = InventoryAlertService(
        unit_of_work=uow,
        inventory_repo=inventory_repo,
        notifications_repo=NotificationsRepository(),
    )

    return SaleService(
        unit_of_work=uow,
        sale_repo=SaleRepository(),
        inventory_repo=inventory_repo,
        credit_repo=CreditsRepository(),
        inventory_alert_service=inventory_alert_service,
    )


def build_inventory_service():
    uow = UnitOfWork(db)
    inventory_repo = InventoryRepository()
    inventory_alert_service = InventoryAlertService(
        unit_of_work=uow,
        inventory_repo=inventory_repo,
        notifications_repo=NotificationsRepository(),
    )
    return InventoryService(
        unit_of_work=uow,
        inventory_repository=inventory_repo,
        inventory_alert_service=inventory_alert_service,
    )
