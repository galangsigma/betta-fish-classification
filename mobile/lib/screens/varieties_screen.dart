import 'package:material_ui/material_ui.dart';

import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class VarietiesScreen extends StatelessWidget {
  const VarietiesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Varietas')),
      body: ListenableBuilder(
        listenable: appState,
        builder: (context, _) => ListView(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
          children: [
            const Text(
              'Empat kelas yang dikenali model, beserta ciri pembeda utamanya. '
              'Pembeda terletak pada bentuk dan bukaan sirip ekor.',
              style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
            ),
            const SizedBox(height: 16),
            for (final c in appState.classes)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: SectionCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        ClassDot(c.className, size: 12),
                        const SizedBox(width: 10),
                        Text(c.display,
                            style: TextStyle(
                                fontSize: 20, fontWeight: FontWeight.w600, color: Palette.forClass(c.className))),
                      ]),
                      const SizedBox(height: 8),
                      Text(c.description, style: const TextStyle(fontSize: 15, height: 1.45)),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 6),
            const Notice(
              'Halfmoon dan Plakat paling sering tertukar, terutama bila sirip tidak mengembang saat difoto. '
              'Foto ikan dari samping dengan sirip terbuka penuh memberi hasil paling andal.',
              tone: NoticeTone.info,
            ),
          ],
        ),
      ),
    );
  }
}
