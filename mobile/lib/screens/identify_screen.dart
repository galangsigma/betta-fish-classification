import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'crop_screen.dart';
import 'settings_screen.dart';

class IdentifyScreen extends StatelessWidget {
  const IdentifyScreen({super.key});

  Future<void> _pick(BuildContext context, ImageSource source) async {
    final XFile? file;
    try {
      // Batas sisi 2048 px: cukup jauh di atas 224 px masukan model,
      // dan plugin sekaligus meluruskan orientasi EXIF.
      file = await ImagePicker().pickImage(source: source, maxWidth: 2048, maxHeight: 2048, imageQuality: 92);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Foto tidak bisa dibuka: $e')));
      }
      return;
    }
    if (file == null || !context.mounted) return;
    final bytes = await file.readAsBytes();
    if (!context.mounted) return;
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => CropScreen(bytes: bytes, fileName: file!.name)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('SiCupang'),
        actions: [
          IconButton(
            tooltip: 'Pengaturan server',
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SettingsScreen())),
          ),
        ],
      ),
      body: ListenableBuilder(
        listenable: appState,
        builder: (context, _) {
          final ready = appState.selected != null && appState.connectionError == null;
          return RefreshIndicator(
            onRefresh: appState.refresh,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
              children: [
                const Eyebrow('Identifikasi varietas'),
                const SizedBox(height: 8),
                Text.rich(
                  TextSpan(children: [
                    const TextSpan(text: 'Kenali varietas cupang dari '),
                    TextSpan(text: 'fotonya.', style: TextStyle(color: Palette.accent)),
                  ]),
                  style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w600, height: 1.1),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Crowntail, Halfmoon, Plakat, atau Veiltail. Model dilatih pada 1.278 foto ikan cupang dari pasar daring.',
                  style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
                ),
                const SizedBox(height: 22),
                if (appState.connectionError != null) ...[
                  Notice(appState.connectionError!),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: () =>
                        Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SettingsScreen())),
                    child: const Text('Atur alamat server'),
                  ),
                  const SizedBox(height: 22),
                ],
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: ready ? () => _pick(context, ImageSource.camera) : null,
                        icon: const Icon(Icons.photo_camera_outlined),
                        label: const Text('Kamera'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: ready ? () => _pick(context, ImageSource.gallery) : null,
                        icon: const Icon(Icons.photo_library_outlined),
                        label: const Text('Galeri'),
                      ),
                    ),
                  ],
                ),
                if (appState.loading) ...[
                  const SizedBox(height: 16),
                  const LinearProgressIndicator(minHeight: 2, color: Palette.accent, backgroundColor: Palette.line),
                ],
                const SizedBox(height: 26),
                const Eyebrow('Model'),
                const SizedBox(height: 10),
                for (final m in appState.catalog)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: _ModelTile(
                      label: m.label,
                      detail: m.available
                          ? 'macro-F1 ${pct(m.macroF1)}  ·  CPU ${ms(m.cpuMs)}  ·  ${idNumber(m.sizeMb.toStringAsFixed(1))} MB'
                          : 'checkpoint tidak ada di server',
                      selected: m.key == appState.selectedModel,
                      enabled: m.available,
                      onTap: () => appState.setModel(m.key),
                    ),
                  ),
                const SizedBox(height: 8),
                SectionCard(
                  padding: const EdgeInsets.fromLTRB(18, 6, 8, 6),
                  child: SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Tampilkan Grad-CAM', style: TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: const Text('Peta panas area foto yang paling memengaruhi keputusan model.',
                        style: TextStyle(color: Palette.ink2)),
                    value: appState.gradcam,
                    onChanged: appState.setGradcam,
                  ),
                ),
                const SizedBox(height: 16),
                const Notice(
                  'Sistem hanya mengenal empat varietas. Foto ikan lain atau varietas lain tetap akan dimasukkan '
                  'ke salah satu dari empat kelas, jadi periksa tingkat keyakinan dan perbandingan antar model.',
                  tone: NoticeTone.info,
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ModelTile extends StatelessWidget {
  const _ModelTile({
    required this.label,
    required this.detail,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });
  final String label;
  final String detail;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? Palette.accentSoft : Palette.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.panel),
        side: BorderSide(color: selected ? Palette.accent : Palette.line),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.panel),
        onTap: enabled ? onTap : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label,
                        style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                            color: enabled ? Palette.ink : Palette.ink3)),
                    const SizedBox(height: 2),
                    Text(detail, style: mono(size: 12, color: Palette.ink2)),
                  ],
                ),
              ),
              if (selected) const Icon(Icons.check, color: Palette.accent2, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}
