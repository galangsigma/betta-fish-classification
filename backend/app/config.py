"""
config.py: satu tempat untuk semua pengaturan backend SiCupang.

Angka performa di MODEL_REGISTRY diambil langsung dari paper
(Tabel III & Tabel VI) supaya frontend bisa menampilkan konteks
akurasi/efisiensi tanpa hardcode di sisi klien.
"""

from pathlib import Path

# ---------------------------------------------------------------
# PATH
# ---------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent      # .../app/backend
MODEL_DIR = BASE_DIR / "models"

# ---------------------------------------------------------------
# KELAS
# ---------------------------------------------------------------
# Urutan WAJIB sama dengan config.py training (files/config.py),
# karena indeks kelas menentukan urutan output layer classifier.
CLASSES = ["crowntail", "halfmoon", "plakat", "veiltail"]
NUM_CLASSES = len(CLASSES)

CLASS_DISPLAY = {
    "crowntail": "Crowntail",
    "halfmoon": "Halfmoon",
    "plakat": "Plakat",
    "veiltail": "Veiltail",
}

# Deskripsi singkat untuk ditampilkan di UI + dipakai caption dagang.
CLASS_DESCRIPTION = {
    "crowntail": "Sirip ekor bergerigi dengan tulang ray menonjol keluar "
                 "melebihi selaput sirip, membentuk pola seperti mahkota.",
    "halfmoon": "Ekor membuka lebar hingga membentuk setengah lingkaran "
                "(bukaan mendekati 180 derajat) dengan tepi rata.",
    "plakat": "Sirip pendek dengan ekor membulat, tidak memanjang seperti "
              "Halfmoon dan tidak bergerigi seperti Crowntail.",
    "veiltail": "Ekor panjang menjuntai ke bawah seperti selendang, "
                "bukaan ekor tidak simetris.",
}

# ---------------------------------------------------------------
# MODEL
# ---------------------------------------------------------------
# key  -> metadata + nama file checkpoint di MODEL_DIR
# metrics: macro-F1 (3 seed x 5-fold) dan latensi CPU 1-thread dari paper.
MODEL_REGISTRY = {
    "resnet50": {
        "label": "ResNet50",
        "timm_name": "resnet50",
        "img_size": 224,
        "checkpoint": "resnet50_fold0_seed42.pth",
        "params_m": 23.52,
        "size_mb": 89.7,
        "macro_f1": 97.06,
        "macro_f1_std": 1.11,
        "cpu_ms": 131.6,
        "gpu_ms": 8.86,
        "note": "Akurasi tertinggi di paper. Default aplikasi.",
    },
    "convnext": {
        "label": "ConvNeXt-Tiny",
        "timm_name": "convnext_tiny",
        "img_size": 224,
        "checkpoint": "convnext_fold0_seed42.pth",
        "params_m": 27.82,
        "size_mb": 106.1,
        "macro_f1": 96.75,
        "macro_f1_std": 1.25,
        "cpu_ms": 145.7,
        "gpu_ms": 6.29,
        "note": "Setara ResNet50 secara statistik (McNemar p_holm = 1.000).",
    },
    "effnetv2s": {
        "label": "EfficientNetV2-S",
        "timm_name": "tf_efficientnetv2_s",
        "img_size": 224,
        "checkpoint": "effnetv2s_fold0_seed42.pth",
        "params_m": 20.18,
        "size_mb": 77.0,
        "macro_f1": 96.45,
        "macro_f1_std": 0.98,
        "cpu_ms": 130.7,
        "gpu_ms": 17.29,
        "note": "Dijalankan pada 224x224, di bawah resolusi nativenya.",
    },
    "mobilenetv3": {
        "label": "MobileNetV3-Large",
        "timm_name": "mobilenetv3_large_100",
        "img_size": 224,
        "checkpoint": "mobilenetv3_fold0_seed42.pth",
        "params_m": 4.21,
        "size_mb": 16.0,
        "macro_f1": 92.66,
        "macro_f1_std": 2.59,
        "cpu_ms": 20.9,
        "gpu_ms": 6.62,
        "note": "Mode cepat: 6.3-10.4x lebih cepat di CPU, akurasi -4 poin.",
    },
}

DEFAULT_MODEL = "resnet50"

# ---------------------------------------------------------------
# PERILAKU INFERENSI
# ---------------------------------------------------------------
# Model ini closed-set 4 kelas: foto apa pun akan dipaksa masuk salah satu
# kelas. Di bawah ambang ini hasil ditandai "tidak yakin" supaya aplikasi
# tidak percaya diri pada foto yang bukan cupang / tidak jelas.
CONFIDENCE_THRESHOLD = 0.60

# Selisih probabilitas juara-1 dan juara-2. Kalau terlalu dekat, tampilkan
# sebagai kasus ambigu (Halfmoon-Plakat memang sering bertukar di paper).
AMBIGUITY_MARGIN = 0.15

# Preprocessing eval: HARUS identik dengan files/dataset.py build_transforms
# (train=False): Resize(img_size * RESIZE_RATIO) lalu CenterCrop(img_size).
RESIZE_RATIO = 1.14

GRADCAM_ALPHA = 0.5
GRADCAM_CMAP = "jet"

# ---------------------------------------------------------------
# UPLOAD
# ---------------------------------------------------------------
MAX_UPLOAD_BYTES = 10 * 1024 * 1024        # 10 MB
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}

# Batas sisi terpanjang gambar yang dikembalikan ke klien (hemat bandwidth).
MAX_RETURN_EDGE = 640

# ---------------------------------------------------------------
# SERVER
# ---------------------------------------------------------------
# 1 thread = konsisten dengan protokol benchmark latensi di paper (Tabel VI),
# sekaligus mencegah satu request menghabiskan seluruh CPU server kecil.
TORCH_NUM_THREADS = 1

# Origin frontend yang diizinkan. Tambahkan domain produksi lewat environment
# variable SICUPANG_ALLOWED_ORIGINS (dipisah koma).
DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

# Regex origin tambahan. Mencakup tiga skenario nyata:
#   - dev server di port selain 3000 (Next otomatis pindah kalau port terpakai)
#   - membuka aplikasi dari HP lewat IP LAN (uji PWA di perangkat asli)
#   - preview deployment Vercel yang subdomainnya berubah tiap commit
ALLOWED_ORIGIN_REGEX = (
    r"^(https://.*\.vercel\.app"
    r"|http://localhost(:\d+)?"
    r"|http://127\.0\.0\.1(:\d+)?"
    r"|http://192\.168\.\d{1,3}\.\d{1,3}(:\d+)?"
    r"|http://10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?)$"
)
