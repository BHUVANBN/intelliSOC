"""
Model Loader — Loads the trained XGBoost model, scaler, and feature list.
Handles graceful fallback to a rule-based heuristic when model files are absent.
"""
from __future__ import annotations
import os
import json
import logging
from typing import Optional, List, Tuple

log = logging.getLogger("model_loader")

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
MODEL_PATH   = os.path.join(MODEL_DIR, "model.pkl")
SCALER_PATH  = os.path.join(MODEL_DIR, "scaler.pkl")
FEATURES_PATH = os.path.join(MODEL_DIR, "feature_list.json")

# Label mapping (must match ml_training/preprocess.py)
LABEL_MAP = {
    0: "BENIGN",
    1: "BRUTE_FORCE",
    2: "LATERAL_MOVEMENT",
    3: "EXFILTRATION",
    4: "C2_BEACON",
}


ENDPOINT_FEATURES = (
    "pid", "parent_pid", "uid",
    "is_root", "is_orphaned",
    "has_net", "cmd_len",
    "file_count", "discovery_score",
)


class ModelLoader:
    """Loads and holds trained ML models for different layers."""

    def __init__(self):
        self.net_model   = None
        self.net_scaler  = None
        self.net_features: List[str] = []
        
        self.ep_model    = None
        self.ep_scaler   = None
        self.ep_features: List[str] = []
        
        self._load_network()
        self._load_endpoint()

    def _load_network(self):
        try:
            import joblib
            path = os.path.join(MODEL_DIR, "model.pkl")
            s_path = os.path.join(MODEL_DIR, "scaler.pkl")
            f_path = os.path.join(MODEL_DIR, "feature_list.json")
            
            if os.path.exists(path) and os.path.exists(s_path) and os.path.exists(f_path):
                self.net_model = joblib.load(path)
                self.net_scaler = joblib.load(s_path)
                with open(f_path) as f:
                    self.net_features = json.load(f)
                log.info(f"✔ Network model loaded ({len(self.net_features)} feats)")
            else:
                log.info("Network model not found — network layer runs in heuristic mode")
        except Exception as e:
            self.net_model = self.net_scaler = None
            self.net_features = []
            log.warning(f"Network model load failed: {e}")

    def _load_endpoint(self):
        # Accept both the export name (endpoint_model.pkl) and the name
        # train_endpoint.py writes (endpoint_classifier.joblib).
        candidates = [
            ("endpoint_model.pkl", "endpoint_scaler.pkl"),
            ("endpoint_classifier.joblib", "endpoint_scaler.joblib"),
        ]
        try:
            import joblib
            for model_name, scaler_name in candidates:
                path = os.path.join(MODEL_DIR, model_name)
                s_path = os.path.join(MODEL_DIR, scaler_name)
                if os.path.exists(path) and os.path.exists(s_path):
                    self.ep_model = joblib.load(path)
                    self.ep_scaler = joblib.load(s_path)
                    # Order must match ml_training/train_endpoint.py FEATURES
                    self.ep_features = list(ENDPOINT_FEATURES)
                    log.info(f"✔ Endpoint model loaded from {model_name} ({len(self.ep_features)} feats)")
                    return
            log.info("Endpoint model not found — endpoint layer runs in heuristic mode")
        except Exception as e:
            self.ep_model = self.ep_scaler = None
            self.ep_features = []
            log.warning(f"Endpoint model load failed: {e}")

    def is_loaded(self, layer="network") -> bool:
        return (self.net_model is not None) if layer == "network" else (self.ep_model is not None)

    def get_feature_list(self, layer="network") -> List[str]:
        return self.net_features if layer == "network" else self.ep_features

    def get_label_map(self) -> dict:
        return LABEL_MAP.copy()
