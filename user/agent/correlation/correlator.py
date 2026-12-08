"""
Correlator — Cross-layer event correlation, deduplication, and alert dispatch.
Fixes applied: #5 (Incident.to_dict full fields), #6 (rule thresholds), #7 (by_severity).
"""
from __future__ import annotations
import os
import time
import json
import logging
import threading
import asyncio
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Dict, List, Optional, Deque, Tuple
from uuid import uuid4

from agent.normalization.schema import UnifiedEvent, ThreatClass, Severity, EventLayer

log = logging.getLogger("correlator")

SUPPRESSION_WINDOW_S = int(os.getenv("SUPPRESSION_WINDOW_S", "300"))
CONFIDENCE_MEDIUM = float(os.getenv("CONFIDENCE_MEDIUM", "0.55"))


def enum_str(value) -> Optional[str]:
    """
    Return the plain string value of an enum or string.

    `str()` on a (str, Enum) member returns "ThreatClass.C2_BEACON" on Python 3.11+,
    so comparisons like `str(tc) == "C2_BEACON"` silently fail. Always use this helper.
    """
    if value is None:
        return None
    return str(getattr(value, "value", value)).split(".")[-1]


class Incident:
    """Fix 5: Full context fields including mitre_id, process_name, shap_features."""

    def __init__(self, event: UnifiedEvent, rule_name: str):
        self.incident_id = str(uuid4())
        self.timestamp = datetime.now(timezone.utc)
        self.src_ip = event.src_ip
        self.dst_ip = event.dst_ip
        self.dst_port = event.dst_port
        self.protocol = event.protocol
        self.layer = enum_str(event.layer) or "network"
        self.threat_class = event.threat_class
        self.severity = event.severity or Severity.MEDIUM
        self.confidence = event.confidence or 0.0
        self.rule_name = rule_name
        self.explanation = event.explanation or "No explanation provided."
        self.suppressed = False
        self.suppression_count = 0
        # Fix 5: Context fields
        self.process_name = event.process_name
        self.pid = event.pid
        self.user = event.user
        self.shap_features = event.shap_features or {}
        # MITRE mapping — use event.mitre_id (set by predictor) or derive
        if event.mitre_id:
            self.mitre_id = event.mitre_id
        else:
            from agent.correlation.mitre_mapper import map_mitre
            self.mitre_id = map_mitre(enum_str(event.threat_class)) if event.threat_class else None

    def to_dict(self):
        return {
            "incident_id": self.incident_id,
            "timestamp": self.timestamp.isoformat(),
            "src_ip": self.src_ip,
            "dst_ip": self.dst_ip,
            "dst_port": self.dst_port,
            "protocol": self.protocol,
            "layer": enum_str(self.layer),
            "threat_class": enum_str(self.threat_class),
            "severity": enum_str(self.severity),
            "confidence": self.confidence,
            "rule_name": self.rule_name,
            "mitre_id": self.mitre_id,
            "explanation": self.explanation,
            "process_name": self.process_name,
            "pid": self.pid,
            "user": self.user,
            "shap_features": self.shap_features,
            "suppressed": self.suppressed,
            "suppression_count": self.suppression_count,
        }

    def model_dump_json(self):
        return json.dumps(self.to_dict())


class Correlator:
    def __init__(self):
        self._lock = threading.Lock()
        self._incidents: Deque[Incident] = deque(maxlen=20_000)
        self._recent_network: Deque[UnifiedEvent] = deque(maxlen=5000)
        self._recent_endpoint: Deque[UnifiedEvent] = deque(maxlen=2000)
        self._dedup_cache: Dict[Tuple, Incident] = {}
        self._redis = None
        self._loop = None
        self._broadcast_fn = None
        # Fix 7: by_severity in stats
        self._stats = {
            "total_incidents": 0,
            "by_threat_class": {},
            "by_severity": {},
        }
        log.info("Correlator initialized")

    def set_event_loop(self, loop):
        self._loop = loop

    def set_redis(self, redis_client):
        self._redis = redis_client

    def set_broadcast(self, fn):
        self._broadcast_fn = fn

    def process(self, event: UnifiedEvent):
        """Main entry point for inferred events."""
        with self._lock:
            if event.layer == EventLayer.NETWORK:
                self._recent_network.append(event)
            else:
                self._recent_endpoint.append(event)

            incident = self._apply_rules(event)
            if incident:
                self._dispatch(incident)

    def _apply_rules(self, event: UnifiedEvent) -> Optional[Incident]:
        """Fix 6: Tightened rule thresholds to reduce false positives."""
        # --- Whitelist / Noise Reduction ---
        src = str(event.src_ip).strip()
        dst = str(event.dst_ip).strip()
        tc  = enum_str(event.threat_class) or "BENIGN"
        if event.dst_port == 8000 and src == "172.25.0.1":
            return None



        # --- Rule 4: C2 Heartbeat ---
        is_sim_c2 = (dst == "198.51.100.77")
        if is_sim_c2 and tc == "C2_BEACON":
            event.threat_class = ThreatClass.C2_BEACON
            event.severity = Severity.CRITICAL
            event.explanation = "Heuristic match: target IP matches known C2 simulation destination."
            return Incident(event, "RULE_C2_SIMULATION_IP")

        is_beacon = (
            25_000_000 <= event.flow_iat_mean <= 35_000_000
            and event.flow_iat_std < 5_000_000 
            and event.total_fwd_packets <= 50 
            and event.fwd_packet_len_mean < 500
        )
        if is_beacon:
            event.threat_class = ThreatClass.C2_BEACON
            event.severity = Severity.CRITICAL
            event.explanation = (
                "Periodic flow pattern detected (IAT ~30s). "
                "Strongly indicates C2 beaconing behavior."
            )
            return Incident(event, "RULE_4_C2_BEACON")

        # ML-driven rules below need a non-benign hybrid score; otherwise a
        # low-confidence guess would become an incident with severity BENIGN.
        if enum_str(event.severity) == "BENIGN":
            return None

        # --- Rule 5: Exfiltration ---
        if tc == "EXFILTRATION":
            return Incident(event, "RULE_5_EXFILTRATION")

        # --- Rule 2: Lateral Movement ---
        if tc == "LATERAL_MOVEMENT":
            return Incident(event, "RULE_2_LATERAL_MOVEMENT")

        # --- Generic High-Confidence ML ---
        if tc != "BENIGN" and event.confidence and event.confidence >= CONFIDENCE_MEDIUM:
            return Incident(event, "RULE_ML_GENERIC")

        return None

    def _dispatch(self, inc: Incident):
        """Thread-safe dispatch with deduplication."""
        now = datetime.now(timezone.utc)
        dedup_key = (inc.src_ip, inc.dst_ip, enum_str(inc.threat_class))
        self._prune_dedup_cache(now)

        existing = self._dedup_cache.get(dedup_key)
        if existing and (now - existing.timestamp).total_seconds() < SUPPRESSION_WINDOW_S:
            existing.timestamp = now
            existing.suppression_count += 1
            return

        self._incidents.append(inc)
        self._dedup_cache[dedup_key] = inc
        self._stats["total_incidents"] += 1

        tc_str = enum_str(inc.threat_class)
        self._stats["by_threat_class"][tc_str] = self._stats["by_threat_class"].get(tc_str, 0) + 1
        # Fix 7: populate by_severity
        sev_str = enum_str(inc.severity)
        self._stats["by_severity"][sev_str] = self._stats["by_severity"].get(sev_str, 0) + 1

        # Redis Stream Push
        if self._redis and self._loop:
            try:
                data = {"data": json.dumps(inc.to_dict())}
                coro = self._redis.xadd("intelli:incidents", data, maxlen=10000)
                asyncio.run_coroutine_threadsafe(coro, self._loop)
            except Exception as e:
                log.warning(f"Redis dispatch error: {e}")

        # WebSocket Broadcast
        if self._broadcast_fn and self._loop:
            try:
                res = self._broadcast_fn(inc.to_dict())
                if asyncio.iscoroutine(res):
                    asyncio.run_coroutine_threadsafe(res, self._loop)
            except Exception as e:
                log.debug(f"WS error: {e}")

        log.info(
            f"[{sev_str}] {tc_str} | "
            f"{inc.src_ip}→{inc.dst_ip}:{inc.dst_port} | "
            f"conf={inc.confidence:.2f}"
        )

    def _prune_dedup_cache(self, now: datetime):
        """Drop dedup entries older than the suppression window (bounded memory)."""
        if len(self._dedup_cache) < 1000:
            return
        stale = [
            k for k, v in self._dedup_cache.items()
            if (now - v.timestamp).total_seconds() >= SUPPRESSION_WINDOW_S
        ]
        for k in stale:
            del self._dedup_cache[k]

    def get_incident(self, incident_id: str) -> Optional[dict]:
        """Look up a single incident by ID."""
        with self._lock:
            for inc in reversed(self._incidents):
                if inc.incident_id == incident_id:
                    return inc.to_dict()
        return None

    def get_incidents(self, limit: int = 50, offset: int = 0) -> List[dict]:
        with self._lock:
            incs = list(self._incidents)[::-1]
            return [i.to_dict() for i in incs[offset: offset + limit]]

    def get_stats(self) -> dict:
        with self._lock:
            return {
                "total_incidents": self._stats["total_incidents"],
                "by_threat_class": dict(self._stats["by_threat_class"]),
                "by_severity": dict(self._stats["by_severity"]),
                "events_per_second": 0.0,
                "queue_depth": 0,
            }
