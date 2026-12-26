"""Tests de autorización de la API de métricas (`core/api/metrics_api.py`)."""
from miscellaneous import PERMS

METRICS = "/api/metrics"


def test_metrics_sin_sesion_devuelve_401(anon_client):
    assert anon_client.get(METRICS).status_code == 401


def test_metrics_sin_permiso_devuelve_403(vendor_client, monkeypatch):
    monkeypatch.setattr("core.services.permissions_service.has_permission", lambda *a, **k: False)

    r = vendor_client.get(METRICS)

    assert r.status_code == 403
    assert r.get_json()["error"] == "Permiso denegado"


def test_metrics_exige_el_permiso_metrics_view(vendor_client, monkeypatch):
    consultados = []

    def has_permission(role, permission):
        consultados.append(permission)
        return permission == PERMS.METRICS_VIEW

    monkeypatch.setattr("core.services.permissions_service.has_permission", has_permission)

    r = vendor_client.get(METRICS)

    assert r.status_code == 200
    assert PERMS.METRICS_VIEW in consultados


def test_metrics_con_permiso_devuelve_metricas(client):
    r = client.get(METRICS, query_string={"period": 7})

    assert r.status_code == 200
    body = r.get_json()
    assert {"kpis", "salesOverTime", "inventoryForecast", "criticalStocks"} <= set(body)
