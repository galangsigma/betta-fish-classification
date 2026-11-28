# SiCupang: Betta Fish Variety Classification

Identify the variety of a betta fish (Crowntail, Halfmoon, Plakat, Veiltail)
from a single photo, with a Grad-CAM heatmap showing which part of the fish
drove the decision.

This repository holds the application built for my undergraduate research at
Bina Nusantara University, which benchmarked four CNN architectures on
real-world marketplace photos. The app serves the trained models through a
FastAPI backend, a Next.js web client, and a Flutter Android client.

![Web app classifying a Plakat betta: all four models agree after the crop is adjusted](docs/screenshots/result-consensus.png)

## Research results

Dataset: 1,278 marketplace images, 4 classes, after label-conflict resolution
and duplicate removal (MD5 + perceptual hashing). Evaluated with leakage-free
stratified group 5-fold cross-validation, repeated over 3 random seeds.

| Model | Macro-F1 (%) | Params (M) | Size (MB) | CPU latency (ms) | GPU latency (ms) |
|---|---|---|---|---|---|
| **ResNet50** | **97.06 ± 1.11** | 23.52 | 89.7 | 131.6 ± 25.1 | 8.86 ± 1.06 |
| EfficientNetV2-S (300×300) | 96.76 ± 1.09 | 20.18 | 77.0 | 216.8 ± 37.0 | 17.83 ± 2.42 |
| ConvNeXt-Tiny | 96.75 ± 1.25 | 27.82 | 106.1 | 145.7 ± 27.2 | 6.29 ± 0.90 |
| EfficientNetV2-S (224×224) | 96.45 ± 0.98 | 20.18 | 77.0 | 130.7 ± 24.6 | 17.29 ± 2.05 |
| MobileNetV3-Large | 92.66 ± 2.59 | 4.21 | 16.0 | 20.9 ± 2.1 | 6.62 ± 0.53 |

Latency: batch 1, 100 iterations, single CPU thread.

- Pairwise McNemar tests with Holm-Bonferroni correction found **no
  significant difference among the top models** (p_holm ≥ 0.172).
  MobileNetV3-Large is the only model that differs significantly from all
  others (p_holm < 0.001).
- MobileNetV3-Large trades about 4 points of macro-F1 for **6.3–10.4× faster
  CPU inference** and a **6.6× smaller** model, which makes it the practical
  pick for mobile or embedded devices.
- Grad-CAM heatmaps show the models focus on fins and tail rather than the
  background.

## What the app does

- **Upload or take a photo.** A crop dialog opens first so the whole fish
  falls inside the region the model actually sees (Resize + CenterCrop).
- **Classification** with the selected model, confidence score, and
  low-confidence / ambiguous flags (closed-set model, so every photo maps to
  one of the four classes).
- **Automatic four-model comparison** with a consensus from averaged softmax
  probabilities.
- **Grad-CAM viewer**: before/after slider, heatmap only, and analysed area.
- **Raw results table** that copies as TSV for spreadsheets.
- **Android app** (Flutter) that calls the same backend.

### Why the crop step matters

Used as-is, this wide photo loses its head and front fins to CenterCrop
(only 52% reaches the model), and the models split 2–2 between Halfmoon and
Plakat. After the crop is adjusted to fit the whole fish, all four models
agree on Plakat (screenshot above). The app surfaces that disagreement
instead of hiding it.

With the whole fish in view, the ResNet50 Grad-CAM heatmap concentrates on
the body and fins rather than the background:

![Grad-CAM heatmap on the whole fish after crop adjustment](docs/screenshots/gradcam-heatmap.png)

## Tech stack

| Part | Stack |
|---|---|
| `backend/` | Python 3.12, FastAPI, PyTorch, timm, Grad-CAM, Docker |
| `frontend/` | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Playwright e2e tests |
| `mobile/` | Flutter (Android) |

## Running locally

### Model weights

The four `.pth` checkpoints (16–106 MB each) are not stored in git. Put them
in `backend/models/`:

```
resnet50_fold0_seed42.pth
convnext_fold0_seed42.pth
effnetv2s_fold0_seed42.pth
mobilenetv3_fold0_seed42.pth
```

The server still starts if some are missing; those models are shown as
unavailable in the UI.

### Backend (port 8000)

```bash
cd backend
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

API docs: <http://localhost:8000/docs>. `python smoke_test.py` checks that the
checkpoints load and Grad-CAM produces a heatmap without starting the server.

### Frontend (port 3000)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

### Mobile

```bash
cd mobile
flutter pub get
flutter run
```

Set the server address on the settings screen (`http://10.0.2.2:8000` for the
Android emulator).

### End-to-end tests

With backend and frontend running:

```bash
cd frontend
npx playwright install chromium
node e2e/smoke.mjs
```

## API

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Server status, device, loaded models |
| `GET /api/models` | Model catalogue with macro-F1, latency, size |
| `GET /api/classes` | The four variety definitions |
| `POST /api/predict` | Classify one photo, optionally with Grad-CAM |
| `POST /api/compare` | Run every model on the same photo and summarise agreement |

## Further documentation

- [docs/README.id.md](docs/README.id.md): detailed implementation notes in
  Indonesian (preprocessing parity, crop geometry, Grad-CAM target layers,
  deployment).
- [docs/DESIGN.md](docs/DESIGN.md): the visual design system.

## Notes

- The dataset images are not included; they were collected from public
  marketplace listings and remain the sellers' property.
- Photos uploaded to the app are processed in memory and never stored.
