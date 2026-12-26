import os
from datetime import datetime, timedelta
from flask import Blueprint, render_template, session, redirect
from core.bd.bdInstance import db
from core.services.factory import build_inventory_service
from miscellaneous import ROLES, localDate
from templates.views import View

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.route("/", methods=["GET"])
def index():
    """
    Dashboard principal de la aplicación.
    
    Muestra estadísticas generales:
    - Total de productos
    - Productos con stock bajo
    - Ventas del día
    - Lista de productos con stock crítico
    
    Requiere login: True.
    
    Returns:
        Template: dashboard.html con estadísticas y datos del usuario
    """
    
    if not session.get("user_id"):
        return redirect("/login")
    
    stats_data = db.get_dashboard_stats()
    stats = {
        "products": stats_data.get("products", 0),
        "low_stock": stats_data.get("low_stock", 0),
        "sales_today": stats_data.get("sales_today", 0),
        "expires_soon": stats_data.get("expires_soon", 0),
        "out_of_stock": stats_data.get("out_of_stock", 0),
    }
    low_stock_list = stats_data.get("low_stock_list", [])

    # Reposición prioritaria: productos que necesitan reponer (incluye
    # agotados), ordenados agotados primero y luego por menor stock.
    today = localDate()[:10]
    start_date = (
        datetime.strptime(today, "%Y-%m-%d") - timedelta(days=6)
    ).strftime("%Y-%m-%d")
    priority_forecast = build_inventory_service().get_inventory_forecast(
        start_date,
        today,
        order="priority",
        only_needs_restock=True,
        limit=10,
    )

    role = session.get("role", ROLES.VENDOR)
    return render_template(
        View.DASHBOARD.value,
        stats=stats,
        role=role,
        low_stock_list=low_stock_list,
        restock_items=priority_forecast,
        products=[],
        show_back=False,
        DEBUG=1 if os.getenv("DEBUG", "0") == "1" else 0,
    )