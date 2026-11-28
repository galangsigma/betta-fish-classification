"""
preprocess.py: geometri preprocessing evaluasi, dibuat eksplisit.

Kenapa modul ini ada. Sebelumnya preprocessing dijalankan sebagai satu
torchvision.Compose (Resize -> CenterCrop -> ToTensor -> Normalize), sehingga
kode tidak pernah tahu bagian mana dari foto asli yang benar-benar masuk ke
model. Akibatnya heatmap Grad-CAM (yang beresolusi crop 224x224) direntangkan
ke seluruh foto asli dan posisinya bergeser pada foto non-persegi.

Di sini langkah geometrinya dipisah dan kotak crop dikembalikan dalam
koordinat foto asli, sehingga:
  - overlay Grad-CAM bisa digambar tepat di atas area yang dianalisis
  - pengguna bisa diberi tahu kalau tepi fotonya terbuang

Angkanya sengaja meniru torchvision persis (termasuk pembulatannya) supaya
tensor yang masuk model tetap identik dengan protokol evaluasi di paper.
Kesamaan itu diuji di smoke_test.py.
"""

from __future__ import annotations

from dataclasses import dataclass

import torch
from PIL import Image
from torchvision.transforms import functional as TF


@dataclass(frozen=True)
class CropGeometry:
    """Hasil langkah geometri: potongan yang dilihat model + jejaknya."""

    crop: Image.Image                 # persis img_size x img_size
    box: tuple[int, int, int, int]    # (left, top, right, bottom) di koordinat asli
    coverage: float                   # fraksi luas foto asli yang dianalisis
    original_size: tuple[int, int]    # (width, height) foto asli


def _resized_size(width: int, height: int, target_short: int) -> tuple[int, int]:
    """Ukuran setelah Resize(sisi terpendek = target_short).

    Meniru torchvision._compute_resized_output_size, termasuk pemotongan
    int() pada sisi panjang (bukan pembulatan).
    """
    if (width <= height and width == target_short) or (
        height <= width and height == target_short
    ):
        return width, height

    short, long_ = (width, height) if width <= height else (height, width)
    new_short = target_short
    new_long = int(target_short * long_ / short)
    return (
        (new_short, new_long) if width <= height else (new_long, new_short)
    )


def eval_crop(
    image: Image.Image, img_size: int, resize_ratio: float
) -> CropGeometry:
    """Jalankan Resize + CenterCrop, kembalikan potongan beserta kotaknya.

    Setara dengan:
        transforms.Resize(int(img_size * resize_ratio))
        transforms.CenterCrop(img_size)
    """
    width, height = image.size
    target_short = int(img_size * resize_ratio)

    new_w, new_h = _resized_size(width, height, target_short)
    resized = (
        image
        if (new_w, new_h) == (width, height)
        else image.resize((new_w, new_h), Image.BILINEAR)
    )

    # CenterCrop: pembulatan half-up, sama seperti torchvision
    left = int(round((new_w - img_size) / 2.0))
    top = int(round((new_h - img_size) / 2.0))
    crop = resized.crop((left, top, left + img_size, top + img_size))

    # Petakan kotak kembali ke koordinat foto asli untuk keperluan tampilan
    scale_x = new_w / width
    scale_y = new_h / height
    box = (
        max(0, int(round(left / scale_x))),
        max(0, int(round(top / scale_y))),
        min(width, int(round((left + img_size) / scale_x))),
        min(height, int(round((top + img_size) / scale_y))),
    )

    box_area = max(1, (box[2] - box[0]) * (box[3] - box[1]))
    coverage = box_area / float(width * height)

    return CropGeometry(
        crop=crop,
        box=box,
        coverage=min(1.0, coverage),
        original_size=(width, height),
    )


def to_tensor(crop: Image.Image, mean, std) -> torch.Tensor:
    """ToTensor + Normalize pada potongan yang sudah berukuran benar."""
    tensor = TF.to_tensor(crop)
    tensor = TF.normalize(tensor, mean=list(mean), std=list(std))
    return tensor.unsqueeze(0)
