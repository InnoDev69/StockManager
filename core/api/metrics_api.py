from flask import Blueprint, jsonify, request
from datetime import datetime, timedelta
from core.bd.bdInstance import db
from core.api.auth_utils import require_auth

metrics_api = Blueprint("metrics_api", __name__)

# ============================================
# FUNCIONES HELPER PARA ANÁLISIS AVANZADO
# ============================================

def calculate_trend_line(values, window=7):
    """
    Calcula una línea de tendencia usando moving average (promedio móvil).
    Útil para ver la dirección general ignorando picos diarios.
    """
    if len(values) < window:
        return [None] * len(values)
    
    trend = []
    for i in range(len(values)):
        if i < window - 1:
            trend.append(None)
        else:
            avg = sum(values[i-window+1:i+1]) / window
            trend.append(round(avg, 2))
    return trend


def generate_sales_heatmap(weekday_sales, hourly_sales):
    """
    Genera una matriz heatmap de 7 días × 24 horas con distribución de ventas.
    Cada celda = cantidad de ventas estimadas para ese día/hora.
    """
    heatmap = [[0 for _ in range(24)] for _ in range(7)]
    
    total_hourly = sum(hourly_sales)
    total_weekday = sum(weekday_sales)
    
    if total_hourly > 0 and total_weekday > 0:
        for day in range(7):
            day_sales = weekday_sales[day]
            for hour in range(24):
                hour_ratio = hourly_sales[hour] / total_hourly if total_hourly > 0 else 1/24
                heatmap[day][hour] = int(day_sales * hour_ratio)
    
    return heatmap


def get_inventory_forecast(start_date, end_date):
    """
    Calcula la salud del inventario: rotación, días restantes, stock crítico.
    Retorna top productos en riesgo de agotarse + sus métricas.
    """
    with db.transaction() as cur:
        cur.execute("""
            SELECT
            i.id,
            i.name,
            i.barrs_code,
            i.quantity,
            i.min_quantity,
            COALESCE(
                SUM(
                    CASE
                        WHEN DATE(s.date) BETWEEN ? AND ?
                        THEN d.quantity
                        ELSE 0
                    END
                ),
                0
            ) AS units_sold
        FROM items i
        LEFT JOIN details d
            ON d.item_id = i.id
        LEFT JOIN sells s
            ON s.id = d.sell_id
        WHERE i.status = 1
            AND i.track_stock = 1
        GROUP BY
            i.id,
            i.name,
            i.barrs_code,
            i.quantity,
            i.min_quantity
        ORDER BY i.quantity ASC;
        """, (start_date, end_date))
        
        items = cur.fetchall()
        period_days = (datetime.strptime(end_date, '%Y-%m-%d') - 
                      datetime.strptime(start_date, '%Y-%m-%d')).days + 1
        
        forecast = []
        for (item_id, name, sku, stock, min_qty, units_sold) in items:
            
            daily_avg = units_sold / period_days if units_sold else 0

            days_left = (
                int(stock / daily_avg)
                if daily_avg
                else None
            )

            rotation = (
                round(units_sold / stock, 2)
                if stock
                else 0
            )

            if days_left is None:
                status = "normal"
            elif days_left <= 3:
                status = "danger"
            elif days_left <= 7:
                status = "warning"
            else:
                status = "normal"

            forecast.append({
                "id": item_id,
                "name": name,
                "sku": sku or "Sin SKU",
                "currentStock": stock,
                "minStock": min_qty,
                "unitsSold": units_sold,
                "dailyAverage": round(daily_avg, 2),
                "daysRemaining": days_left,
                "rotation": rotation,
                "status": status,
            })
        
        return sorted([f for f in forecast if f["daysRemaining"] is not None], 
                     key=lambda x: x["daysRemaining"] or float('inf'))[:20]

@metrics_api.route("/stats", methods=["GET"])
@require_auth
def get_stats():
    """
    Obtiene estadísticas del dashboard.
    
    Requiere login: True.
    
    Returns:
        JSON: Estadísticas del sistema
        - products (int): Total de productos
        - low_stock (int): Productos con stock bajo
        - sales_today (int): Ventas realizadas hoy
        - low_stock_list (array): Top 10 productos con stock crítico
          - id (int): ID del producto
          - name (str): Nombre
          - sku (str): Código de barras
          - stock (int): Cantidad actual
    
    Status Codes:
        200: Estadísticas obtenidas exitosamente
        401: No autorizado
    """
    
    with db.transaction() as cur:
        total_products = cur.execute("SELECT COUNT(*) FROM items").fetchone()[0]
        
        low_stock = cur.execute(
            "SELECT COUNT(*) FROM items WHERE quantity <= min_quantity AND quantity > 0"
        ).fetchone()[0]
        
        sales_today = cur.execute(
            "SELECT COUNT(*) FROM sells WHERE DATE(date) = DATE('now')"
        ).fetchone()[0]
        
        low_stock_items = cur.execute(
            "SELECT id, name, barrs_code, quantity, sale_unit FROM items WHERE quantity <= min_quantity ORDER BY quantity ASC LIMIT 10"
        ).fetchall()

        expire_soon_items = cur.execute(
            "SELECT expiration_date FROM items WHERE expiration_date IS NOT NULL AND DATE(expiration_date) <= DATE('now', '+7 days') ORDER BY expiration_date ASC LIMIT 10"
        ).fetchall()

        total_inventory_value = cur.execute(
            "SELECT COALESCE(SUM(quantity * price), 0) FROM items WHERE status = 1"
        ).fetchone()[0]
    
    low_stock_list = [
        {
            "id": row[0],
            "name": row[1],
            "sku": row[2],
            "stock": row[3],
            "sale_unit": row[4] or "unit"
        }
        for row in low_stock_items
    ]
    
    return jsonify({
        "products": total_products,
        "low_stock": low_stock,
        "sales_today": sales_today,
        "low_stock_list": low_stock_list,
        "expire_soon": len(expire_soon_items),
        "total_inventory_value": round(total_inventory_value, 2)
    }), 200
    
@metrics_api.route('/metrics', methods=['GET'])
@require_auth
def get_metrics():
    """
    Obtiene métricas del negocio para el dashboard de analytics.
    
    Requiere login: True.
    
    Query params:
        - period (int): Número de días (7, 30, 90, 365)
        - from (str): Fecha inicio (YYYY-MM-DD)
        - to (str): Fecha fin (YYYY-MM-DD)
    
    Returns:
        JSON: Métricas completas del negocio
    """
    
    period = request.args.get('period', 7, type=int)
    date_from = request.args.get('from')
    date_to = request.args.get('to')
    
    if date_from and date_to:
        start_date = date_from
        end_date = date_to
        start_dt = datetime.strptime(start_date, '%Y-%m-%d')
        end_dt = datetime.strptime(end_date, '%Y-%m-%d')
        period_days = (end_dt - start_dt).days + 1
    else:
        end_date = datetime.now().strftime('%Y-%m-%d')
        start_date = (datetime.now() - timedelta(days=period - 1)).strftime('%Y-%m-%d')
        period_days = period
    
    start_dt = datetime.strptime(start_date, '%Y-%m-%d')
    prev_end_date = (start_dt - timedelta(days=1)).strftime('%Y-%m-%d')
    prev_start_date = (start_dt - timedelta(days=period_days)).strftime('%Y-%m-%d')
    
    data = db.get_metrics_data(start_date, end_date, prev_start_date, prev_end_date)
    vendors_data = db.get_vendors_metrics(start_date, end_date, prev_start_date, prev_end_date)
    debtors_data = data.get("debtors", {"items": [], "count": 0, "totalDebt": 0})
    
    revenue = float(data["kpis"][0])
    total_sales = int(data["kpis"][1])
    units_sold = int(data["kpis"][2])
    gross_revenue = float(data["kpis"][3]) if len(data["kpis"]) > 3 else revenue
    avg_ticket = round(revenue / total_sales, 2) if total_sales > 0 else 0
    collected_from_sales = float(data["kpis"][4]) if len(data["kpis"]) > 4 else revenue
    payments_received = float(data["kpis"][5]) if len(data["kpis"]) > 5 else 0
    
    prev_revenue = float(data["prev_kpis"][0])
    prev_total_sales = int(data["prev_kpis"][1])
    prev_avg_ticket = round(prev_revenue / prev_total_sales, 2) if prev_total_sales > 0 else 0
    prev_units_sold = int(data["prev_kpis"][2])
    
    def calc_change(current, previous):
        if previous == 0:
            return 100.0 if current > 0 else 0.0
        return round(((current - previous) / previous) * 100, 1)
    
    revenue_change = calc_change(revenue, prev_revenue)
    sales_change = calc_change(total_sales, prev_total_sales)
    ticket_change = calc_change(avg_ticket, prev_avg_ticket)
    units_change = calc_change(units_sold, prev_units_sold)
    
    date_range = {}
    current_dt = datetime.strptime(start_date, '%Y-%m-%d')
    end_dt = datetime.strptime(end_date, '%Y-%m-%d')
    while current_dt <= end_dt:
        date_range[current_dt.strftime('%Y-%m-%d')] = {"revenue": 0, "sales": 0}
        current_dt += timedelta(days=1)
    
    for row in data["sales_over_time"]:
        date_str = row[0] if isinstance(row[0], str) else row[0].strftime('%Y-%m-%d')
        if date_str in date_range:
            date_range[date_str] = {"revenue": float(row[1]), "sales": int(row[2])}
    
    days_es = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
    labels, revenues, sales_counts = [], [], []
    weekday_revenue = [0] * 7
    for date_str in sorted(date_range):
        dt = datetime.strptime(date_str, '%Y-%m-%d')
        labels.append(days_es[dt.weekday()] if period_days <= 7 else dt.strftime('%d/%m'))
        day_revenue = date_range[date_str]["revenue"]
        day_sales = date_range[date_str]["sales"]
        revenues.append(day_revenue)
        sales_counts.append(day_sales)
        weekday_revenue[dt.weekday()] += day_revenue

    best_weekday_idx = weekday_revenue.index(max(weekday_revenue)) if any(weekday_revenue) else None
    best_day_revenue = weekday_revenue[best_weekday_idx] if best_weekday_idx is not None else 0
    
    top_products = [
        {"id": r[0], "name": r[1], "sku": r[2] or "Sin SKU", "units": int(r[3]), "revenue": float(r[4])}
        for r in data["top_products"]
    ]
    
    sales_by_weekday = [0] * 7
    for row in data["weekday_sales"]:
        sqlite_wd = int(row[0])
        adjusted = (sqlite_wd - 1) if sqlite_wd > 0 else 6
        sales_by_weekday[adjusted] = int(row[1])
    
    sales_by_hour = [0] * 24
    for row in data["hourly_sales"]:
        sales_by_hour[int(row[0])] = int(row[1])
    
    out_of_stock = int(data["alerts"][0] or 0)
    low_stock = int(data["alerts"][1] or 0)
    no_movement = int(data["alerts"][2] or 0)
    
    days_names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
    
    best_day = None
    if best_weekday_idx is not None:
        best_day = {
            "name": days_names[best_weekday_idx],
            "revenue": best_day_revenue
        }
    
    peak_hour = sales_by_hour.index(max(sales_by_hour)) if any(sales_by_hour) else None
    top_product = {"name": top_products[0]["name"], "units": top_products[0]["units"]} if top_products else None
    
    if prev_revenue > 0:
        if revenue_change > 10:
            trend = f"Los ingresos cobrados aumentaron {revenue_change}% respecto al período anterior. ¡Excelente trabajo!"
        elif revenue_change > 0:
            trend = f"Los ingresos cobrados aumentaron {revenue_change}% respecto al período anterior. Buen progreso."
        elif revenue_change > -10:
            trend = f"Los ingresos cobrados disminuyeron {abs(revenue_change)}% respecto al período anterior. Considera revisar tu estrategia."
        else:
            trend = f"Los ingresos cobrados cayeron {abs(revenue_change)}% respecto al período anterior. Se recomienda tomar acción."
    else:
        trend = "No hay datos del período anterior para comparar ingresos cobrados."
    
    # ============================================
    # CALCULAR DATOS AVANZADOS
    # ============================================
    
    with db.transaction() as cur:
        cur.execute("SELECT COALESCE(SUM(quantity * price), 0) FROM items WHERE status = 1")
        total_inventory_value = float(cur.fetchone()[0])
    
    # Línea de tendencia (moving average)
    trend_line = calculate_trend_line(revenues, window=min(7, max(1, len(revenues)//2)))
    trend_line_sales = calculate_trend_line(sales_counts, window=min(7, max(1, len(sales_counts)//2)))
    
    # Heatmap de ventas
    heatmap = generate_sales_heatmap(sales_by_weekday, sales_by_hour)
    
    # Forecast de inventario
    inventory_forecast = get_inventory_forecast(start_date, end_date)
    
    # Stock crítico en los próximos N días
    critical_stocks = [item for item in inventory_forecast if item["status"] == "danger"]
    
    return jsonify({
        "kpis": {
            "revenue": round(revenue, 2),
            "grossRevenue": round(gross_revenue, 2),
            "totalSales": total_sales,
            "avgTicket": avg_ticket,
            "unitsSold": units_sold,
            "revenueChange": revenue_change,
            "salesChange": sales_change,
            "ticketChange": ticket_change,
            "unitsChange": units_change,
            "outstandingDebt": round(float(debtors_data.get("totalDebt", 0) or 0), 2),
            "debtorsCount": int(debtors_data.get("count", 0) or 0),
            "cashFromSales": round(collected_from_sales, 2),
            "paymentsReceived": round(payments_received, 2)
        },
        "salesOverTime": {
            "labels": labels,
            "revenue": revenues,
            "sales": sales_counts,
            "count": sales_counts
        },
        "topProducts": top_products,
        "salesByWeekday": sales_by_weekday,
        "salesByHour": sales_by_hour,
        "comparison": {
            "current": round(revenue, 2),
            "previous": round(prev_revenue, 2)
        },
        "alerts": {
            "outOfStock": out_of_stock,
            "lowStock": low_stock,
            "noMovement": no_movement
        },
        "insights": {
            "bestDay": best_day,
            "peakHour": peak_hour,
            "topProduct": top_product,
            "trend": trend
        },
        "vendors": vendors_data,
        "period": {
            "start": start_date,
            "end": end_date,
            "days": period_days
        },
        "inventory": {
            "totalValue": round(total_inventory_value, 2),
            "totalUnits": int(sum([item["currentStock"] for item in inventory_forecast]))
        },
        "trendLine": {
            "labels": labels,
            "revenue": trend_line,
            "count": trend_line_sales
        },
        "heatmap": {
            "data": heatmap,
            "days": ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
            "hours": list(range(24))
        },
        "inventoryForecast": inventory_forecast,
        "criticalStocks": critical_stocks,
        "debtors": {
            "summary": {
                "count": int(debtors_data.get("count", 0) or 0),
                "totalDebt": round(float(debtors_data.get("totalDebt", 0) or 0), 2),
            },
            "items": [
                {
                    "id": row[0],
                    "name": row[1],
                    "phone": row[2],
                    "creditLimit": row[3],
                    "balance": float(row[4] or 0),
                }
                for row in debtors_data.get("items", [])
            ],
        }
    }), 200

@metrics_api.route('/never-sold', methods=['GET'])
@require_auth
def never_sold_products():
    """
    Retorna productos que nunca han sido vendidos.
    Útil para identificar productos que podrían ser obsoletos o no atractivos.
    """
    with db._cursor() as cur:  # ← _cursor para SELECTs simples
        cur.execute("""
            SELECT id, name, barrs_code, quantity, price FROM items
            WHERE status = 1 AND id NOT IN (
                SELECT DISTINCT item_id FROM details
            )
            ORDER BY quantity DESC
        """)
        products = [
            {"id": r[0], "name": r[1], "sku": r[2], "stock": r[3], "price": r[4]}
            for r in cur.fetchall()
        ]
    
    return jsonify({"products": products}), 200