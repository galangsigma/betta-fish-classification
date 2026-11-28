// Komponen kecil yang dipakai di beberapa layar.
import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'format.dart';
import 'theme.dart';

class SectionCard extends StatelessWidget {
  const SectionCard({super.key, required this.child, this.padding = const EdgeInsets.all(18)});
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Card(child: Padding(padding: padding, child: child));
}

class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.color = Palette.ink3});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(), style: eyebrow(color: color));
}

/// Kotak peringatan: ketidakpastian ditampilkan, bukan disembunyikan.
class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.tone = NoticeTone.warn});
  final String text;
  final NoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final warn = tone == NoticeTone.warn;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: warn ? Palette.warnSoft : Palette.paper2,
        borderRadius: BorderRadius.circular(Radii.panel),
        border: Border.all(color: warn ? const Color(0xFFE5D9B0) : Palette.line),
      ),
      child: Text(text, style: TextStyle(fontSize: 14, height: 1.4, color: warn ? const Color(0xFF5E4A12) : Palette.ink2)),
    );
  }
}

enum NoticeTone { warn, info }

class ClassDot extends StatelessWidget {
  const ClassDot(this.className, {super.key, this.size = 10});
  final String className;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: Palette.forClass(className), shape: BoxShape.circle),
      );
}

/// Empat bar probabilitas, urut sesuai kelas training.
class ProbabilityBars extends StatelessWidget {
  const ProbabilityBars(this.probabilities, {super.key, this.highlight, this.dense = false});
  final List<ClassProbability> probabilities;
  final String? highlight;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final p in probabilities)
          Padding(
            padding: EdgeInsets.symmetric(vertical: dense ? 3 : 6),
            child: Row(
              children: [
                SizedBox(
                  width: dense ? 78 : 92,
                  child: Text(
                    p.display,
                    style: TextStyle(
                      fontSize: dense ? 13 : 15,
                      fontWeight: p.className == highlight ? FontWeight.w600 : FontWeight.w400,
                      color: p.className == highlight ? Palette.ink : Palette.ink2,
                    ),
                  ),
                ),
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: Stack(
                      children: [
                        Container(height: dense ? 6 : 10, color: Palette.paper2),
                        TweenAnimationBuilder<double>(
                          tween: Tween(begin: 0, end: p.probability),
                          duration: const Duration(milliseconds: 700),
                          curve: Curves.easeOutCubic,
                          builder: (_, v, _) => FractionallySizedBox(
                            widthFactor: v.clamp(0.0, 1.0),
                            child: Container(height: dense ? 6 : 10, color: Palette.forClass(p.className)),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                SizedBox(
                  width: dense ? 56 : 64,
                  child: Text(percent(p.probability), textAlign: TextAlign.right, style: mono(size: dense ? 12 : 13)),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Baris label + nilai angka untuk panel data.
class DataRow2 extends StatelessWidget {
  const DataRow2(this.label, this.value, {super.key});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: Text(label, style: const TextStyle(fontSize: 14, color: Palette.ink2))),
            const SizedBox(width: 12),
            Flexible(child: Text(value, textAlign: TextAlign.right, style: mono())),
          ],
        ),
      );
}
