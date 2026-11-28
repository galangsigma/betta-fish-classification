import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'result_screen.dart';

class HistoryScreen extends StatelessWidget {
  const HistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Riwayat'),
        actions: [
          ListenableBuilder(
            listenable: appState,
            builder: (_, _) => appState.history.isEmpty
                ? const SizedBox.shrink()
                : TextButton(onPressed: appState.clearHistory, child: const Text('Hapus')),
          ),
        ],
      ),
      body: ListenableBuilder(
        listenable: appState,
        builder: (context, _) {
          if (appState.history.isEmpty) {
            return const Padding(
              padding: EdgeInsets.all(20),
              child: Text(
                'Belum ada foto yang dianalisis. Riwayat hanya tersimpan selama aplikasi terbuka; '
                'foto tidak disimpan di server maupun di HP.',
                style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
            itemCount: appState.history.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (context, i) {
              final e = appState.history[i];
              final p = e.predict;
              return SectionCard(
                padding: EdgeInsets.zero,
                child: InkWell(
                  borderRadius: BorderRadius.circular(Radii.card),
                  onTap: () =>
                      Navigator.of(context).push(MaterialPageRoute(builder: (_) => ResultScreen.fromHistory(e))),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(Radii.thumb),
                          child: Image.memory(p?.analyzed ?? e.thumbnail,
                              width: 64, height: 64, fit: BoxFit.cover, cacheWidth: 192),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (p == null)
                                const Text('Sedang dianalisis atau gagal', style: TextStyle(color: Palette.ink2))
                              else
                                Row(children: [
                                  ClassDot(p.className),
                                  const SizedBox(width: 8),
                                  Text(p.display, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                                  const SizedBox(width: 8),
                                  Text(percent(p.confidence), style: mono(size: 13, color: Palette.ink2)),
                                ]),
                              const SizedBox(height: 2),
                              Text('${clock(e.time)}  ·  ${p?.modelLabel ?? ''}',
                                  style: mono(size: 12, color: Palette.ink3)),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right, color: Palette.ink3),
                      ],
                    ),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
