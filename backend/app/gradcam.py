"""
gradcam.py: Grad-CAM (Selvaraju et al., 2017) untuk layanan inferensi.

Diadaptasi dari files/grad_cam.py yang dipakai membuat Gambar 5 di paper.
Logika inti sengaja tidak diubah supaya heatmap di aplikasi identik dengan
heatmap di manuskrip. Yang berubah hanya bagian I/O: di sini hasilnya
dikembalikan sebagai gambar PIL, bukan disimpan sebagai PNG matplotlib.
"""

from __future__ import annotations

import matplotlib

matplotlib.use("Agg")           # wajib: server tanpa display

import numpy as np
import torch
from PIL import Image

# Aktivasi yang berpotensi inplace. Op inplace pada output modul ber-hook
# memicu "RuntimeError: Output of BackwardHookFunctionBackward ... modified
# inplace", jadi harus dinonaktifkan sebelum Grad-CAM dijalankan.
INPLACE_ACTIVATIONS = (
    torch.nn.ReLU,
    torch.nn.Hardswish,
    torch.nn.SiLU,
    torch.nn.LeakyReLU,
    torch.nn.GELU,
)


def find_target_layer(model: torch.nn.Module):
    """Conv2d terakhir di luar classifier head, yaitu aktivasi sebelum pooling.

    Penyaringan berbasis SEGMEN nama, bukan substring, karena penamaan head
    berbeda antar versi timm ('conv_head' vs 'head.conv_head').

    Untuk keempat arsitektur di paper, ini menghasilkan layer yang sama
    dengan yang dilaporkan di Bagian III-B2:
        ConvNeXt-Tiny      -> stages.3.blocks.2.conv_dw
        ResNet50           -> layer4.2.conv3
        EfficientNetV2-S   -> blocks.5.14.conv_pwl
        MobileNetV3-Large  -> blocks.6.0.conv
    """
    skip_segments = {"head", "classifier", "fc", "conv_head"}
    last = None
    for name, module in model.named_modules():
        if isinstance(module, torch.nn.Conv2d):
            if any(seg in skip_segments for seg in name.split(".")):
                continue
            last = (name, module)
    if last is None:
        raise RuntimeError("tidak ada Conv2d di luar head/classifier")
    return last


def disable_inplace(model: torch.nn.Module) -> int:
    """Matikan seluruh aktivasi inplace. Hasil numerik identik."""
    count = 0
    for module in model.modules():
        if isinstance(module, INPLACE_ACTIVATIONS) and getattr(module, "inplace", False):
            module.inplace = False
            count += 1
    return count


class GradCAM:
    """Grad-CAM berbasis forward/backward hook pada satu target layer."""

    def __init__(self, model: torch.nn.Module, target_layer: torch.nn.Module):
        self.model = model
        self.activations: torch.Tensor | None = None
        self.gradients: torch.Tensor | None = None
        self._h_fwd = target_layer.register_forward_hook(self._save_activation)
        self._h_bwd = target_layer.register_full_backward_hook(self._save_gradient)

    def _save_activation(self, module, inputs, output):
        # clone(): detach() berbagi memori dengan tensor asli, kalau op
        # downstream memodifikasinya inplace nilai CAM ikut rusak.
        self.activations = output.detach().clone()

    def _save_gradient(self, module, grad_input, grad_output):
        self.gradients = grad_output[0].detach().clone()

    def __call__(
        self, x: torch.Tensor, class_idx: int | None = None
    ) -> tuple[np.ndarray, torch.Tensor, int]:
        """Hitung CAM untuk satu gambar.

        class_idx None berarti pakai kelas prediksi model, itulah yang
        benar-benar "dilihat" model, sesuai protokol Grad-CAM di paper.

        Kembalikan (cam ter-normalisasi [0,1], logits, class_idx terpakai).
        Logits ikut dikembalikan supaya pemanggil tidak perlu forward pass
        kedua hanya untuk mengambil probabilitas.
        """
        self.model.zero_grad(set_to_none=True)
        logits = self.model(x)
        if class_idx is None:
            class_idx = int(logits[0].argmax().item())
        logits[0, class_idx].backward()

        activations = self.activations[0]                    # [C, H, W]
        gradients = self.gradients[0]                        # [C, H, W]
        weights = gradients.mean(dim=(1, 2), keepdim=True)   # global-avg-pool gradien
        cam = (weights * activations).sum(dim=0).clamp(min=0)
        cam = cam - cam.min()
        cam = cam / (cam.max() + 1e-8)
        return cam.detach().cpu().numpy(), logits.detach(), class_idx

    def close(self):
        self._h_fwd.remove()
        self._h_bwd.remove()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.close()


def overlay_heatmap(
    image: Image.Image,
    cam: np.ndarray,
    alpha: float = 0.5,
    cmap: str = "jet",
) -> Image.Image:
    """Tempelkan heatmap di atas gambar asli, kembalikan PIL Image RGB.

    CAM di-resize ke ukuran gambar tampilan (bukan sebaliknya) supaya
    posisi area fokus tetap akurat terhadap foto yang dilihat pengguna.
    """
    base = np.asarray(image.convert("RGB")).astype(np.float32) / 255.0
    height, width = base.shape[:2]

    cam_img = Image.fromarray((cam * 255).astype(np.uint8), mode="L")
    cam_resized = np.asarray(cam_img.resize((width, height), Image.BILINEAR))
    cam_resized = cam_resized.astype(np.float32) / 255.0

    # matplotlib.colormaps: API resmi sejak 3.6 (cm.get_cmap dihapus di 3.9)
    heat = matplotlib.colormaps[cmap](cam_resized)[:, :, :3]  # buang kanal alpha
    blended = (1.0 - alpha) * base + alpha * heat
    return Image.fromarray((np.clip(blended, 0.0, 1.0) * 255).astype(np.uint8))
