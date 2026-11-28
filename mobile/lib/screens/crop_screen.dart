import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import '../widgets.dart';
import 'result_screen.dart';

/// Sisi kotak keluaran, cukup di atas 224 px supaya detail tidak hilang.
const _out = 640.0;

/// Fraksi sisi yang lolos dari Resize(224 x 1,14) lalu CenterCrop(224).
/// Harus sama dengan RESIZE_RATIO di backend/app/config.py.
const _safeFraction = 1 / 1.14;

/// Pemilih area analisis (geser dan cubit pada kotak persegi).
///
/// Model selalu memakai potongan persegi di tengah foto; pada foto 4:3 hanya
/// sekitar 58% luasnya yang dianalisis. Kalau ujung ekor jatuh di luar potongan,
/// pembeda utama antarvarietas hilang. Di sini pengguna menentukan sendiri area
/// yang dikirim. Zoom di bawah "isi kotak" diizinkan agar ikan yang lebar tetap
/// masuk seluruhnya, dengan bantalan abu-abu yang diberitahukan ke pengguna.
class CropScreen extends StatefulWidget {
  const CropScreen({super.key, required this.bytes, required this.fileName});
  final Uint8List bytes;
  final String fileName;

  @override
  State<CropScreen> createState() => _CropScreenState();
}

class _CropScreenState extends State<CropScreen> {
  ui.Image? image;
  double scale = 1;
  Offset offset = Offset.zero;
  double _startScale = 1;
  Offset _startOffset = Offset.zero;
  Offset _startFocal = Offset.zero;
  bool busy = false;

  double get coverScale => math.max(_out / image!.width, _out / image!.height);
  double get fitScale => math.min(_out / image!.width, _out / image!.height);

  @override
  void initState() {
    super.initState();
    ui.decodeImageFromList(widget.bytes, (img) {
      if (!mounted) return;
      setState(() {
        image = img;
        _setScale(coverScale);
      });
    });
  }

  void _setScale(double s) {
    scale = s;
    offset = Offset((_out - image!.width * s) / 2, (_out - image!.height * s) / 2);
  }

  bool get padded {
    final w = image!.width * scale, h = image!.height * scale;
    return offset.dx > 0.5 || offset.dy > 0.5 || offset.dx + w < _out - 0.5 || offset.dy + h < _out - 0.5;
  }

  Future<void> _confirm({required bool useCrop}) async {
    setState(() => busy = true);
    Uint8List bytes = widget.bytes;
    String name = widget.fileName;
    if (useCrop) {
      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder);
      _paintCrop(canvas, image!, scale, offset);
      final out = await recorder.endRecording().toImage(_out.toInt(), _out.toInt());
      final data = await out.toByteData(format: ui.ImageByteFormat.png);
      bytes = data!.buffer.asUint8List();
      final base = widget.fileName.replaceFirst(RegExp(r'\.[^.]+$'), '');
      name = '${base.isEmpty ? 'foto' : base}-area.png';
    }
    if (!mounted) return;
    Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => ResultScreen.start(bytes: bytes, fileName: name)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pilih area analisis')),
      body: image == null
          ? const Center(child: CircularProgressIndicator(color: Palette.accent))
          : SafeArea(
              child: Column(
                children: [
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
                      children: [
                        const Text(
                          'Geser dan cubit foto sampai seluruh tubuh dan ekor berada di dalam garis putus-putus. '
                          'Bagian di luar garis tidak ikut dianalisis model.',
                          style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
                        ),
                        const SizedBox(height: 14),
                        LayoutBuilder(builder: (context, c) {
                          final side = c.maxWidth;
                          final k = side / _out;
                          return ClipRRect(
                            borderRadius: BorderRadius.circular(Radii.area),
                            child: SizedBox(
                              width: side,
                              height: side,
                              child: GestureDetector(
                                onScaleStart: (d) {
                                  _startScale = scale;
                                  _startOffset = offset;
                                  _startFocal = d.localFocalPoint / k;
                                },
                                onScaleUpdate: (d) {
                                  final s = (_startScale * d.scale).clamp(fitScale, coverScale * 4);
                                  final anchor = (_startFocal - _startOffset) / _startScale;
                                  setState(() {
                                    scale = s;
                                    offset = d.localFocalPoint / k - anchor * s;
                                  });
                                },
                                child: CustomPaint(painter: _CropPainter(image!, scale, offset)),
                              ),
                            ),
                          );
                        }),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            ChoiceChip(
                              label: const Text('Isi kotak'),
                              selected: (scale - coverScale).abs() < 1e-6,
                              onSelected: (_) => setState(() => _setScale(coverScale)),
                            ),
                            const SizedBox(width: 8),
                            ChoiceChip(
                              label: const Text('Seluruh foto'),
                              selected: (scale - fitScale).abs() < 1e-6,
                              onSelected: (_) => setState(() => _setScale(fitScale)),
                            ),
                          ],
                        ),
                        if (padded) ...[
                          const SizedBox(height: 12),
                          const Notice('Bagian abu-abu adalah bantalan, bukan bagian foto. '
                              'Bantalan yang terlalu luas memperkecil ikan dan bisa menurunkan akurasi.'),
                        ],
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                    decoration: const BoxDecoration(border: Border(top: BorderSide(color: Palette.line))),
                    child: Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: busy ? null : () => _confirm(useCrop: false),
                            child: const Text('Foto apa adanya'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: FilledButton(
                            onPressed: busy ? null : () => _confirm(useCrop: true),
                            child: const Text('Analisis area ini'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

void _paintCrop(Canvas canvas, ui.Image image, double scale, Offset offset) {
  canvas.drawRect(const Rect.fromLTWH(0, 0, _out, _out), Paint()..color = const Color(0xFF808080));
  canvas.drawImageRect(
    image,
    Rect.fromLTWH(0, 0, image.width.toDouble(), image.height.toDouble()),
    Rect.fromLTWH(offset.dx, offset.dy, image.width * scale, image.height * scale),
    Paint()..filterQuality = FilterQuality.high,
  );
}

class _CropPainter extends CustomPainter {
  _CropPainter(this.image, this.scale, this.offset);
  final ui.Image image;
  final double scale;
  final Offset offset;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / _out);
    _paintCrop(canvas, image, scale, offset);

    // Area di luar potongan tengah yang benar-benar dipakai model diredupkan.
    const inset = _out * (1 - _safeFraction) / 2;
    const safe = Rect.fromLTRB(inset, inset, _out - inset, _out - inset);
    final dim = Path()
      ..addRect(const Rect.fromLTWH(0, 0, _out, _out))
      ..addRect(safe)
      ..fillType = PathFillType.evenOdd;
    canvas.drawPath(dim, Paint()..color = const Color(0x66000000));

    final dash = Paint()
      ..color = Colors.white
      ..strokeWidth = 3
      ..style = PaintingStyle.stroke;
    const len = 18.0, gap = 12.0;
    for (final edge in [
      [safe.topLeft, safe.topRight],
      [safe.topRight, safe.bottomRight],
      [safe.bottomRight, safe.bottomLeft],
      [safe.bottomLeft, safe.topLeft],
    ]) {
      final a = edge[0], b = edge[1];
      final total = (b - a).distance;
      final dir = (b - a) / total;
      for (double t = 0; t < total; t += len + gap) {
        canvas.drawLine(a + dir * t, a + dir * math.min(t + len, total), dash);
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_CropPainter old) => old.scale != scale || old.offset != offset || old.image != image;
}
