import 'dart:io';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../format.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class ResultScreen extends StatefulWidget {
  const ResultScreen({super.key, required this.entry, required this.upload});

  /// Foto baru: kirim ke /api/predict, lalu /api/compare setelah prediksi selesai.
  factory ResultScreen.start({required Uint8List bytes, required String fileName}) =>
      ResultScreen(entry: HistoryEntry(time: DateTime.now(), thumbnail: bytes, fileName: fileName), upload: bytes);

  /// Membuka ulang hasil dari riwayat tanpa memanggil server lagi.
  factory ResultScreen.fromHistory(HistoryEntry entry) => ResultScreen(entry: entry, upload: null);

  final HistoryEntry entry;
  final Uint8List? upload;

  @override
  State<ResultScreen> createState() => _ResultScreenState();
}

class _ResultScreenState extends State<ResultScreen> {
  String? predictError;
  String? compareError;
  double split = 0.5;

  HistoryEntry get entry => widget.entry;

  @override
  void initState() {
    super.initState();
    final bytes = widget.upload;
    if (bytes == null) return;
    // Dicatat setelah frame pertama: memberi tahu pendengar AppState di tengah
    // proses build (route sedang dibangun) memicu assertion Flutter.
    WidgetsBinding.instance.addPostFrameCallback((_) => appState.addHistory(entry));
    final api = appState.api;
    final model = appState.selectedModel!;
    // Perbandingan baru dijalankan setelah prediksi selesai: kalau paralel,
    // keduanya berebut CPU server dan waktu inferensi yang dilaporkan membengkak.
    api.predict(bytes, entry.fileName, model: model, gradcam: appState.gradcam).then((r) {
      entry.predict = r;
    }).catchError((Object e) {
      predictError = e.toString();
    }).whenComplete(() {
      _changed();
      api.compare(bytes, entry.fileName).then((r) {
        entry.compare = r;
      }).catchError((Object e) {
        compareError = e.toString();
      }).whenComplete(_changed);
    });
  }

  void _changed() {
    appState.touch();
    if (mounted) setState(() {});
  }

  Future<void> _share() async {
    final p = entry.predict;
    if (p == null) return;
    final c = entry.compare;
    final lines = [
      'SiCupang: ${p.display} (${percent(p.confidence)}, model ${p.modelLabel})',
      if (c != null) 'Konsensus ${c.nModels} arsitektur: ${c.display}, ${c.votes[c.className] ?? 0} dari ${c.nModels} model sepakat',
      'Probabilitas: ${p.probabilities.map((e) => '${e.display} ${percent(e.probability)}').join(', ')}',
      'Hasil ini alat bantu identifikasi, bukan penetapan varietas yang final.',
    ];
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/sicupang-${entry.time.millisecondsSinceEpoch}.jpg');
    await file.writeAsBytes(p.gradcam ?? p.analyzed);
    await SharePlus.instance.share(ShareParams(text: lines.join('\n'), files: [XFile(file.path)]));
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Hasil klasifikasi'),
          actions: [
            if (entry.predict != null)
              IconButton(tooltip: 'Bagikan hasil', icon: const Icon(Icons.ios_share), onPressed: _share),
          ],
          bottom: const TabBar(tabs: [Tab(text: 'Hasil'), Tab(text: 'Grad-CAM'), Tab(text: 'Perbandingan')]),
        ),
        body: TabBarView(children: [_resultTab(), _gradcamTab(), _compareTab()]),
      ),
    );
  }

  Widget _waiting(String text) => ListView(
        padding: const EdgeInsets.all(20),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(Radii.area),
            child: Image.memory(entry.thumbnail, height: 260, fit: BoxFit.cover, cacheWidth: 900),
          ),
          const SizedBox(height: 18),
          const LinearProgressIndicator(minHeight: 2, color: Palette.accent, backgroundColor: Palette.line),
          const SizedBox(height: 10),
          Text(text, style: const TextStyle(color: Palette.ink2)),
        ],
      );

  Widget _resultTab() {
    final p = entry.predict;
    if (predictError != null) return ListView(padding: const EdgeInsets.all(20), children: [Notice(predictError!)]);
    if (p == null) return _waiting('Model sedang menganalisis foto...');
    final color = Palette.forClass(p.className);
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(Radii.panel),
              child: Image.memory(p.analyzed, width: 112, height: 112, fit: BoxFit.cover),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Eyebrow('Varietas'),
                  const SizedBox(height: 4),
                  Row(children: [
                    ClassDot(p.className, size: 12),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(p.display,
                          style: TextStyle(fontSize: 30, fontWeight: FontWeight.w600, color: color, height: 1.1)),
                    ),
                  ]),
                  const SizedBox(height: 6),
                  Text('keyakinan ${percent(p.confidence)}', style: mono(size: 14)),
                  Text(p.modelLabel, style: const TextStyle(color: Palette.ink2)),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        for (final w in p.warnings) ...[Notice(w), const SizedBox(height: 8)],
        const SizedBox(height: 4),
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Ciri varietas'),
              const SizedBox(height: 6),
              Text(p.description, style: const TextStyle(fontSize: 15, height: 1.45)),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Probabilitas tiap kelas'),
              const SizedBox(height: 8),
              ProbabilityBars(p.probabilities, highlight: p.className),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Data'),
              const SizedBox(height: 4),
              DataRow2('Model', p.modelLabel),
              DataRow2('macro-F1 evaluasi', pct(p.modelMacroF1)),
              DataRow2('Kelas kedua', '${p.runnerUp.display} ${percent(p.runnerUp.probability)}'),
              DataRow2('Waktu inferensi', ms(p.inferenceMs)),
              if (p.gradcamMs != null) DataRow2('Waktu Grad-CAM', ms(p.gradcamMs)),
              DataRow2('Waktu di server', ms(p.totalMs)),
              DataRow2('Cakupan area foto', percent(p.crop.coverage)),
            ],
          ),
        ),
        const SizedBox(height: 12),
        const Text(
          'Hasil ini alat bantu identifikasi, bukan penetapan varietas yang final. '
          'Baca bersama probabilitas, Grad-CAM, dan perbandingan antar model.',
          style: TextStyle(fontSize: 13, height: 1.4, color: Palette.ink3),
        ),
      ],
    );
  }

  Widget _gradcamTab() {
    final p = entry.predict;
    if (predictError != null) return ListView(padding: const EdgeInsets.all(20), children: [Notice(predictError!)]);
    if (p == null) return _waiting('Menunggu hasil model...');
    if (p.gradcam == null) {
      return ListView(padding: const EdgeInsets.all(20), children: const [
        Notice('Grad-CAM dimatikan untuk analisis ini. Nyalakan di layar Identifikasi lalu analisis ulang.',
            tone: NoticeTone.info),
      ]);
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
      children: [
        const Text(
          'Geser pembatas untuk membandingkan potongan yang dianalisis dengan peta panasnya. '
          'Warna merah menandai area yang paling memengaruhi keputusan.',
          style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
        ),
        const SizedBox(height: 14),
        AspectRatio(
          aspectRatio: 1,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(Radii.area),
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.memory(p.gradcam!, fit: BoxFit.cover, gaplessPlayback: true),
                ClipRect(
                  clipper: _LeftPart(split),
                  child: Image.memory(p.analyzed, fit: BoxFit.cover, gaplessPlayback: true),
                ),
                Align(
                  alignment: Alignment(split * 2 - 1, 0),
                  child: Container(width: 2, color: Colors.white),
                ),
              ],
            ),
          ),
        ),
        Slider(
          value: split,
          onChanged: (v) => setState(() => split = v),
          activeColor: Palette.accent,
          inactiveColor: Palette.line2,
          semanticFormatterCallback: (v) => 'Pembatas ${(v * 100).round()} persen',
        ),
        const Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [Eyebrow('Foto'), Eyebrow('Grad-CAM')],
        ),
        const SizedBox(height: 18),
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Foto asli dan area yang dianalisis'),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(Radii.panel),
                child: Image.memory(p.original, fit: BoxFit.contain),
              ),
              const SizedBox(height: 10),
              DataRow2('Lapisan target', p.targetLayer),
              DataRow2('Cakupan area foto', percent(p.crop.coverage)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _compareTab() {
    final c = entry.compare;
    if (compareError != null) return ListView(padding: const EdgeInsets.all(20), children: [Notice(compareError!)]);
    if (c == null) return _waiting('Menjalankan seluruh arsitektur pada foto yang sama...');
    final agree = c.votes[c.className] ?? 0;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
      children: [
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Eyebrow('Konsensus rata-rata softmax'),
              const SizedBox(height: 6),
              Row(children: [
                ClassDot(c.className, size: 12),
                const SizedBox(width: 8),
                Text(c.display,
                    style: TextStyle(fontSize: 26, fontWeight: FontWeight.w600, color: Palette.forClass(c.className))),
                const Spacer(),
                Text(percent(c.confidence), style: mono(size: 15)),
              ]),
              const SizedBox(height: 4),
              Text('$agree dari ${c.nModels} model memilih ${c.display}',
                  style: const TextStyle(color: Palette.ink2)),
              const SizedBox(height: 12),
              ProbabilityBars(c.meanProbabilities, highlight: c.className),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (c.split)
          const Notice('Model terbelah: tidak ada varietas yang dipilih mayoritas jelas. '
              'Foto ini kemungkinan berada di batas antarvarietas atau sudut fotonya menyulitkan.'),
        if (!c.split && !c.unanimous)
          const Notice('Tidak semua model sepakat. Perlakukan hasil ini dengan hati-hati.'),
        for (final w in c.warnings) ...[const SizedBox(height: 8), Notice(w)],
        const SizedBox(height: 14),
        const Eyebrow('Per arsitektur'),
        const SizedBox(height: 8),
        for (final m in c.models)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: SectionCard(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(m.label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                      ),
                      ClassDot(m.className),
                      const SizedBox(width: 6),
                      Text('${m.display} ${percent(m.confidence)}', style: mono(size: 13)),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text('macro-F1 ${pct(m.macroF1)}  ·  inferensi ${ms(m.inferenceMs)}',
                      style: mono(size: 12, color: Palette.ink2)),
                  const SizedBox(height: 8),
                  ProbabilityBars(m.probabilities, highlight: m.className, dense: true),
                ],
              ),
            ),
          ),
        DataRow2('Waktu total di server', ms(c.totalMs)),
      ],
    );
  }
}

/// Menampilkan bagian kiri gambar selebar [fraction] dari lebar penampil.
class _LeftPart extends CustomClipper<Rect> {
  _LeftPart(this.fraction);
  final double fraction;

  @override
  Rect getClip(Size size) => Rect.fromLTWH(0, 0, size.width * fraction, size.height);

  @override
  bool shouldReclip(_LeftPart old) => old.fraction != fraction;
}
