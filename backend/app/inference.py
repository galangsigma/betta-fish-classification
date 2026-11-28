"""
inference.py: pemuatan model, preprocessing, prediksi, Grad-CAM, dan
perbandingan antar arsitektur.

Dua titik paling rawan di file ini:

1. PREPROCESSING. Bobot hasil training hanya valid kalau gambar diproses
   dengan cara yang persis sama seperti saat evaluasi: Resize(img_size *
   1.14) -> CenterCrop(img_size) -> ToTensor -> Normalize, dengan mean/std
   MILIK ARSITEKTUR ITU SENDIRI (EfficientNetV2 memakai 0.5/0.5, ResNet
   memakai statistik ImageNet). Salah normalisasi tidak memunculkan error
   apa pun, hanya akurasi yang jatuh.

2. GEOMETRI GRAD-CAM. Heatmap dihitung pada potongan img_size x img_size,
   jadi overlay-nya WAJIB digambar di atas potongan itu, bukan di atas foto
   asli yang rasio aspeknya berbeda. Lihat preprocess.py.
"""

from __future__ import annotations

import base64
import io
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Iterable

import numpy as np
import timm
import torch
from PIL import Image, ImageDraw, ImageOps

from . import config as C
from .gradcam import GradCAM, disable_inplace, find_target_layer, overlay_heatmap
from .preprocess import CropGeometry, eval_crop, to_tensor

torch.set_num_threads(C.TORCH_NUM_THREADS)

# Resolusi tampilan potongan yang dianalisis. Diambil ulang dari foto asli
# (bukan hasil upscale tensor 224) supaya heatmap tetap tajam.
DISPLAY_CROP_EDGE = 512


class ModelNotAvailable(RuntimeError):
    """Checkpoint tidak ada di disk."""


@dataclass
class ModelBundle:
    key: str
    meta: dict[str, Any]
    model: torch.nn.Module
    img_size: int
    mean: tuple[float, ...]
    std: tuple[float, ...]
    target_layer_name: str
    target_layer: torch.nn.Module
    lock: threading.Lock = field(default_factory=threading.Lock)


_bundles: dict[str, ModelBundle] = {}
_load_lock = threading.Lock()


# ---------------------------------------------------------------
# pemuatan model
# ---------------------------------------------------------------
def _load_bundle(key: str) -> ModelBundle:
    meta = C.MODEL_REGISTRY[key]
    ckpt_path = C.MODEL_DIR / meta["checkpoint"]
    if not ckpt_path.exists():
        raise ModelNotAvailable(
            f"checkpoint '{meta['checkpoint']}' tidak ditemukan di {C.MODEL_DIR}"
        )

    # pretrained=False: bobot ImageNet tidak perlu diunduh karena akan
    # ditimpa checkpoint hasil fine-tuning. pretrained_cfg (mean/std) tetap
    # tersedia dari default config arsitekturnya.
    model = timm.create_model(
        meta["timm_name"], pretrained=False, num_classes=C.NUM_CLASSES
    )
    data_cfg = timm.data.resolve_model_data_config(model)

    state = torch.load(ckpt_path, map_location="cpu", weights_only=True)
    state = state.get("state_dict", state)          # dukung dua format simpan
    # strict=True disengaja: kalau ada satu key saja yang tidak cocok, lebih
    # baik gagal keras daripada melayani model setengah terisi.
    model.load_state_dict(state, strict=True)
    disable_inplace(model)                           # prasyarat Grad-CAM
    model.eval()

    layer_name, layer_module = find_target_layer(model)

    return ModelBundle(
        key=key,
        meta=meta,
        model=model,
        img_size=meta["img_size"],
        mean=tuple(data_cfg["mean"]),
        std=tuple(data_cfg["std"]),
        target_layer_name=layer_name,
        target_layer=layer_module,
    )


def get_bundle(key: str) -> ModelBundle:
    """Ambil model dari cache, muat kalau belum ada. Aman untuk multi-thread."""
    if key not in C.MODEL_REGISTRY:
        raise KeyError(key)
    bundle = _bundles.get(key)
    if bundle is not None:
        return bundle
    with _load_lock:
        bundle = _bundles.get(key)               # cek ulang setelah dapat lock
        if bundle is None:
            bundle = _load_bundle(key)
            _bundles[key] = bundle
    return bundle


def is_available(key: str) -> bool:
    meta = C.MODEL_REGISTRY[key]
    return (C.MODEL_DIR / meta["checkpoint"]).exists()


def available_models() -> list[str]:
    return [k for k in C.MODEL_REGISTRY if is_available(k)]


def warmup(key: str) -> None:
    """Forward pass sekali supaya request pertama pengguna tidak lambat."""
    bundle = get_bundle(key)
    dummy = torch.zeros(1, 3, bundle.img_size, bundle.img_size)
    with torch.no_grad():
        bundle.model(dummy)


# ---------------------------------------------------------------
# gambar
# ---------------------------------------------------------------
def open_image(raw: bytes) -> Image.Image:
    """Decode + koreksi orientasi EXIF.

    exif_transpose penting: foto dari kamera HP sering tersimpan dengan
    flag rotasi, dan tanpa koreksi ini ikan bisa masuk model dalam posisi
    miring 90 derajat.
    """
    image = Image.open(io.BytesIO(raw))
    image = ImageOps.exif_transpose(image)
    return image.convert("RGB")


def to_data_url(image: Image.Image, quality: int = 88) -> str:
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=quality, optimize=True)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


def _marked_original(image: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Foto asli dengan area yang dianalisis ditandai, sisanya diredupkan.

    Ini yang membuat masalah 'ekor terpotong' kelihatan oleh pengguna alih-alih
    diam-diam menurunkan akurasi.
    """
    view = image.copy()
    view.thumbnail((C.MAX_RETURN_EDGE, C.MAX_RETURN_EDGE), Image.LANCZOS)

    scale_x = view.width / image.width
    scale_y = view.height / image.height
    left, top, right, bottom = box
    scaled = (
        left * scale_x,
        top * scale_y,
        right * scale_x,
        bottom * scale_y,
    )

    shade = Image.new("RGBA", view.size, (4, 9, 13, 150))
    ImageDraw.Draw(shade).rectangle(scaled, fill=(0, 0, 0, 0))
    view = Image.alpha_composite(view.convert("RGBA"), shade).convert("RGB")

    ImageDraw.Draw(view).rectangle(
        scaled, outline=(34, 211, 238), width=max(2, round(view.width / 240))
    )
    return view


def _display_crop(image: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Potongan yang dianalisis, diambil ulang dari foto asli agar tajam."""
    return image.crop(box).resize(
        (DISPLAY_CROP_EDGE, DISPLAY_CROP_EDGE), Image.LANCZOS
    )


# ---------------------------------------------------------------
# util prediksi
# ---------------------------------------------------------------
def _softmax(logits: torch.Tensor) -> np.ndarray:
    return torch.softmax(logits.float(), dim=1)[0].cpu().numpy()


def _rank(probs: np.ndarray) -> list[dict[str, Any]]:
    order = np.argsort(probs)[::-1]
    return [
        {
            "class_name": C.CLASSES[i],
            "display": C.CLASS_DISPLAY[C.CLASSES[i]],
            "probability": round(float(probs[i]), 6),
        }
        for i in order
    ]


def _geometry(image: Image.Image, img_size: int) -> CropGeometry:
    return eval_crop(image, img_size, C.RESIZE_RATIO)


# Cakupan maksimum yang bisa dicapai, yaitu pada foto PERSEGI.
# Resize menaikkan sisi terpendek ke img_size * 1.14, lalu CenterCrop
# memotongnya kembali ke img_size, sehingga tepi selebar 1 - 1/1.14 di setiap
# sisi selalu terbuang. Untuk ratio 1.14 nilainya sekitar 77% luas.
# Angka ini jadi patokan: 100% tidak pernah tercapai, jadi peringatan harus
# diukur relatif terhadap batas ini, bukan terhadap 100%.
MAX_COVERAGE = 1.0 / (C.RESIZE_RATIO ** 2)


def _relative_coverage(geom: CropGeometry) -> float:
    """Cakupan relatif terhadap yang terbaik mungkin (foto persegi = 1.0)."""
    return min(1.0, geom.coverage / MAX_COVERAGE)


def _crop_payload(geom: CropGeometry) -> dict[str, Any]:
    relative = _relative_coverage(geom)
    return {
        "box": list(geom.box),
        "coverage": round(geom.coverage, 4),
        "max_coverage": round(MAX_COVERAGE, 4),
        "relative_coverage": round(relative, 4),
        "trimmed": relative < 0.99,
        "original_size": list(geom.original_size),
    }


def _trim_warning(geom: CropGeometry) -> str | None:
    """Peringatan kalau rasio aspek foto membuang banyak bagian.

    Hanya kehilangan AKIBAT FOTO TIDAK PERSEGI yang dilaporkan. Tepi yang
    selalu terpotong (bagian dari protokol evaluasi) tidak perlu dikeluhkan
    ke pengguna karena tidak bisa dihindari.
    """
    relative = _relative_coverage(geom)
    if relative >= 0.9:
        return None
    lost = (1.0 - relative) * 100
    return (
        f"Foto ini tidak persegi, sehingga sekitar {lost:.0f}% bagian yang "
        f"seharusnya bisa dianalisis ikut terbuang. Model selalu memakai "
        f"potongan persegi di tengah, jadi tepi kiri-kanan (atau atas-bawah) "
        f"hilang. Kalau ujung ekor atau sirip ada di area itu, pembeda utama "
        f"antar varietas justru tidak terlihat. Gunakan 'Sesuaikan area' agar "
        f"seluruh ikan masuk."
    )


# ---------------------------------------------------------------
# prediksi satu model
# ---------------------------------------------------------------
def predict(
    image: Image.Image,
    model_key: str = C.DEFAULT_MODEL,
    with_gradcam: bool = True,
) -> dict[str, Any]:
    """Jalankan klasifikasi (opsional + Grad-CAM) pada satu gambar."""
    bundle = get_bundle(model_key)
    geom = _geometry(image, bundle.img_size)
    tensor = to_tensor(geom.crop, bundle.mean, bundle.std)

    # Satu model dipakai bersama antar request, dan Grad-CAM menulis ke
    # hook state + gradien. Serialisasi per model supaya tidak saling rusak.
    with bundle.lock:
        # Latensi diukur pada forward pass murni (no_grad, batch=1) agar
        # sebanding dengan Tabel VI di paper.
        t0 = time.perf_counter()
        with torch.no_grad():
            logits = bundle.model(tensor)
        inference_ms = (time.perf_counter() - t0) * 1000

        probs = _softmax(logits)
        pred_idx = int(probs.argmax())

        gradcam_ms = None
        cam = None
        if with_gradcam:
            t1 = time.perf_counter()
            with GradCAM(bundle.model, bundle.target_layer) as cam_fn:
                cam, _, _ = cam_fn(tensor, pred_idx)
            gradcam_ms = (time.perf_counter() - t1) * 1000

    analyzed = _display_crop(image, geom.box)
    gradcam_url = None
    if cam is not None:
        # Basis overlay = potongan yang dianalisis, bukan foto asli.
        # Inilah yang membuat posisi heatmap benar pada foto non-persegi.
        gradcam_url = to_data_url(
            overlay_heatmap(analyzed, cam, C.GRADCAM_ALPHA, C.GRADCAM_CMAP)
        )

    ranked = _rank(probs)
    top1, top2 = ranked[0], ranked[1]
    confidence = top1["probability"]
    margin = confidence - top2["probability"]

    low_confidence = confidence < C.CONFIDENCE_THRESHOLD
    ambiguous = margin < C.AMBIGUITY_MARGIN
    trim_note = _trim_warning(geom)

    warnings: list[str] = []
    if low_confidence:
        warnings.append(
            f"Keyakinan model hanya {confidence * 100:.1f}%. Model ini hanya "
            f"mengenal empat varietas, jadi foto yang bukan cupang atau kurang "
            f"jelas tetap akan dipetakan ke salah satunya. Coba foto lain yang "
            f"memperlihatkan ikan dari samping dengan ekor terbuka."
        )
    if ambiguous:
        warnings.append(
            f"Selisih dengan kandidat kedua ({top2['display']}) hanya "
            f"{margin * 100:.1f} poin. Pasangan Halfmoon-Plakat-Crowntail "
            f"memang paling sering tertukar karena siluet siripnya mirip."
        )
    if trim_note:
        warnings.append(trim_note)

    # Satu model tidak bisa tahu model lain setuju atau tidak. Kalau hasilnya
    # tidak meyakinkan, dorong pengguna menjalankan perbandingan antar model.
    suggest_comparison = ambiguous or low_confidence or confidence < 0.9

    return {
        "model": {
            "key": bundle.key,
            "label": bundle.meta["label"],
            "img_size": bundle.img_size,
            "target_layer": bundle.target_layer_name,
            "macro_f1": bundle.meta["macro_f1"],
            "macro_f1_std": bundle.meta["macro_f1_std"],
            "params_m": bundle.meta["params_m"],
            "size_mb": bundle.meta["size_mb"],
        },
        "prediction": {
            "class_name": top1["class_name"],
            "display": top1["display"],
            "description": C.CLASS_DESCRIPTION[top1["class_name"]],
            "confidence": confidence,
        },
        "probabilities": ranked,
        "runner_up": top2,
        "flags": {
            "low_confidence": low_confidence,
            "ambiguous": ambiguous,
            "confidence_threshold": C.CONFIDENCE_THRESHOLD,
            "edge_trimmed": trim_note is not None,
            "suggest_comparison": suggest_comparison,
        },
        "warnings": warnings,
        "timing": {
            "inference_ms": round(inference_ms, 2),
            "gradcam_ms": round(gradcam_ms, 2) if gradcam_ms is not None else None,
        },
        "crop": _crop_payload(geom),
        "images": {
            "original": to_data_url(_marked_original(image, geom.box)),
            "analyzed": to_data_url(analyzed),
            "gradcam": gradcam_url,
        },
    }


# ---------------------------------------------------------------
# perbandingan antar arsitektur
# ---------------------------------------------------------------
def compare(
    image: Image.Image, model_keys: Iterable[str] | None = None
) -> dict[str, Any]:
    """Jalankan beberapa arsitektur pada satu foto dan rangkum kesepakatannya.

    Alasan fitur ini ada: paper menunjukkan tiga model teratas setara secara
    statistik (McNemar, p_holm >= 0.774). Konsekuensinya, pada spesimen sulit
    mereka bisa memberi jawaban berbeda. Ketidaksepakatan itu informasi nyata
    dan lebih baik ditampilkan daripada disembunyikan di balik satu angka
    keyakinan yang terlihat tinggi.
    """
    keys = list(model_keys) if model_keys else available_models()
    keys = [k for k in keys if is_available(k)]
    if not keys:
        raise ModelNotAvailable("tidak ada checkpoint model yang tersedia")

    # Semua model memakai img_size sama (224), tapi jangan diasumsikan:
    # crop dihitung sekali per img_size yang berbeda.
    geoms: dict[int, CropGeometry] = {}
    results: list[dict[str, Any]] = []
    prob_stack: list[np.ndarray] = []

    for key in keys:
        bundle = get_bundle(key)
        geom = geoms.setdefault(bundle.img_size, _geometry(image, bundle.img_size))
        tensor = to_tensor(geom.crop, bundle.mean, bundle.std)

        with bundle.lock:
            t0 = time.perf_counter()
            with torch.no_grad():
                logits = bundle.model(tensor)
            elapsed = (time.perf_counter() - t0) * 1000

        probs = _softmax(logits)
        prob_stack.append(probs)
        ranked = _rank(probs)
        results.append(
            {
                "key": key,
                "label": bundle.meta["label"],
                "macro_f1": bundle.meta["macro_f1"],
                "prediction": {
                    "class_name": ranked[0]["class_name"],
                    "display": ranked[0]["display"],
                    "confidence": ranked[0]["probability"],
                },
                "probabilities": ranked,
                "inference_ms": round(elapsed, 2),
            }
        )

    # Rata-rata softmax (soft voting), lebih informatif daripada hitung suara,
    # karena model yang ragu tidak dihitung sama dengan model yang yakin.
    mean_probs = np.mean(np.stack(prob_stack), axis=0)
    mean_ranked = _rank(mean_probs)

    votes: dict[str, int] = {}
    for item in results:
        name = item["prediction"]["class_name"]
        votes[name] = votes.get(name, 0) + 1

    top_vote_count = max(votes.values())
    winners = [name for name, count in votes.items() if count == top_vote_count]
    n_models = len(results)

    unanimous = top_vote_count == n_models
    # "terbelah" = suara terbanyak tidak lebih dari separuh, atau seri
    split = len(winners) > 1 or top_vote_count * 2 <= n_models

    geom = geoms[get_bundle(keys[0]).img_size]

    # Peringatan soal pemangkasan foto TIDAK diulang di sini: panel hasil
    # model tunggal sudah menampilkannya, dan mengulanginya membuat dua kotak
    # peringatan identik muncul berdampingan.
    warnings: list[str] = []
    if split:
        detail = ", ".join(
            f"{count} {C.CLASS_DISPLAY[name]}"
            for name, count in sorted(votes.items(), key=lambda kv: -kv[1])
        )
        warnings.append(
            f"Model tidak sepakat ({detail} dari {n_models} arsitektur). "
            f"Spesimen ini kemungkinan berada di batas antar varietas, "
            f"periksa panjang sirip dan bukaan ekor secara manual sebelum "
            f"memakai hasilnya."
        )
    elif not unanimous:
        warnings.append(
            f"{top_vote_count} dari {n_models} arsitektur memilih "
            f"{C.CLASS_DISPLAY[winners[0]]}. Sisanya berbeda pendapat, jadi "
            f"perlakukan hasil ini sebagai indikasi, bukan kepastian."
        )

    return {
        "models": results,
        "consensus": {
            "class_name": mean_ranked[0]["class_name"],
            "display": mean_ranked[0]["display"],
            "description": C.CLASS_DESCRIPTION[mean_ranked[0]["class_name"]],
            "confidence": mean_ranked[0]["probability"],
            "mean_probabilities": mean_ranked,
            "votes": votes,
            "n_models": n_models,
            "agreement": round(top_vote_count / n_models, 4),
            "unanimous": unanimous,
            "split": split,
        },
        "warnings": warnings,
        "crop": _crop_payload(geom),
        "images": {
            "original": to_data_url(_marked_original(image, geom.box)),
            "analyzed": to_data_url(_display_crop(image, geom.box)),
        },
    }
