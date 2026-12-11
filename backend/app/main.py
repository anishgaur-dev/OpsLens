
import ipaddress
import json
import socket
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl, field_validator


app = FastAPI(
    title="OpsLens API",
    description="Backend API for the OpsLens monitoring platform",
    version="1.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Local JSON storage
DATA_FOLDER = Path(__file__).resolve().parent.parent / "data"
MONITORS_FILE = DATA_FOLDER / "monitors.json"
HISTORY_FILE = DATA_FOLDER / "history.json"
INCIDENTS_FILE = DATA_FOLDER / "incidents.json"

# OpsLens checks websites every 60 seconds
MONITOR_INTERVAL_SECONDS = 60


class WebsiteCheckRequest(BaseModel):
    url: HttpUrl

    @field_validator("url")
    @classmethod
    def validate_url(cls, value):
        if value.scheme not in ("http", "https"):
            raise ValueError("Only HTTP and HTTPS URLs are supported")
        return value


def ensure_data_files():
    DATA_FOLDER.mkdir(parents=True, exist_ok=True)

    if not MONITORS_FILE.exists():
        MONITORS_FILE.write_text("[]", encoding="utf-8")

    if not HISTORY_FILE.exists():
        HISTORY_FILE.write_text("{}", encoding="utf-8")

    if not INCIDENTS_FILE.exists():
        INCIDENTS_FILE.write_text("[]", encoding="utf-8")


def load_json_file(file_path, default_value):
    ensure_data_files()

    try:
        return json.loads(file_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return default_value


def save_json_file(file_path, data):
    ensure_data_files()

    file_path.write_text(
        json.dumps(data, indent=4),
        encoding="utf-8",
    )


def load_monitors():
    return load_json_file(MONITORS_FILE, [])


def save_monitors(monitors):
    save_json_file(MONITORS_FILE, monitors)


def load_history():
    return load_json_file(HISTORY_FILE, {})


def save_history(history):
    save_json_file(HISTORY_FILE, history)


def load_incidents():
    return load_json_file(INCIDENTS_FILE, [])


def save_incidents(incidents):
    save_json_file(INCIDENTS_FILE, incidents)


def calculate_monitor_stats(monitor_id: str):
    """
    Calculate uptime statistics from saved history.

    Downtime is estimated using the monitoring interval.
    """
    history = load_history()
    checks = history.get(monitor_id, [])

    total_checks = len(checks)

    successful_checks = sum(
        1 for check in checks
        if check.get("status") == "up"
    )

    failed_checks = sum(
        1 for check in checks
        if check.get("status") == "down"
    )

    if total_checks > 0:
        uptime_percentage = round(
            (successful_checks / total_checks) * 100,
            2,
        )
    else:
        uptime_percentage = 0.0

    estimated_downtime_seconds = (
        failed_checks * MONITOR_INTERVAL_SECONDS
    )

    estimated_downtime_minutes = round(
        estimated_downtime_seconds / 60,
        2,
    )

    return {
        "uptime_percentage": uptime_percentage,
        "total_checks": total_checks,
        "successful_checks": successful_checks,
        "failed_checks": failed_checks,
        "estimated_downtime_minutes": estimated_downtime_minutes,
    }


def update_incident_status(monitor_id: str, monitor_url: str, result: dict):
    """
    Create an incident when a website goes down.
    Resolve the active incident when the website recovers.
    """
    incidents = load_incidents()

    active_incident = next(
        (
            incident
            for incident in incidents
            if incident["monitor_id"] == monitor_id
            and incident["status"] == "active"
        ),
        None,
    )

    checked_at = result["checked_at"]

    if result["status"] == "down":
        # Avoid creating duplicate incidents for repeated failures.
        if active_incident is None:
            new_incident = {
                "id": str(uuid4()),
                "monitor_id": monitor_id,
                "url": monitor_url,
                "title": "Website is unavailable",
                "status": "active",
                "started_at": checked_at,
                "resolved_at": None,
                "duration_seconds": None,
                "last_updated": checked_at,
            }

            incidents.insert(0, new_incident)
            save_incidents(incidents)

            return new_incident

        active_incident["last_updated"] = checked_at
        save_incidents(incidents)

        return active_incident

    # Website is up: resolve any active incident.
    if active_incident is not None:
        active_incident["status"] = "resolved"
        active_incident["resolved_at"] = checked_at
        active_incident["last_updated"] = checked_at

        try:
            started = datetime.fromisoformat(
                active_incident["started_at"]
            )
            resolved = datetime.fromisoformat(checked_at)

            duration = (resolved - started).total_seconds()

            active_incident["duration_seconds"] = max(
                0,
                round(duration),
            )
        except (ValueError, TypeError):
            active_incident["duration_seconds"] = None

        active_incident["title"] = "Website recovered"

        save_incidents(incidents)

        return active_incident

    return None


def validate_public_hostname(hostname: str):
    try:
        addresses = socket.getaddrinfo(
            hostname,
            None,
            type=socket.SOCK_STREAM,
        )
    except socket.gaierror:
        raise HTTPException(
            status_code=400,
            detail="Website hostname could not be resolved",
        )

    for address in addresses:
        ip_address = ipaddress.ip_address(address[4][0])

        if not ip_address.is_global:
            raise HTTPException(
                status_code=400,
                detail="Private or local addresses cannot be monitored",
            )


async def perform_website_check(website_url: str):
    parsed_url = urlparse(website_url)
    hostname = parsed_url.hostname

    if not hostname:
        raise HTTPException(
            status_code=400,
            detail="Invalid website hostname",
        )

    validate_public_hostname(hostname)

    start_time = time.perf_counter()

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            follow_redirects=True,
        ) as client:
            response = await client.get(
                website_url,
                headers={"User-Agent": "OpsLens-Monitor/1.0"},
            )

        response_time = round(
            (time.perf_counter() - start_time) * 1000,
            2,
        )

        return {
            "url": website_url,
            "status": "up" if response.status_code < 400 else "down",
            "status_code": response.status_code,
            "response_time_ms": response_time,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }

    except httpx.TimeoutException:
        return {
            "url": website_url,
            "status": "down",
            "status_code": None,
            "response_time_ms": 10000,
            "error": "Request timed out",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }

    except httpx.RequestError:
        return {
            "url": website_url,
            "status": "down",
            "status_code": None,
            "response_time_ms": round(
                (time.perf_counter() - start_time) * 1000,
                2,
            ),
            "error": "Website could not be reached",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }


def record_history(monitor_id: str, result: dict):
    history = load_history()

    if monitor_id not in history:
        history[monitor_id] = []

    history[monitor_id].append({
        "status": result["status"],
        "status_code": result["status_code"],
        "response_time_ms": result["response_time_ms"],
        "checked_at": result["checked_at"],
    })

    # Keep the most recent 100 checks per website.
    history[monitor_id] = history[monitor_id][-100:]

    save_history(history)


@app.get("/")
def root():
    return {
        "message": "Welcome to OpsLens API",
        "status": "running",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": "OpsLens API",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/monitors/check")
async def check_website(request: WebsiteCheckRequest):
    return await perform_website_check(str(request.url))


@app.get("/api/monitors")
def get_monitors():
    monitors = load_monitors()
    monitors_with_stats = []

    for monitor in monitors:
        monitor_data = monitor.copy()
        stats = calculate_monitor_stats(monitor["id"])
        monitor_data.update(stats)
        monitors_with_stats.append(monitor_data)

    return monitors_with_stats


@app.post("/api/monitors/save")
def save_monitor(request: WebsiteCheckRequest):
    website_url = str(request.url).rstrip("/")
    monitors = load_monitors()

    for monitor in monitors:
        if monitor["url"].rstrip("/") == website_url:
            raise HTTPException(
                status_code=409,
                detail="This website is already saved",
            )

    new_monitor = {
        "id": str(uuid4()),
        "url": website_url,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "last_status": "unknown",
        "last_response_time_ms": None,
        "last_checked": None,
    }

    monitors.append(new_monitor)
    save_monitors(monitors)

    return {
        "message": "Monitor saved successfully",
        "monitor": new_monitor,
    }


@app.post("/api/monitors/{monitor_id}/check")
async def check_saved_monitor(monitor_id: str):
    monitors = load_monitors()

    monitor = next(
        (item for item in monitors if item["id"] == monitor_id),
        None,
    )

    if monitor is None:
        raise HTTPException(
            status_code=404,
            detail="Monitor not found",
        )

    result = await perform_website_check(monitor["url"])

    monitor["last_status"] = result["status"]
    monitor["last_response_time_ms"] = result["response_time_ms"]
    monitor["last_checked"] = result["checked_at"]

    save_monitors(monitors)

    # Save check history.
    record_history(monitor_id, result)

    # Create or resolve incidents.
    incident = update_incident_status(
        monitor_id,
        monitor["url"],
        result,
    )

    stats = calculate_monitor_stats(monitor_id)

    return {
        "monitor": monitor,
        "result": result,
        "stats": stats,
        "incident": incident,
    }


@app.get("/api/monitors/{monitor_id}/stats")
def get_monitor_stats(monitor_id: str):
    monitors = load_monitors()

    monitor_exists = any(
        item["id"] == monitor_id
        for item in monitors
    )

    if not monitor_exists:
        raise HTTPException(
            status_code=404,
            detail="Monitor not found",
        )

    return calculate_monitor_stats(monitor_id)


@app.get("/api/monitors/{monitor_id}/history")
def get_monitor_history(monitor_id: str):
    monitors = load_monitors()

    monitor_exists = any(
        item["id"] == monitor_id
        for item in monitors
    )

    if not monitor_exists:
        raise HTTPException(
            status_code=404,
            detail="Monitor not found",
        )

    history = load_history()

    return history.get(monitor_id, [])


@app.get("/api/monitors/{monitor_id}/incidents")
def get_monitor_incidents(monitor_id: str):
    monitors = load_monitors()

    monitor_exists = any(
        item["id"] == monitor_id
        for item in monitors
    )

    if not monitor_exists:
        raise HTTPException(
            status_code=404,
            detail="Monitor not found",
        )

    incidents = load_incidents()

    return [
        incident
        for incident in incidents
        if incident["monitor_id"] == monitor_id
    ]


@app.get("/api/incidents")
def get_incidents(status: str | None = None):
    incidents = load_incidents()

    if status:
        normalized_status = status.lower()

        if normalized_status not in ("active", "resolved"):
            raise HTTPException(
                status_code=400,
                detail="Status must be active or resolved",
            )

        incidents = [
            incident
            for incident in incidents
            if incident["status"] == normalized_status
        ]

    return incidents


@app.get("/api/incidents/stats")
def get_incident_stats():
    incidents = load_incidents()

    active_incidents = sum(
        1 for incident in incidents
        if incident["status"] == "active"
    )

    resolved_incidents = sum(
        1 for incident in incidents
        if incident["status"] == "resolved"
    )

    return {
        "total_incidents": len(incidents),
        "active_incidents": active_incidents,
        "resolved_incidents": resolved_incidents,
    }


@app.delete("/api/monitors/{monitor_id}")
def delete_monitor(monitor_id: str):
    monitors = load_monitors()

    updated_monitors = [
        monitor
        for monitor in monitors
        if monitor["id"] != monitor_id
    ]

    if len(updated_monitors) == len(monitors):
        raise HTTPException(
            status_code=404,
            detail="Monitor not found",
        )

    save_monitors(updated_monitors)

    # Remove this website's history.
    history = load_history()
    history.pop(monitor_id, None)
    save_history(history)

    # Remove this website's incidents.
    incidents = load_incidents()

    updated_incidents = [
        incident
        for incident in incidents
        if incident["monitor_id"] != monitor_id
    ]

    save_incidents(updated_incidents)

    return {
        "message": "Monitor, history, and incidents deleted successfully",
    }
