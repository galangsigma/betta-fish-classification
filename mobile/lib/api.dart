// Klien layanan inferensi SiCupang (FastAPI di app/backend).
// Bentuk JSON mengikuti app/backend/app/schemas.py.
import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

double _d(dynamic v) => (v as num).toDouble();
double? _dn(dynamic v) => v == null ? null : (v as num).toDouble();

class ClassProbability {
  ClassProbability.fromJson(Map<String, dynamic> j)
      : className = j['class_name'],
        display = j['display'],
        probability = _d(j['probability']);
  final String className;
  final String display;
  final double probability;
}

class ModelCatalogItem {
  ModelCatalogItem.fromJson(Map<String, dynamic> j)
      : key = j['key'],
        label = j['label'],
        available = j['available'],
        isDefault = j['is_default'],
        paramsM = _d(j['params_m']),
        sizeMb = _d(j['size_mb']),
        macroF1 = _d(j['macro_f1']),
        macroF1Std = _d(j['macro_f1_std']),
        cpuMs = _d(j['cpu_ms']),
        gpuMs = _d(j['gpu_ms']),
        note = j['note'];
  final String key;
  final String label;
  final bool available;
  final bool isDefault;
  final double paramsM;
  final double sizeMb;
  final double macroF1;
  final double macroF1Std;
  final double cpuMs;
  final double gpuMs;
  final String note;
}

class ClassInfo {
  const ClassInfo(this.className, this.display, this.description);
  ClassInfo.fromJson(Map<String, dynamic> j)
      : className = j['class_name'],
        display = j['display'],
        description = j['description'];
  final String className;
  final String display;
  final String description;
}

class Health {
  Health.fromJson(Map<String, dynamic> j)
      : status = j['status'],
        device = j['device'],
        modelsAvailable = List<String>.from(j['models_available']),
        modelsMissing = List<String>.from(j['models_missing']),
        defaultModel = j['default_model'];
  final String status;
  final String device;
  final List<String> modelsAvailable;
  final List<String> modelsMissing;
  final String defaultModel;
}

class CropInfo {
  CropInfo.fromJson(Map<String, dynamic> j)
      : coverage = _d(j['coverage']),
        maxCoverage = _d(j['max_coverage']),
        relativeCoverage = _d(j['relative_coverage']),
        trimmed = j['trimmed'];
  final double coverage;
  final double maxCoverage;
  final double relativeCoverage;
  final bool trimmed;
}

/// Gambar dari server dikirim sebagai data URL JPEG.
Uint8List decodeDataUrl(String dataUrl) => base64Decode(dataUrl.substring(dataUrl.indexOf(',') + 1));

class PredictResponse {
  PredictResponse.fromJson(Map<String, dynamic> j)
      : modelKey = j['model']['key'],
        modelLabel = j['model']['label'],
        modelMacroF1 = _d(j['model']['macro_f1']),
        targetLayer = j['model']['target_layer'],
        className = j['prediction']['class_name'],
        display = j['prediction']['display'],
        description = j['prediction']['description'],
        confidence = _d(j['prediction']['confidence']),
        probabilities = (j['probabilities'] as List).map((e) => ClassProbability.fromJson(e)).toList(),
        runnerUp = ClassProbability.fromJson(j['runner_up']),
        lowConfidence = j['flags']['low_confidence'],
        ambiguous = j['flags']['ambiguous'],
        confidenceThreshold = _d(j['flags']['confidence_threshold']),
        suggestComparison = j['flags']['suggest_comparison'],
        warnings = List<String>.from(j['warnings']),
        inferenceMs = _d(j['timing']['inference_ms']),
        gradcamMs = _dn(j['timing']['gradcam_ms']),
        totalMs = _dn(j['timing']['total_ms']),
        crop = CropInfo.fromJson(j['crop']),
        original = decodeDataUrl(j['images']['original']),
        analyzed = decodeDataUrl(j['images']['analyzed']),
        gradcam = j['images']['gradcam'] == null ? null : decodeDataUrl(j['images']['gradcam']);

  final String modelKey;
  final String modelLabel;
  final double modelMacroF1;
  final String targetLayer;
  final String className;
  final String display;
  final String description;
  final double confidence;
  final List<ClassProbability> probabilities;
  final ClassProbability runnerUp;
  final bool lowConfidence;
  final bool ambiguous;
  final double confidenceThreshold;
  final bool suggestComparison;
  final List<String> warnings;
  final double inferenceMs;
  final double? gradcamMs;
  final double? totalMs;
  final CropInfo crop;
  final Uint8List original;
  final Uint8List analyzed;
  final Uint8List? gradcam;
}

class CompareModelResult {
  CompareModelResult.fromJson(Map<String, dynamic> j)
      : key = j['key'],
        label = j['label'],
        macroF1 = _d(j['macro_f1']),
        className = j['prediction']['class_name'],
        display = j['prediction']['display'],
        confidence = _d(j['prediction']['confidence']),
        probabilities = (j['probabilities'] as List).map((e) => ClassProbability.fromJson(e)).toList(),
        inferenceMs = _d(j['inference_ms']);
  final String key;
  final String label;
  final double macroF1;
  final String className;
  final String display;
  final double confidence;
  final List<ClassProbability> probabilities;
  final double inferenceMs;
}

class CompareResponse {
  CompareResponse.fromJson(Map<String, dynamic> j)
      : models = (j['models'] as List).map((e) => CompareModelResult.fromJson(e)).toList(),
        className = j['consensus']['class_name'],
        display = j['consensus']['display'],
        confidence = _d(j['consensus']['confidence']),
        meanProbabilities =
            (j['consensus']['mean_probabilities'] as List).map((e) => ClassProbability.fromJson(e)).toList(),
        votes = Map<String, int>.from(j['consensus']['votes']),
        nModels = j['consensus']['n_models'],
        agreement = _d(j['consensus']['agreement']),
        unanimous = j['consensus']['unanimous'],
        split = j['consensus']['split'],
        warnings = List<String>.from(j['warnings']),
        totalMs = _d(j['timing']['total_ms']);
  final List<CompareModelResult> models;
  final String className;
  final String display;
  final double confidence;
  final List<ClassProbability> meanProbabilities;
  final Map<String, int> votes;
  final int nModels;
  final double agreement;
  final bool unanimous;
  final bool split;
  final List<String> warnings;
  final double totalMs;
}

class ApiClient {
  ApiClient(this.baseUrl);
  final String baseUrl;

  Uri _u(String path) => Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path');

  Future<dynamic> _send(Future<http.Response> Function() call, Duration timeout) async {
    http.Response res;
    try {
      res = await call().timeout(timeout);
    } on TimeoutException {
      throw ApiException('Server tidak menjawab dalam ${timeout.inSeconds} detik.');
    } catch (_) {
      throw ApiException('Tidak bisa terhubung ke server di $baseUrl. Periksa alamat server di Pengaturan.');
    }
    final body = utf8.decode(res.bodyBytes);
    if (res.statusCode != 200) {
      String detail = 'Server membalas kode ${res.statusCode}.';
      try {
        detail = jsonDecode(body)['detail'].toString();
      } catch (_) {}
      throw ApiException(detail);
    }
    return jsonDecode(body);
  }

  Future<Health> health() async =>
      Health.fromJson(await _send(() => http.get(_u('/api/health')), const Duration(seconds: 8)));

  Future<List<ModelCatalogItem>> models() async {
    final list = await _send(() => http.get(_u('/api/models')), const Duration(seconds: 10)) as List;
    return list.map((e) => ModelCatalogItem.fromJson(e)).toList();
  }

  Future<List<ClassInfo>> classes() async {
    final list = await _send(() => http.get(_u('/api/classes')), const Duration(seconds: 10)) as List;
    return list.map((e) => ClassInfo.fromJson(e)).toList();
  }

  Future<http.Response> _multipart(String path, Uint8List bytes, String fileName, Map<String, String> fields) async {
    final req = http.MultipartRequest('POST', _u(path))
      ..fields.addAll(fields)
      ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: fileName, contentType: _mediaType(fileName)));
    return http.Response.fromStream(await req.send());
  }

  MediaType _mediaType(String fileName) {
    final n = fileName.toLowerCase();
    if (n.endsWith('.png')) return MediaType('image', 'png');
    if (n.endsWith('.webp')) return MediaType('image', 'webp');
    return MediaType('image', 'jpeg');
  }

  Future<PredictResponse> predict(Uint8List bytes, String fileName, {required String model, required bool gradcam}) async {
    final j = await _send(
      () => _multipart('/api/predict', bytes, fileName, {'model': model, 'gradcam': gradcam.toString()}),
      const Duration(seconds: 90),
    );
    return PredictResponse.fromJson(j);
  }

  Future<CompareResponse> compare(Uint8List bytes, String fileName) async {
    final j = await _send(() => _multipart('/api/compare', bytes, fileName, {}), const Duration(seconds: 180));
    return CompareResponse.fromJson(j);
  }
}
