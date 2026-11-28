/**
 * Kontrak data + pemanggilan REST ke backend SiCupang.
 * Bentuk tipe di sini mengikuti schemas.py di backend.
 */

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "http://127.0.0.1:8000";

export type ClassName = "crowntail" | "halfmoon" | "plakat" | "veiltail";

export interface ClassProbability {
  class_name: ClassName;
  display: string;
  probability: number;
}

export interface ModelInfo {
  key: string;
  label: string;
  img_size: number;
  target_layer: string;
  macro_f1: number;
  macro_f1_std: number;
  params_m: number;
  size_mb: number;
}

export interface ModelCatalogItem {
  key: string;
  label: string;
  available: boolean;
  is_default: boolean;
  img_size: number;
  params_m: number;
  size_mb: number;
  macro_f1: number;
  macro_f1_std: number;
  cpu_ms: number;
  gpu_ms: number;
  note: string;
}

export interface ClassInfo {
  class_name: ClassName;
  display: string;
  description: string;
}

export interface CropInfo {
  /** (left, top, right, bottom) area yang dianalisis, koordinat foto asli. */
  box: [number, number, number, number];
  coverage: number;
  /** Cakupan terbaik yang mungkin, tercapai pada foto persegi (~77%). */
  max_coverage: number;
  /** coverage / max_coverage. 1.0 = tidak ada kehilangan akibat rasio aspek. */
  relative_coverage: number;
  trimmed: boolean;
  original_size: [number, number];
}

export interface PredictResponse {
  model: ModelInfo;
  prediction: {
    class_name: ClassName;
    display: string;
    description: string;
    confidence: number;
  };
  probabilities: ClassProbability[];
  runner_up: ClassProbability;
  flags: {
    low_confidence: boolean;
    ambiguous: boolean;
    confidence_threshold: number;
    edge_trimmed: boolean;
    suggest_comparison: boolean;
  };
  warnings: string[];
  timing: {
    inference_ms: number;
    gradcam_ms: number | null;
    total_ms: number | null;
  };
  crop: CropInfo;
  images: {
    /** Foto asli dengan area analisis ditandai. */
    original: string;
    /** Potongan yang benar-benar masuk ke model. */
    analyzed: string;
    /** Overlay heatmap, geometri sama dengan `analyzed`. */
    gradcam: string | null;
  };
}

export interface CompareModelResult {
  key: string;
  label: string;
  macro_f1: number;
  prediction: {
    class_name: ClassName;
    display: string;
    confidence: number;
  };
  probabilities: ClassProbability[];
  inference_ms: number;
}

export interface CompareResponse {
  models: CompareModelResult[];
  consensus: {
    class_name: ClassName;
    display: string;
    description: string;
    confidence: number;
    mean_probabilities: ClassProbability[];
    votes: Record<string, number>;
    n_models: number;
    agreement: number;
    unanimous: boolean;
    split: boolean;
  };
  warnings: string[];
  crop: CropInfo;
  images: {
    original: string;
    analyzed: string;
  };
  timing: { total_ms: number };
}

export interface HealthResponse {
  status: string;
  device: string;
  torch_version: string;
  models_available: string[];
  models_missing: string[];
  default_model: string;
}

/** Error yang membawa pesan dari backend, bukan hanya status HTTP. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      return String(body.detail[0].msg);
    }
  } catch {
    /* body bukan JSON, pakai pesan generik di bawah */
  }
  return `Server menolak permintaan (HTTP ${response.status}).`;
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { signal, cache: "no-store" });
  } catch {
    throw new ApiError(
      `Tidak bisa menghubungi server di ${API_BASE}. Pastikan backend sudah berjalan.`,
    );
  }
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return response.json() as Promise<T>;
}

export function getHealth(signal?: AbortSignal) {
  return getJson<HealthResponse>("/api/health", signal);
}

export function getModels(signal?: AbortSignal) {
  return getJson<ModelCatalogItem[]>("/api/models", signal);
}

export function getClasses(signal?: AbortSignal) {
  return getJson<ClassInfo[]>("/api/classes", signal);
}

async function postImage<T>(
  path: string,
  form: FormData,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      body: form,
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError(
      `Tidak bisa menghubungi server di ${API_BASE}. Pastikan backend sudah berjalan.`,
    );
  }
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return response.json() as Promise<T>;
}

export function predict(options: {
  file: File;
  model: string;
  gradcam: boolean;
  signal?: AbortSignal;
}): Promise<PredictResponse> {
  const form = new FormData();
  form.append("file", options.file);
  form.append("model", options.model);
  form.append("gradcam", String(options.gradcam));
  return postImage<PredictResponse>("/api/predict", form, options.signal);
}

/** Jalankan seluruh arsitektur pada satu foto dan rangkum kesepakatannya. */
export function compare(options: {
  file: File;
  signal?: AbortSignal;
}): Promise<CompareResponse> {
  const form = new FormData();
  form.append("file", options.file);
  return postImage<CompareResponse>("/api/compare", form, options.signal);
}
