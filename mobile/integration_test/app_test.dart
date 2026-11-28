// Pengujian fungsional aplikasi SiCupang pada emulator/perangkat Android.
// Menjalankan alur nyata terhadap layanan inferensi yang aktif, lalu mencetak
// ringkasan pemeriksaan dan pengukuran waktu respons dari sisi aplikasi.
//
//   flutter test integration_test/app_test.dart -d emulator-5554
//
// Layanan inferensi harus sudah berjalan (emulator: http://10.0.2.2:8000).

import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';

import 'package:sicupang/api.dart';
import 'package:sicupang/main.dart';
import 'package:sicupang/screens/crop_screen.dart';
import 'package:sicupang/screens/identify_screen.dart';
import 'package:sicupang/screens/result_screen.dart';
import 'package:sicupang/state.dart';

class Check {
  Check(this.group, this.name, this.ok, [this.note = '']);
  final String group;
  final String name;
  final bool ok;
  final String note;
}

final checks = <Check>[];

void check(String group, String name, bool ok, [String note = '']) {
  checks.add(Check(group, name, ok, note));
  // ignore: avoid_print
  print('[${ok ? 'LOLOS' : 'GAGAL'}] $group | $name${note.isEmpty ? '' : ' ($note)'}');
}

/// pumpAndSettle tidak dipakai karena indikator progres berputar terus.
Future<bool> waitFor(WidgetTester tester, Finder finder, {int seconds = 60}) async {
  final end = DateTime.now().add(Duration(seconds: seconds));
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 200));
    if (finder.evaluate().isNotEmpty) return true;
  }
  return false;
}

Future<void> settle(WidgetTester tester, [int ms = 800]) async {
  for (var i = 0; i < ms ~/ 100; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> runPhoto(WidgetTester tester, Uint8List bytes, {required bool adjust}) async {
  final nav = Navigator.of(tester.element(find.byType(IdentifyScreen)));
  nav.push(MaterialPageRoute(builder: (_) => CropScreen(bytes: bytes, fileName: 'sample.jpg')));
  await waitFor(tester, find.text('Pilih area analisis'), seconds: 10);
  await settle(tester);
  await tester.tap(find.text(adjust ? 'Analisis area ini' : 'Foto apa adanya'));
  await waitFor(tester, find.textContaining('keyakinan '), seconds: 90);
  await settle(tester);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Alur fungsional SiCupang', (tester) async {
    final bytes = (await rootBundle.load('integration_test/fixtures/sample.jpg')).buffer.asUint8List();
    await appState.init();
    await appState.setServer(defaultServer);
    await appState.setModel('resnet50');
    await appState.setGradcam(true);
    appState.clearHistory();

    // 1. Pemuatan aplikasi dan katalog model
    await tester.pumpWidget(const SiCupangApp());
    await waitFor(tester, find.text('ResNet50'), seconds: 20);
    check('Pemuatan aplikasi', 'Layar identifikasi tampil', find.text('Kenali varietas cupang').evaluate().isNotEmpty ||
        find.textContaining('Kenali varietas').evaluate().isNotEmpty);
    check('Pemuatan aplikasi', 'Katalog empat model terbaca dari layanan',
        appState.catalog.where((m) => m.available).length == 4, '${appState.catalog.length} model');
    check('Pemuatan aplikasi', 'Angka macro-F1 dari konfigurasi tampil', find.textContaining('97,06%').evaluate().isNotEmpty);
    check('Pemuatan aplikasi', 'Model default ResNet50 terpilih', appState.selectedModel == 'resnet50');
    check('Pemuatan aplikasi', 'Tombol Kamera dan Galeri tersedia',
        find.text('Kamera').evaluate().isNotEmpty && find.text('Galeri').evaluate().isNotEmpty);
    check('Pemuatan aplikasi', 'Sakelar Grad-CAM tersedia', find.byType(Switch).evaluate().isNotEmpty);

    // 2. Pemilihan area dan hasil klasifikasi
    final nav = Navigator.of(tester.element(find.byType(IdentifyScreen)));
    nav.push(MaterialPageRoute(builder: (_) => CropScreen(bytes: bytes, fileName: 'sample.jpg')));
    final cropOpen = await waitFor(tester, find.text('Pilih area analisis'), seconds: 10);
    await settle(tester);
    check('Pemilihan area', 'Layar pemilihan area terbuka setelah foto dipilih', cropOpen);
    check('Pemilihan area', 'Pilihan Isi kotak dan Seluruh foto tersedia',
        find.text('Isi kotak').evaluate().isNotEmpty && find.text('Seluruh foto').evaluate().isNotEmpty);
    check('Pemilihan area', 'Opsi foto apa adanya tersedia', find.text('Foto apa adanya').evaluate().isNotEmpty);
    await tester.tap(find.text('Isi kotak'));
    await settle(tester);
    final sw = Stopwatch()..start();
    await tester.tap(find.text('Analisis area ini'));
    final gotResult = await waitFor(tester, find.textContaining('keyakinan '), seconds: 90);
    sw.stop();
    await settle(tester);
    check('Hasil klasifikasi', 'Layar hasil tampil setelah analisis', gotResult, '${sw.elapsedMilliseconds} ms sampai hasil tampil');
    final entry = appState.history.isEmpty ? null : appState.history.first;
    final p = entry?.predict;
    check('Hasil klasifikasi', 'Label varietas dan tingkat keyakinan tampil',
        p != null && find.text(p.display).evaluate().isNotEmpty,
        p == null ? '' : '${p.display} ${(p.confidence * 100).toStringAsFixed(1)}%');
    check('Hasil klasifikasi', 'Empat bar probabilitas tampil',
        p != null && p.probabilities.every((c) => find.text(c.display).evaluate().isNotEmpty));
    check('Hasil klasifikasi', 'Probabilitas empat kelas berjumlah 1',
        p != null && (p.probabilities.fold<double>(0, (a, c) => a + c.probability) - 1).abs() < 0.01);
    check('Hasil klasifikasi', 'Waktu inferensi, Grad-CAM, dan server tampil',
        find.text('Waktu inferensi').evaluate().isNotEmpty && find.text('Waktu Grad-CAM').evaluate().isNotEmpty,
        p == null ? '' : 'inferensi ${p.inferenceMs.round()} ms, Grad-CAM ${p.gradcamMs?.round()} ms, server ${p.totalMs?.round()} ms');
    check('Hasil klasifikasi', 'Cakupan area dilaporkan', p != null && p.crop.coverage > 0,
        p == null ? '' : 'cakupan ${(p.crop.coverage * 100).toStringAsFixed(1)}%');
    check('Hasil klasifikasi', 'Tombol Bagikan tersedia', find.byTooltip('Bagikan hasil').evaluate().isNotEmpty);

    // 3. Grad-CAM
    await tester.tap(find.widgetWithText(Tab, 'Grad-CAM'));
    await settle(tester);
    check('Penjelasan Grad-CAM', 'Heatmap diterima dari layanan', p?.gradcam != null && p!.gradcam!.isNotEmpty);
    final slider = find.byType(Slider);
    check('Penjelasan Grad-CAM', 'Pembatas geser tampil', slider.evaluate().isNotEmpty);
    if (slider.evaluate().isNotEmpty) {
      final before = tester.widget<Slider>(slider).value;
      await tester.drag(slider, const Offset(-150, 0));
      await settle(tester, 400);
      final after = tester.widget<Slider>(slider).value;
      check('Penjelasan Grad-CAM', 'Pembatas geser dapat digeser', after != before,
          '${before.toStringAsFixed(2)} -> ${after.toStringAsFixed(2)}');
    }
    check('Penjelasan Grad-CAM', 'Foto asli dengan penanda area tampil',
        find.text('FOTO ASLI DAN AREA YANG DIANALISIS').evaluate().isNotEmpty);

    // 4. Perbandingan arsitektur (berjalan otomatis setelah prediksi)
    await tester.tap(find.widgetWithText(Tab, 'Perbandingan'));
    final cmpShown = await waitFor(tester, find.textContaining('model memilih'), seconds: 120);
    await settle(tester);
    final c = entry?.compare;
    check('Perbandingan arsitektur', 'Perbandingan berjalan otomatis tanpa tombol', cmpShown && c != null);
    check('Perbandingan arsitektur', 'Hasil empat arsitektur diterima', c != null && c.models.length == 4,
        c == null ? '' : c.models.map((m) => '${m.label}: ${m.display}').join('; '));
    check('Perbandingan arsitektur', 'Konsensus rata-rata softmax tampil',
        find.text('KONSENSUS RATA-RATA SOFTMAX').evaluate().isNotEmpty,
        c == null ? '' : '${c.display} ${(c.confidence * 100).toStringAsFixed(1)}%');
    check('Perbandingan arsitektur', 'Status kesepakatan tampil', find.textContaining('dari 4 model').evaluate().isNotEmpty);

    // 5. Riwayat
    Navigator.of(tester.element(find.byType(ResultScreen))).pop();
    await settle(tester);
    await tester.tap(find.text('Riwayat'));
    await settle(tester);
    check('Riwayat', 'Hasil tercatat pada riwayat sesi', appState.history.length == 1 && p != null &&
        find.text(p.display).evaluate().isNotEmpty);
    await tester.tap(find.text(p?.display ?? 'x').first);
    final reopened = await waitFor(tester, find.text('Hasil klasifikasi'), seconds: 5);
    await settle(tester);
    check('Riwayat', 'Hasil dari riwayat dapat dibuka kembali tanpa memanggil ulang layanan', reopened);
    Navigator.of(tester.element(find.byType(ResultScreen))).pop();
    await settle(tester);

    // 6. Referensi varietas
    await tester.tap(find.text('Varietas'));
    await settle(tester);
    check('Referensi varietas', 'Empat varietas beserta cirinya tampil',
        ['Crowntail', 'Halfmoon', 'Plakat', 'Veiltail'].every((n) => find.text(n).evaluate().isNotEmpty));

    // 7. Pergantian model dan pemakaian foto apa adanya
    await tester.tap(find.text('Identifikasi'));
    await settle(tester);
    await tester.tap(find.text('MobileNetV3-Large'));
    await settle(tester);
    check('Pergantian model', 'Pilihan model berpindah ke MobileNetV3-Large', appState.selectedModel == 'mobilenetv3');
    await runPhoto(tester, bytes, adjust: false);
    final p2 = appState.history.first.predict;
    check('Pergantian model', 'Hasil memakai model yang dipilih', p2?.modelKey == 'mobilenetv3' &&
        find.text('MobileNetV3-Large').evaluate().isNotEmpty,
        p2 == null ? '' : '${p2.display} ${(p2.confidence * 100).toStringAsFixed(1)}%');
    check('Pergantian model', 'Riwayat bertambah menjadi dua entri', appState.history.length == 2);
    Navigator.of(tester.element(find.byType(ResultScreen))).pop();
    await settle(tester);
    await appState.setModel('resnet50');

    // 8. Pengaturan server
    await tester.tap(find.byTooltip('Pengaturan server'));
    await waitFor(tester, find.text('Uji dan simpan'), seconds: 5);
    await settle(tester);
    await tester.enterText(find.byType(TextField), 'http://10.0.2.2:9');
    await tester.tap(find.text('Uji dan simpan'));
    await waitFor(tester, find.textContaining('Tidak bisa terhubung'), seconds: 15);
    await settle(tester);
    check('Pengaturan server', 'Alamat salah ditolak dengan pesan yang jelas',
        find.textContaining('Tidak bisa terhubung').evaluate().isNotEmpty && appState.server == defaultServer);
    await tester.enterText(find.byType(TextField), defaultServer);
    await tester.tap(find.text('Uji dan simpan'));
    final connected = await waitFor(tester, find.textContaining('Terhubung'), seconds: 15);
    check('Pengaturan server', 'Alamat benar terhubung dan disimpan', connected && appState.server == defaultServer);
    Navigator.of(tester.element(find.text('Uji dan simpan'))).pop();
    await settle(tester);

    // 9. Penanganan masukan tidak valid dan Grad-CAM nonaktif (lewat klien yang sama)
    final api = ApiClient(defaultServer);
    String? err;
    try {
      await api.predict(Uint8List.fromList(utf8.encode('bukan gambar')), 'bukan.jpg', model: 'resnet50', gradcam: false);
    } on ApiException catch (e) {
      err = e.message;
    }
    check('Penanganan galat', 'Berkas bukan gambar ditolak layanan', err != null, err ?? '');
    final noCam = await api.predict(bytes, 'sample.jpg', model: 'resnet50', gradcam: false);
    check('Penanganan galat', 'Grad-CAM nonaktif tidak membangkitkan heatmap', noCam.gradcam == null && noCam.gradcamMs == null);

    // 10. Waktu respons dari sisi aplikasi (10 kali per konfigurasi setelah 1 pemanasan)
    final configs = <(String, bool)>[
      ('resnet50', false), ('convnext', false), ('effnetv2s', false), ('mobilenetv3', false), ('resnet50', true),
    ];
    for (final (model, cam) in configs) {
      await api.predict(bytes, 'sample.jpg', model: model, gradcam: cam);
      final client = <int>[], infer = <double>[], server = <double>[];
      for (var i = 0; i < 10; i++) {
        final s = Stopwatch()..start();
        final r = await api.predict(bytes, 'sample.jpg', model: model, gradcam: cam);
        s.stop();
        client.add(s.elapsedMilliseconds);
        infer.add(r.inferenceMs);
        server.add(r.totalMs ?? r.inferenceMs);
      }
      double med(List<num> xs) {
        final v = xs.map((e) => e.toDouble()).toList()..sort();
        return (v[4] + v[5]) / 2;
      }
      // ignore: avoid_print
      print('[LATENSI] $model gradcam=$cam median inferensi=${med(infer).toStringAsFixed(1)} ms '
          'server=${med(server).toStringAsFixed(1)} ms aplikasi=${med(client).toStringAsFixed(1)} ms '
          'min-maks aplikasi=${client.reduce((a, b) => a < b ? a : b)}-${client.reduce((a, b) => a > b ? a : b)} ms');
    }

    final failed = checks.where((c) => !c.ok).toList();
    // ignore: avoid_print
    print('[RINGKASAN] ${checks.length} pemeriksaan, ${checks.length - failed.length} lolos, ${failed.length} gagal');
    expect(failed.map((c) => '${c.group}: ${c.name}'), isEmpty);
  });
}
