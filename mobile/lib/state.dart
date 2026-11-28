// Keadaan aplikasi: alamat server, katalog model, pilihan pengguna, riwayat sesi.
// Riwayat hanya hidup selama aplikasi terbuka; foto tidak disimpan ke penyimpanan.

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

/// Emulator Android menjangkau localhost laptop lewat 10.0.2.2.
const defaultServer = 'http://10.0.2.2:8000';

/// Cadangan kalau server belum terjangkau; isinya sama dengan backend config.py.
const fallbackClasses = [
  ClassInfo('crowntail', 'Crowntail',
      'Sirip ekor bergerigi dengan tulang ray menonjol keluar melebihi selaput sirip, membentuk pola seperti mahkota.'),
  ClassInfo('halfmoon', 'Halfmoon',
      'Ekor membuka lebar hingga membentuk setengah lingkaran (bukaan mendekati 180 derajat) dengan tepi rata.'),
  ClassInfo('plakat', 'Plakat',
      'Sirip pendek dengan ekor membulat, tidak memanjang seperti Halfmoon dan tidak bergerigi seperti Crowntail.'),
  ClassInfo('veiltail', 'Veiltail', 'Ekor panjang menjuntai ke bawah seperti selendang, bukaan ekor tidak simetris.'),
];

class HistoryEntry {
  HistoryEntry({required this.time, required this.thumbnail, required this.fileName});
  final DateTime time;
  final Uint8List thumbnail;
  final String fileName;
  PredictResponse? predict;
  CompareResponse? compare;
}

class AppState extends ChangeNotifier {
  String server = defaultServer;
  List<ModelCatalogItem> catalog = [];
  List<ClassInfo> classes = fallbackClasses;
  String? selectedModel;
  bool gradcam = true;
  bool loading = false;
  String? connectionError;
  final List<HistoryEntry> history = [];

  ApiClient get api => ApiClient(server);

  ModelCatalogItem? get selected {
    for (final m in catalog) {
      if (m.key == selectedModel) return m;
    }
    return null;
  }

  Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      server = prefs.getString('server') ?? defaultServer;
      gradcam = prefs.getBool('gradcam') ?? true;
      selectedModel = prefs.getString('model');
    } catch (_) {}
    await refresh();
  }

  Future<void> refresh() async {
    loading = true;
    connectionError = null;
    notifyListeners();
    try {
      catalog = await api.models();
      classes = await api.classes();
      final available = catalog.where((m) => m.available).toList();
      if (selected == null || !selected!.available) {
        selectedModel = (available.where((m) => m.isDefault).firstOrNull ?? available.firstOrNull)?.key;
      }
    } on ApiException catch (e) {
      connectionError = e.message;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> setServer(String value) async {
    server = value.trim();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server', server);
    await refresh();
  }

  Future<void> setModel(String key) async {
    selectedModel = key;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('model', key);
  }

  Future<void> setGradcam(bool value) async {
    gradcam = value;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('gradcam', value);
  }

  void addHistory(HistoryEntry entry) {
    history.insert(0, entry);
    notifyListeners();
  }

  void touch() => notifyListeners();

  void clearHistory() {
    history.clear();
    notifyListeners();
  }
}

final appState = AppState();
