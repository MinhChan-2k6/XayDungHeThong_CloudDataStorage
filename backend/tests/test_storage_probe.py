import io
import pytest
from app.utils import storage_probe
from app.services import garage_service


def test_compose_health_checks_garage_when_enabled(app, client, monkeypatch):
    app.config["CHECK_GARAGE_HEALTH"] = True
    calls = []
    monkeypatch.setattr(storage_probe, "check_bucket", lambda: calls.append("check"))
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert calls == ["check"]

    def not_ready():
        raise RuntimeError("S3 not available")

    monkeypatch.setattr(storage_probe, "check_bucket", not_ready)
    res = client.get("/api/v1/health")
    assert res.status_code == 503
    assert res.json["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_storage_probe_roundtrip_cleans_only_probe(app, monkeypatch):
    objects = {"existing/file": b"do not delete"}
    monkeypatch.setattr(garage_service, "upload", lambda k, stream, mime: objects.update({k: stream.read()}))
    monkeypatch.setattr(garage_service, "stream_object", lambda k: io.BytesIO(objects[k]))
    monkeypatch.setattr(garage_service, "delete", lambda k: objects.pop(k, None))
    with app.app_context():
        storage_probe.roundtrip()
    assert objects == {"existing/file": b"do not delete"}
