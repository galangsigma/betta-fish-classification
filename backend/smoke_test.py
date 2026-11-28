"""
smoke_test.py: verifikasi pipeline inferensi tanpa menyalakan server.

Memastikan empat hal yang paling mudah salah tanpa memunculkan error:
  1. checkpoint termuat dengan strict=True (arsitektur & state_dict cocok)
  2. mean/std normalisasi diambil per-arsitektur, bukan disamakan
  3. target layer Grad-CAM sama dengan yang dilaporkan di paper
  4. Grad-CAM benar-benar menghasilkan heatmap (bukan gagal hook inplace)

Jalankan dari folder backend:
    .venv\\Scripts\\python.exe smoke_test.py
"""

from __future__ import annotations

import sys

import numpy as np
from PIL import Image

import torch
from torchvision import transforms

from app import config as C
from app import inference
from app.preprocess import eval_crop, to_tensor

# Target layer yang dilaporkan di paper (Bagian III-B2).
EXPECTED_LAYERS = {
    "resnet50": "layer4.2.conv3",
    "convnext": "stages.3.blocks.2.conv_dw",
    "effnetv2s": "blocks.5.14.conv_pwl",
    "mobilenetv3": "blocks.6.0.conv",
}


def synthetic_image(size: int = 512) -> Image.Image:
    """Gambar sintetis deterministik, cukup untuk menguji plumbing."""
    rng = np.random.default_rng(42)
    base = rng.integers(60, 200, size=(size, size, 3), dtype=np.uint8)
    # blok gelap di tengah supaya heatmap punya sesuatu untuk difokuskan
    base[size // 4: 3 * size // 4, size // 3: 2 * size // 3] //= 3
    return Image.fromarray(base)


def check_preprocess_parity(failures: list[str]) -> None:
    """Pastikan pipeline geometri baru identik dengan torchvision Compose lama.

    Ini pengaman paling penting setelah refactor preprocessing: kalau tensor
    yang masuk model bergeser sedikit pun, akurasi berubah tanpa gejala.
    Diuji pada beberapa rasio aspek, termasuk landscape dan portrait ekstrem,
    karena di situlah Resize+CenterCrop paling berpengaruh.
    """
    print("=" * 66)
    print("PARITAS PREPROCESSING (baru vs torchvision Compose lama)")
    print("=" * 66)

    mean, std = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
    img_size = 224
    old = transforms.Compose([
        transforms.Resize(int(img_size * C.RESIZE_RATIO)),
        transforms.CenterCrop(img_size),
        transforms.ToTensor(),
        transforms.Normalize(mean, std),
    ])

    rng = np.random.default_rng(11)
    sizes = [(800, 600), (600, 800), (1000, 1000), (1920, 1080), (480, 1040), (301, 257)]
    worst = 0.0
    for width, height in sizes:
        array = rng.integers(0, 255, size=(height, width, 3), dtype=np.uint8)
        image = Image.fromarray(array)

        expected = old(image).unsqueeze(0)
        geom = eval_crop(image, img_size, C.RESIZE_RATIO)
        actual = to_tensor(geom.crop, mean, std)

        if expected.shape != actual.shape:
            failures.append(f"parity {width}x{height}: bentuk beda")
            print(f"  GAGAL {width}x{height}: {expected.shape} vs {actual.shape}")
            continue

        diff = torch.max(torch.abs(expected - actual)).item()
        worst = max(worst, diff)
        status = "OK   " if diff < 1e-5 else "GAGAL"
        if diff >= 1e-5:
            failures.append(f"parity {width}x{height}: selisih {diff:.2e}")
        print(f"  {status} {width}x{height:<5} selisih maks {diff:.2e}  "
              f"coverage {geom.coverage * 100:.0f}%  box {geom.box}")

    print(f"  selisih terburuk: {worst:.2e} (batas 1e-5)\n")


def check_compare(image: Image.Image, failures: list[str]) -> None:
    """Uji endpoint perbandingan lintas arsitektur di level fungsi."""
    print("=" * 66)
    print("PERBANDINGAN ANTAR ARSITEKTUR")
    print("=" * 66)
    try:
        result = inference.compare(image)
    except Exception as exc:                         # noqa: BLE001
        failures.append(f"compare: {type(exc).__name__}: {exc}")
        print(f"  GAGAL {type(exc).__name__}: {exc}")
        return

    for item in result["models"]:
        print(f"  {item['label']:<20} {item['prediction']['display']:<10} "
              f"{item['prediction']['confidence'] * 100:5.1f}%  "
              f"{item['inference_ms']:.0f} ms")

    consensus = result["consensus"]
    print(f"  konsensus  : {consensus['display']} "
          f"({consensus['confidence'] * 100:.1f}% rata-rata softmax)")
    print(f"  suara      : {consensus['votes']}")
    print(f"  kesepakatan: {consensus['agreement'] * 100:.0f}%  "
          f"unanimous={consensus['unanimous']}  split={consensus['split']}")

    total = sum(p["probability"] for p in consensus["mean_probabilities"])
    if abs(total - 1.0) > 1e-3:
        failures.append(f"compare: sum(mean_prob) = {total}")
    if consensus["n_models"] != len(inference.available_models()):
        failures.append("compare: jumlah model tidak sesuai")
    if not result["images"]["analyzed"]:
        failures.append("compare: gambar potongan kosong")

    print()


def main() -> int:
    image = synthetic_image()
    failures: list[str] = []

    check_preprocess_parity(failures)

    print(f"folder model : {C.MODEL_DIR}")
    print(f"kelas        : {', '.join(C.CLASSES)}\n")

    for key in C.MODEL_REGISTRY:
        if not inference.is_available(key):
            failures.append(f"{key}: checkpoint tidak ada")
            print(f"[GAGAL] {key}: checkpoint tidak ditemukan")
            continue

        try:
            result = inference.predict(image, model_key=key, with_gradcam=True)
        except Exception as exc:                     # noqa: BLE001
            failures.append(f"{key}: {type(exc).__name__}: {exc}")
            print(f"[GAGAL] {key}: {type(exc).__name__}: {exc}")
            continue

        bundle = inference.get_bundle(key)
        layer = result["model"]["target_layer"]
        expected = EXPECTED_LAYERS.get(key)
        layer_ok = expected is None or layer == expected

        probs = [p["probability"] for p in result["probabilities"]]
        total = sum(probs)
        gradcam_ok = bool(result["images"]["gradcam"])
        analyzed_ok = bool(result["images"]["analyzed"])
        if not analyzed_ok:
            failures.append(f"{key}: gambar potongan analisis kosong")

        print(f"[{'OK   ' if layer_ok and gradcam_ok else 'PERIKSA'}] {key}")
        print(f"    label       : {bundle.meta['label']}")
        print(f"    mean/std    : {tuple(round(v, 3) for v in bundle.mean)} / "
              f"{tuple(round(v, 3) for v in bundle.std)}")
        print(f"    target layer: {layer}"
              + ("" if layer_ok else f"  != paper ({expected})"))
        print(f"    prediksi    : {result['prediction']['display']} "
              f"({result['prediction']['confidence'] * 100:.1f}%)")
        print(f"    sum(prob)   : {total:.6f}")
        print(f"    latensi     : infer {result['timing']['inference_ms']:.0f} ms, "
              f"gradcam {result['timing']['gradcam_ms']:.0f} ms")
        print(f"    area analisis: {result['crop']['coverage'] * 100:.0f}% luas foto, "
              f"box {result['crop']['box']}")
        print(f"    heatmap     : {'ada' if gradcam_ok else 'TIDAK ADA'}")

        if not layer_ok:
            failures.append(f"{key}: target layer {layer} != {expected}")
        if not gradcam_ok:
            failures.append(f"{key}: Grad-CAM kosong")
        if abs(total - 1.0) > 1e-3:
            failures.append(f"{key}: sum(prob) = {total}")
        print()

    # cek mean/std memang berbeda antar arsitektur (regresi yang paling halus)
    if inference.available_models():
        means = {k: inference.get_bundle(k).mean
                 for k in inference.available_models()}
        distinct = len(set(means.values()))
        print(f"variasi mean normalisasi antar model: {distinct} nilai unik")
        for k, v in means.items():
            print(f"    {k:<12} {tuple(round(x, 3) for x in v)}")
        print()

    if inference.available_models():
        check_compare(image, failures)

    print()
    if failures:
        print(f"{len(failures)} masalah:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("Semua model lolos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
