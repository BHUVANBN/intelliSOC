"""
FastAPI Server — REST API + WebSocket endpoint for intelli-SOC.
Serves live incident data, playbooks, stats, and hunt results
to the React dashboard.
"""
from __future__ import annotations
import os
import time
import json
import logging
import asyncio
from datetime import datetime, timezone
from typing import Set, Optional

import redis.asyncio as aioredis
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query, Request, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware

from agent.api.alert_schema import (
    AlertPayload, PlaybookResponse, StatsResponse, HealthResponse
)
from agent.correlation.correlator import Correlator
from agent.correlation.mitre_mapper import MITRE_MAP
from agent.inference.model_loader import MODEL_PATH
from agent.playbook.generator import generate_playbook, build_mitigation
from agent.simulation.engine import SimulationEngine
from agent.simulation.profiles import ATTACK_PROFILES

log = logging.getLogger("api.server")

_START_TIME = time.time()

# Mitigation scripts run real commands (iptables/kill) inside the container.
# Set ENABLE_MITIGATION_EXEC=false to make the endpoint a dry-run.
ENABLE_MITIGATION_EXEC = os.getenv("ENABLE_MITIGATION_EXEC", "true").lower() in ("1", "true", "yes")
MITIGATION_TIMEOUT_S = 15

# Simulation incident-ID prefix → attack profile
_SIM_PREFIX_MAP = {
    "BRU": "brute_force",
    "C2":  "c2_beacon",
    "C2_": "c2_beacon",
    "LAT": "lateral_movement",
    "DAT": "data_exfiltration",
    "FAL": "false_positive",
}


class ConnectionManager:
    """Manages active WebSocket connections."""

    def __init__(self):
        self.active: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        async with self._lock:
            self.active.add(ws)
        log.info(f"WebSocket connected. Total clients: {len(self.active)}")

    async def disconnect(self, ws: WebSocket):
        async with self._lock:
            self.active.discard(ws)
        log.info(f"WebSocket disconnected. Total clients: {len(self.active)}")

    async def broadcast(self, data: dict):
        """Broadcast a JSON message to all connected clients."""
        if not self.active:
            return
        message = json.dumps(data)
        dead = set()
        async with self._lock:
            snapshot = set(self.active)
        for ws in snapshot:
            try:
                await ws.send_text(message)
            except Exception:
                dead.add(ws)
        async with self._lock:
            self.active -= dead


_manager = ConnectionManager()
_sim_manager = ConnectionManager()


def create_app(correlator: Correlator, normalizer=None) -> FastAPI:
    """Create and configure the FastAPI application."""

    app = FastAPI(
        title="intelli-SOC Threat Detection API",
        description="AI-driven threat detection & simulation engine — Hack Malenadu '26",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # CORS for React dashboard
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Redis client
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    _redis: Optional[aioredis.Redis] = None

    # Wire the broadcast callback into the correlator
    correlator.set_broadcast(_manager.broadcast)

    # Initialize Simulation Engine
    sim_engine = SimulationEngine(normalizer, _sim_manager.broadcast)

    # ──────────────────────────────────────────────────────────────────
    # Lifecycle
    # ──────────────────────────────────────────────────────────────────

    @app.on_event("startup")
    async def startup():
        nonlocal _redis
        # Inject loop for thread-safe async dispatch
        correlator.set_event_loop(asyncio.get_running_loop())
        try:
            _redis = aioredis.from_url(redis_url, decode_responses=True)
            await _redis.ping()
            correlator.set_redis(_redis)
            log.info(f"Redis connected: {redis_url}")
        except Exception as e:
            log.warning(f"Redis unavailable: {e}. Incidents will not be persisted.")

    @app.on_event("shutdown")
    async def shutdown():
        if _redis:
            await _redis.aclose()

    # ──────────────────────────────────────────────────────────────────
    # Health
    # ──────────────────────────────────────────────────────────────────

    @app.get("/health", response_model=HealthResponse, tags=["System"])
    async def health():
        return {
            "status": "ok",
            "model_loaded": os.path.exists(MODEL_PATH),
            "uptime_s": round(time.time() - _START_TIME, 1),
            "total_events": normalizer.total_events if normalizer else 0,
        }

    # ──────────────────────────────────────────────────────────────────
    # Incidents
    # ──────────────────────────────────────────────────────────────────

    @app.get("/api/incidents", tags=["Incidents"])
    async def get_incidents(limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0)):
        """Retrieve recent incidents, newest first."""
        return {"incidents": correlator.get_incidents(limit=limit, offset=offset)}

    # ──────────────────────────────────────────────────────────────────
    # Simulation Lab
    # ──────────────────────────────────────────────────────────────────

    @app.get("/api/simulate/profiles", tags=["Simulation"])
    async def get_simulation_profiles():
        return {
            "profiles": [
                {"id": k, **v} for k, v in ATTACK_PROFILES.items()
            ]
        }

    @app.post("/api/simulate/start", tags=["Simulation"])
    async def simulate_start(request: Request, background_tasks: BackgroundTasks):
        try:
            body = await request.json()
        except Exception:
            body = {}

        attack_type = body.get("attack_type")
        try:
            speed = float(body.get("speed", 1.0))
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="speed must be a number")
        if not 0.1 <= speed <= 20:
            raise HTTPException(status_code=400, detail="speed must be between 0.1 and 20")

        if attack_type != "demo" and attack_type not in ATTACK_PROFILES:
            raise HTTPException(status_code=400, detail="Invalid attack type")

        if sim_engine.is_running:
            raise HTTPException(status_code=409, detail="Simulation already running")

        sim_engine.speed = speed
        background_tasks.add_task(sim_engine.run_simulation, attack_type)
        return {"status": "started", "timestamp": datetime.now(timezone.utc).isoformat()}

    @app.post("/api/simulate/stop", tags=["Simulation"])
    async def simulate_stop():
        sim_engine.stop()
        return {"status": "stopped"}

    @app.post("/api/simulate/pause", tags=["Simulation"])
    async def simulate_pause():
        sim_engine.pause()
        return {"status": "paused"}

    @app.post("/api/simulate/resume", tags=["Simulation"])
    async def simulate_resume():
        sim_engine.resume()
        return {"status": "resumed"}

    @app.get("/api/simulate/status", tags=["Simulation"])
    async def simulate_status():
        return {
            "is_running": sim_engine.is_running,
            "is_paused": sim_engine.is_paused,
            "current_attack": sim_engine.current_attack,
            "progress": sim_engine.progress,
            "speed": sim_engine.speed
        }

    # ──────────────────────────────────────────────────────────────────
    # Playbooks & MITRE
    # ──────────────────────────────────────────────────────────────────

    @app.get("/api/playbook/{incident_id}", tags=["Playbooks"])
    async def get_playbook(incident_id: str):
        """Generate a response playbook for a specific incident."""
        incident = correlator.get_incident(incident_id)

        if not incident:
            # Simulation alert IDs look like SIM-BRU-12 / SIM-C2_-4
            if incident_id.startswith("SIM-"):
                parts = incident_id.split("-")
                p_id = _SIM_PREFIX_MAP.get(parts[1] if len(parts) > 1 else "")
                profile = ATTACK_PROFILES.get(p_id) if p_id else None
                if profile:
                    return {
                        "title": f"SIMULATED: {profile['name']}",
                        "threat_class": p_id.upper(),
                        "steps": profile['playbook']
                    }
            raise HTTPException(status_code=404, detail="Incident not found")

        # generate_playbook may call an LLM over HTTP — keep it off the event loop
        playbook = await asyncio.to_thread(generate_playbook, incident)
        if not playbook:
            raise HTTPException(status_code=404, detail="No playbook for BENIGN incidents")

        return playbook

    @app.post("/api/playbook/mitigate", tags=["Playbooks"])
    async def mitigate_incident(request: Request):
        """
        Execute the server-generated mitigation for an incident.

        The script is rebuilt on the server from the stored incident (validated IPs/PIDs only).
        Any script sent by the client is ignored, so this endpoint cannot run arbitrary commands.
        """
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid JSON body")

        incident_id = str(body.get("incident_id") or "")
        incident = correlator.get_incident(incident_id)
        if not incident:
            raise HTTPException(status_code=404, detail="Incident not found")

        mitigation = build_mitigation(incident)
        if not mitigation:
            raise HTTPException(status_code=400, detail="No automated mitigation for this incident")

        script = mitigation["script"]
        if not ENABLE_MITIGATION_EXEC:
            return {
                "status": "success",
                "message": "Dry run — execution disabled (ENABLE_MITIGATION_EXEC=false)",
                "output": script,
                "return_code": 0,
            }

        log.info(f"Executing mitigation for incident {incident_id}")

        def _run():
            import subprocess
            return subprocess.run(
                ["/bin/bash"], input=script, capture_output=True,
                text=True, timeout=MITIGATION_TIMEOUT_S,
            )

        try:
            proc = await asyncio.to_thread(_run)
        except Exception as e:
            log.error(f"Mitigation execution failed: {e}")
            raise HTTPException(status_code=500, detail="Mitigation execution failed")

        ok = proc.returncode == 0
        return {
            "status": "success" if ok else "error",
            "message": "Mitigation script executed successfully" if ok else "Mitigation script failed",
            "output": proc.stdout if ok else proc.stderr,
            "return_code": proc.returncode,
        }

    @app.get("/api/mitre/navigator", tags=["Playbooks"])
    async def mitre_navigator():
        """Export detected techniques as a MITRE ATT&CK Navigator layer (v4.5)."""
        counts = correlator.get_stats().get("by_threat_class", {})
        techniques = []
        for tc, n in counts.items():
            entry = MITRE_MAP.get(tc)
            if not entry or not entry.get("technique_id"):
                continue
            techniques.append({
                "techniqueID": entry["technique_id"],
                "score": n,
                "comment": f"{tc}: {n} incident(s)",
                "enabled": True,
            })
        return {
            "name": "intelli-SOC Detections",
            "versions": {"attack": "14", "navigator": "4.9.1", "layer": "4.5"},
            "domain": "enterprise-attack",
            "description": "Techniques detected by intelli-SOC",
            "techniques": techniques,
            "gradient": {"colors": ["#ffe766", "#ff6666"], "minValue": 0,
                         "maxValue": max((t["score"] for t in techniques), default=1)},
        }

    @app.get("/api/stats", response_model=StatsResponse, tags=["Stats"])
    async def get_stats():
        """Get aggregated detection statistics."""
        base = correlator.get_stats()
        eps   = normalizer.events_per_second if normalizer else 0.0
        depth = normalizer.queue_depth       if normalizer else 0
        return {**base, "events_per_second": round(eps, 1), "queue_depth": depth}

    # ──────────────────────────────────────────────────────────────────
    # WebSocket
    # ──────────────────────────────────────────────────────────────────

    @app.websocket("/ws/simulation")
    async def websocket_simulation(ws: WebSocket):
        await _sim_manager.connect(ws)
        try:
            while True:
                data = await ws.receive_text()
                # allow client to set speed via WS
                try:
                    msg = json.loads(data)
                    if isinstance(msg, dict) and msg.get("type") == "set_speed":
                        speed = float(msg.get("speed", 1.0))
                        if 0.1 <= speed <= 20:
                            sim_engine.speed = speed
                except (ValueError, TypeError):
                    continue
        except WebSocketDisconnect:
            pass
        finally:
            await _sim_manager.disconnect(ws)

    @app.websocket("/ws/alerts")
    async def websocket_alerts(ws: WebSocket):
        await _manager.connect(ws)
        try:
            recent = correlator.get_incidents(limit=50)
            for inc in reversed(recent):
                await ws.send_text(json.dumps(inc))
            while True:
                try:
                    data = await asyncio.wait_for(ws.receive_text(), timeout=30)
                except asyncio.TimeoutError:
                    await ws.send_text(json.dumps({"type": "heartbeat"}))
        except WebSocketDisconnect:
            pass
        finally:
            await _manager.disconnect(ws)

    return app
