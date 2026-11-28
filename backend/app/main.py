"""
main.py: layanan REST SiCupang (Sistem Identifikasi Cupang).

Endpoint:
    GET  /api/health   status server + model yang siap dipakai
    GET  /api/models   katalog model beserta angka akurasi/efisiensi
    GET  /api/classes  definisi keempat varietas
    POST /api/predict  klasifikasi satu foto (+ Grad-CAM opsional)
    POST /api/compare  jalankan semua arsitektur, rangkum kesepakatannya

Jalankan lokal:
    uvicorn app.main:app --reload --port 8000
Dokumentasi interaktif: http://localhost:8000/docs
"""

from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from PIL import UnidentifiedImageError

from . import config as C
from . import inference
from .schemas import (
    ClassInfo,
    CompareResponse,
    HealthResponse,
    ModelCatalogItem,
    PredictResponse,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("sicupang")


def allowed_origins() -> list[str]:
    """Origin frontend. Tambah domain produksi via SICUPANG_ALLOWED_ORIGINS."""
    raw = os.getenv("SICUPANG_ALLOWED_ORIGINS", "")
    extra = [o.strip() for o in raw.split(",") if o.strip()]
    return C.DEFAULT_ALLOWED_ORIGINS + extra


@asynccontextmanager
async def lifespan(app: FastAPI):
    ready = inference.available_models()
    missing = [k for k in C.MODEL_REGISTRY if k not in ready]
    log.info("model tersedia : %s", ", ".join(ready) or "(tidak ada)")
    if missing:
        log.warning("checkpoint hilang: %s", ", ".join(missing))
        log.warning("letakkan file .pth di %s", C.MODEL_DIR)

    # Warm-up model default supaya request pertama pengguna tidak menanggung
    # biaya pemuatan bobot (~1-3 detik untuk ResNet50 di CPU).
    if C.DEFAULT_MODEL in ready:
        t0 = time.perf_counter()
        inference.warmup(C.DEFAULT_MODEL)
        log.info(
            "warm-up %s selesai dalam %.1f s",
            C.DEFAULT_MODEL,
            time.perf_counter() - t0,
        )
    yield
    log.info("server berhenti")


app = FastAPI(
    title="SiCupang API",
    description=(
        "Sistem Identifikasi Cupang, klasifikasi varietas ikan cupang "
        "(Betta splendens) berbasis morfologi sirip dan ekor, dengan "
        "penjelasan visual Grad-CAM."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_origin_regex=C.ALLOWED_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
# Response berisi dua gambar base64, kompresi sangat berpengaruh di sini.
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.get("/", include_in_schema=False)
def root():
    return {
        "name": "SiCupang API",
        "full_name": "Sistem Identifikasi Cupang",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health", response_model=HealthResponse)
def health():
    ready = inference.available_models()
    return HealthResponse(
        status="ok" if ready else "degraded",
        device="cuda" if torch.cuda.is_available() else "cpu",
        torch_version=torch.__version__,
        models_available=ready,
        models_missing=[k for k in C.MODEL_REGISTRY if k not in ready],
        default_model=C.DEFAULT_MODEL,
    )


@app.get("/api/models", response_model=list[ModelCatalogItem])
def models():
    return [
        ModelCatalogItem(
            key=key,
            label=meta["label"],
            available=inference.is_available(key),
            is_default=key == C.DEFAULT_MODEL,
            img_size=meta["img_size"],
            params_m=meta["params_m"],
            size_mb=meta["size_mb"],
            macro_f1=meta["macro_f1"],
            macro_f1_std=meta["macro_f1_std"],
            cpu_ms=meta["cpu_ms"],
            gpu_ms=meta["gpu_ms"],
            note=meta["note"],
        )
        for key, meta in C.MODEL_REGISTRY.items()
    ]


async def read_image(file: UploadFile):
    """Validasi unggahan lalu decode. Dipakai /api/predict dan /api/compare."""
    if file.content_type not in C.ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Format '{file.content_type or 'tidak diketahui'}' tidak "
                   f"didukung. Gunakan JPG, PNG, atau WebP.",
        )

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="File kosong.")
    if len(raw) > C.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Ukuran file {len(raw) / 1e6:.1f} MB melebihi batas "
                   f"{C.MAX_UPLOAD_BYTES / 1e6:.0f} MB.",
        )

    try:
        return inference.open_image(raw)
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Gambar tidak bisa dibaca. Kemungkinan file rusak.",
        )


@app.get("/api/classes", response_model=list[ClassInfo])
def classes():
    return [
        ClassInfo(
            class_name=name,
            display=C.CLASS_DISPLAY[name],
            description=C.CLASS_DESCRIPTION[name],
        )
        for name in C.CLASSES
    ]


@app.post(
    "/api/predict",
    response_model=PredictResponse,
    responses={
        400: {"description": "File tidak valid"},
        413: {"description": "File terlalu besar"},
        503: {"description": "Checkpoint model tidak tersedia di server"},
    },
)
async def predict(
    file: UploadFile = File(..., description="Foto ikan cupang (JPG/PNG/WebP)"),
    model: str = Form(C.DEFAULT_MODEL, description="Key model dari /api/models"),
    gradcam: bool = Form(True, description="Sertakan overlay heatmap Grad-CAM"),
):
    if model not in C.MODEL_REGISTRY:
        raise HTTPException(
            status_code=400,
            detail=f"Model '{model}' tidak dikenal. Pilihan: "
                   f"{', '.join(C.MODEL_REGISTRY)}.",
        )

    image = await read_image(file)

    t0 = time.perf_counter()
    try:
        result = inference.predict(image, model_key=model, with_gradcam=gradcam)
    except inference.ModelNotAvailable as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    total_ms = (time.perf_counter() - t0) * 1000

    result["timing"]["total_ms"] = round(total_ms, 2)

    log.info(
        "%-12s %-10s conf=%.3f  infer=%.0fms  total=%.0fms",
        model,
        result["prediction"]["class_name"],
        result["prediction"]["confidence"],
        result["timing"]["inference_ms"],
        total_ms,
    )
    return result


@app.post(
    "/api/compare",
    response_model=CompareResponse,
    responses={
        400: {"description": "File tidak valid"},
        413: {"description": "File terlalu besar"},
        503: {"description": "Tidak ada checkpoint model di server"},
    },
)
async def compare(
    file: UploadFile = File(..., description="Foto ikan cupang (JPG/PNG/WebP)"),
):
    """Jalankan seluruh arsitektur yang tersedia pada satu foto.

    Berguna untuk spesimen di batas antar varietas: kalau model saling
    bertentangan, itu tanda kuat bahwa hasil satu model saja tidak cukup.
    """
    image = await read_image(file)

    t0 = time.perf_counter()
    try:
        result = inference.compare(image)
    except inference.ModelNotAvailable as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    total_ms = (time.perf_counter() - t0) * 1000

    result["timing"] = {"total_ms": round(total_ms, 2)}

    consensus = result["consensus"]
    log.info(
        "compare       %-10s conf=%.3f  agreement=%.2f  total=%.0fms",
        consensus["class_name"],
        consensus["confidence"],
        consensus["agreement"],
        total_ms,
    )
    return result
