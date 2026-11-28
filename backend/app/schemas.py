"""
schemas.py: kontrak response API (Pydantic).

Dipakai FastAPI untuk validasi sekaligus menghasilkan dokumentasi OpenAPI
otomatis di /docs, jadi bentuk JSON yang dipakai frontend selalu tercatat.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class ClassProbability(BaseModel):
    class_name: str = Field(examples=["halfmoon"])
    display: str = Field(examples=["Halfmoon"])
    probability: float = Field(ge=0.0, le=1.0, examples=[0.9731])


class ModelInfo(BaseModel):
    key: str
    label: str
    img_size: int
    target_layer: str
    macro_f1: float
    macro_f1_std: float
    params_m: float
    size_mb: float


class ModelCatalogItem(BaseModel):
    key: str
    label: str
    available: bool
    is_default: bool
    img_size: int
    params_m: float
    size_mb: float
    macro_f1: float
    macro_f1_std: float
    cpu_ms: float
    gpu_ms: float
    note: str


class Prediction(BaseModel):
    class_name: str
    display: str
    description: str
    confidence: float = Field(ge=0.0, le=1.0)


class Flags(BaseModel):
    low_confidence: bool
    ambiguous: bool
    confidence_threshold: float
    edge_trimmed: bool = Field(
        description="True kalau sebagian tepi foto tidak ikut dianalisis"
    )
    suggest_comparison: bool = Field(
        description="True kalau hasil sebaiknya diverifikasi lintas arsitektur"
    )


class CropInfo(BaseModel):
    box: list[int] = Field(
        description="(left, top, right, bottom) area yang dianalisis, "
                    "dalam koordinat foto asli"
    )
    coverage: float = Field(ge=0.0, le=1.0, description="fraksi luas foto yang dipakai")
    max_coverage: float = Field(
        ge=0.0,
        le=1.0,
        description="cakupan terbaik yang mungkin (tercapai pada foto persegi); "
                    "tepi selebar 1-1/1.14 selalu terpotong oleh CenterCrop",
    )
    relative_coverage: float = Field(
        ge=0.0,
        le=1.0,
        description="coverage / max_coverage, 1.0 berarti tidak ada kehilangan "
                    "akibat rasio aspek",
    )
    trimmed: bool
    original_size: list[int]


class Timing(BaseModel):
    inference_ms: float
    gradcam_ms: float | None = None
    total_ms: float | None = None


class Images(BaseModel):
    original: str = Field(
        description="data URL JPEG foto asli dengan area analisis ditandai"
    )
    analyzed: str = Field(
        description="data URL JPEG potongan yang benar-benar masuk ke model"
    )
    gradcam: str | None = Field(
        default=None,
        description="data URL JPEG overlay heatmap Grad-CAM di atas potongan "
                    "yang dianalisis (geometri sama dengan 'analyzed')",
    )


class PredictResponse(BaseModel):
    model_config = {"protected_namespaces": ()}      # izinkan field bernama "model"

    model: ModelInfo
    prediction: Prediction
    probabilities: list[ClassProbability]
    runner_up: ClassProbability
    flags: Flags
    warnings: list[str]
    timing: Timing
    crop: CropInfo
    images: Images


# ---------------------------------------------------------------
# perbandingan antar arsitektur
# ---------------------------------------------------------------
class ShortPrediction(BaseModel):
    class_name: str
    display: str
    confidence: float = Field(ge=0.0, le=1.0)


class CompareModelResult(BaseModel):
    key: str
    label: str
    macro_f1: float
    prediction: ShortPrediction
    probabilities: list[ClassProbability]
    inference_ms: float


class Consensus(BaseModel):
    class_name: str
    display: str
    description: str
    confidence: float = Field(ge=0.0, le=1.0)
    mean_probabilities: list[ClassProbability]
    votes: dict[str, int]
    n_models: int
    agreement: float = Field(ge=0.0, le=1.0)
    unanimous: bool
    split: bool


class CompareImages(BaseModel):
    original: str
    analyzed: str


class CompareTiming(BaseModel):
    total_ms: float


class CompareResponse(BaseModel):
    models: list[CompareModelResult]
    consensus: Consensus
    warnings: list[str]
    crop: CropInfo
    images: CompareImages
    timing: CompareTiming


class ClassInfo(BaseModel):
    class_name: str
    display: str
    description: str


class HealthResponse(BaseModel):
    status: str
    device: str
    torch_version: str
    models_available: list[str]
    models_missing: list[str]
    default_model: str


class ErrorResponse(BaseModel):
    detail: str
