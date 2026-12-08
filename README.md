# intelli-SOC — AI-Driven Threat Detection & Simulation Engine
> **Hack Malenadu '26 | Cybersecurity Track | Problem Statement 3**

intelli-SOC is a Security Operations Center (SOC) prototype that combines machine learning, real-time network analysis and endpoint telemetry to detect and respond to cyber threats in an isolated Docker lab. Every alert comes with an explanation of why it was raised and a response playbook, bridging the gap between black-box detection and actionable response.

---

## Demo

https://github.com/user-attachments/assets/518095c3-7e7e-479a-a11b-bf8ca16d8d0c

A narrated, captioned walkthrough (about 4 minutes) of the architecture, a live attack run, the dashboard, response playbooks with automated mitigation, the simulation lab and the ML pipeline. Every dashboard shot is a recording of the running stack. The video is also available in the repository: [MP4](docs/demo/intelliSOC-demo.mp4) · captions [VTT](docs/demo/intelliSOC-demo.vtt) / [SRT](docs/demo/intelliSOC-demo.srt).

---

## Key Features

- **Explainable AI (XAI)**: Uses **XGBoost** with **SHAP** values to provide human-readable explanations for every alert. No more "the model said so"—know *why* it flagged a flow with feature-level insights.
- **Cross-Layer Correlation**: Merges **Network (Scapy)** and **Endpoint (auditd/psutil)** signals to detect sophisticated lateral movement and data exfiltration.
- **Streaming Pipeline**: **Redis Streams** and **FastAPI** with WebSocket push; events are classified in 500 ms batches and incidents reach the dashboard in real time.
- **MITRE ATT&CK Mapping**: Every detection is automatically mapped to MITRE techniques (T1110.001, T1071.001, etc.) and visualized in a dedicated MITRE panel.
- **Automated Playbooks**: Context-aware response playbooks that pre-fill commands with real IPs, PIDs, and timestamps for rapid incident response.
- **False Positive Suppression**: Rule-based correlator with confidence thresholds, deduplication and whitelisting to reduce alert fatigue.

> **Note:** the bundled network model is trained on synthetic data and scores near-perfectly on its synthetic test split, but its labels on live lab traffic are approximate. Training on CICIDS 2017 or captured lab traffic is recommended for realistic accuracy.

---

## Architecture

intelli-SOC operates on a distributed containerized architecture designed for scalability and isolation.

```
┌─────────────────────────────────────────────────────────────┐
│                     threat_net (172.25.0.0/24)              │
│                                                             │
│  ┌──────────────┐    traffic    ┌──────────────────────────┐│
│  │   ATTACKER   │ ────────────► │        USER / VICTIM     ││
│  │  Kali Linux  │               │  Detection Agent         ││
│  │  172.25.0.30 │               │  FastAPI + WebSocket     ││
│  │              │               │  172.25.0.20             ││
│  └──────────────┘               └────────────┬─────────────┘│
│                                              │              │
│  ┌─────────────┐                ┌────────────▼─────────────┐│
│  │   Redis 7   │ ◄────────────  │   Correlator + Playbook  ││
│  │  172.25.0.10│                │   ML Inference (XGBoost) ││
│  └─────────────┘                └──────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
                               │
                     ┌─────────▼──────────┐
                     │  React SOC Dashboard│
                     │   localhost:3000   │
                     └────────────────────┘
```

### Data Pipeline
1. **Capture**: Scapy sniffs network packets; auditd monitors system calls.
2. **Normalize**: Raw data is converted into structured features (flow metrics, process metadata).
3. **Inference**: The XGBoost model classifies events in 500 ms batches, with SHAP explanations.
4. **Correlate**: Logic layer validates model output against heuristic rules and endpoint state.
5. **Stream**: Alerts are pushed to Redis Streams and broadcasted via WebSockets.
6. **Visualize**: React Dashboard renders real-time incidents and MITRE maps.

---

## Tech Stack

| Layer | Technology |
|:---|:---|
| **Machine Learning** | XGBoost 2.0, scikit-learn, SHAP, SMOTE |
| **Detection Agent** | Python 3.11, Scapy, psutil, auditd |
| **Backend API** | FastAPI, Uvicorn, Redis Streams |
| **Frontend UI** | React 18, Recharts, Yaru theme & icons |
| **Infrastructure** | Docker Compose, Kali Linux, Ubuntu 22.04 |
| **Dataset** | CICIDS 2017 (UNB) & Statistically-Accurate Synthetic Data |

---

## Quick Start

### 1. Prerequisites
- Docker & Docker Compose
- Node.js & npm (for local dashboard dev)
- Python 3.11+ (for ML training)

### 2. Setup Environment
The repo ships a `.env` with non-conflicting host ports (Redis `6380`, API `8001`, Dashboard `3001`). Edit it if those ports are taken.

| Variable | Default | Purpose |
|:---|:---|:---|
| `API_PORT` / `DASHBOARD_PORT` / `REDIS_PORT` | `8001` / `3001` / `6380` | Host port mappings |
| `LISTEN_IFACE` | `eth0` | Interface the agent sniffs |
| `ENABLE_MITIGATION_EXEC` | `true` | Set `false` to make "Execute Mitigation" a dry run |
| `LLM_ENABLED` / `LLM_API_URL` / `LLM_MODEL` | `true` / Ollama on `localhost:11434` / `llama3.2` | Optional LLM-written playbooks (falls back to templates) |

### 3. Train the ML Model
You can train on the full CICIDS dataset or use our synthetic generator for quick demos.
```bash
cd ml_training
pip install -r requirements.txt

# Option A: Full Dataset (~1GB)
python download_dataset.py
python preprocess.py

# Option B: Synthetic Demo Data (Recommended for quick start)
python generate_synthetic_data.py
python preprocess.py --synthetic

# Common: Train and Export
python train.py
python export_model.py

# Optional: retrain the endpoint (process-behaviour) model
python generate_endpoint_data.py
python train_endpoint.py   # writes straight to user/agent/inference/models/
```

A pre-trained endpoint model is already in `user/agent/inference/models/`. If no network model is present, the agent starts in heuristic mode.

### 4. Launch with Docker
```bash
docker compose build
docker compose up -d
```

- **Dashboard**: [http://localhost:3000](http://localhost:3000)
- **API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Simulated Attack Vectors

Launch orchestrated attacks via the interactive CLI to test detection:
```bash
docker exec -it intelli_attacker python3 /app/scripts/attack_cli.py
```

| Threat | MITRE ID | Description |
|:---|:---|:---|
| **Brute Force** | T1110.001 | High-frequency SSH login attempts |
| **C2 Beaconing** | T1071.001 | Periodic fixed-payload heartbeats to external IPs |
| **Lateral Movement** | T1021.002 | Internal port scanning + discovery commands |
| **Data Exfiltration** | T1048.003 | Large outbound data transfers via HTTP POST |
| **False Positive** | — | Administrative backup simulation (Whitelisted) |

---

## Dashboard Overview

The dashboard follows the Ubuntu desktop look (Yaru Sage Dark, libadwaita-style layout) and uses Yaru symbolic icons (CC BY-SA 4.0, see `dashboard/public/icons/ATTRIBUTION.md`). It provides a unified view of the security posture:
- **Incident Feed**: Real-time cards with SHAP explainability and quick-action playbooks.
- **MITRE Panel**: Dynamic grid highlighting active techniques.
- **Threat Timeline**: 15-minute rolling window of traffic spikes and incident frequency.
- **Severity Gauge**: Visual distribution of Low, Medium, High, and Critical threats.
- **System Health**: EPS (Events Per Second) monitor and service status.

---

## API Endpoints

| Method | Endpoint | Description |
|:---|:---|:---|
| `GET` | `/health` | System status & model metadata |
| `GET` | `/api/incidents` | List recent security incidents |
| `GET` | `/api/stats` | Aggregated counts by threat class & severity |
| `GET` | `/api/playbook/{id}` | Dynamic response guide for incident |
| `POST` | `/api/playbook/mitigate` | Run the server-generated mitigation for `{"incident_id": ...}` |
| `GET` | `/api/mitre/navigator` | Export MITRE Navigator layer JSON |
| `GET` | `/api/simulate/profiles` | Available simulation scenarios |
| `POST` | `/api/simulate/start` | Start a simulation `{"attack_type": ..., "speed": 1.0}` |
| `WS` | `/ws/alerts` | Real-time WebSocket alert stream |
| `WS` | `/ws/simulation` | Simulation log / alert / progress stream |

> **Security note:** `/api/playbook/mitigate` never runs a client-supplied script. The server rebuilds the script from the stored incident and interpolates only validated IPs and PIDs. LLM output is advisory and is never executed.

---

## Project Structure

```text
.
├── attacker/           # Attack simulation container & scripts
│   └── scripts/        # Scapy-based attack modules
├── dashboard/          # React-based SOC interface
├── docs/               # Documentation & Demo scripts
├── ml_training/        # Model training pipeline & synthetic gen
├── user/               # Victim container & Detection Agent
│   └── agent/          # Core detection logic (Inference, Correlator)
│       └── inference/models/  # Model artifacts (endpoint model pre-trained)
├── docker-compose.yml  # Orchestration
└── start.sh            # Global startup script
```

---

## License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---
*Developed for Hack Malenadu '26 by Team intelli-SOC.*

