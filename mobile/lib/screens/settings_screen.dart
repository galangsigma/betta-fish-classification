import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  late final controller = TextEditingController(text: appState.server);
  bool testing = false;
  String? message;
  bool ok = false;

  Future<void> _test() async {
    setState(() {
      testing = true;
      message = null;
    });
    try {
      final h = await ApiClient(controller.text.trim()).health();
      ok = true;
      message = 'Terhubung. Perangkat server: ${h.device}. Model siap: ${h.modelsAvailable.join(', ')}.'
          '${h.modelsMissing.isEmpty ? '' : ' Tidak tersedia: ${h.modelsMissing.join(', ')}.'}';
      await appState.setServer(controller.text);
    } on ApiException catch (e) {
      ok = false;
      message = e.message;
    } finally {
      if (mounted) setState(() => testing = false);
    }
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pengaturan server')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        children: [
          const Text(
            'Model dijalankan di layanan inferensi SiCupang (FastAPI). Isi alamat layanan tersebut.',
            style: TextStyle(fontSize: 15, height: 1.45, color: Palette.ink2),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: controller,
            keyboardType: TextInputType.url,
            autocorrect: false,
            decoration: const InputDecoration(labelText: 'Alamat server', hintText: 'http://192.168.1.10:8000'),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              ActionChip(
                label: const Text('Emulator: 10.0.2.2:8000'),
                onPressed: () => setState(() => controller.text = defaultServer),
              ),
            ],
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: testing ? null : _test,
            child: Text(testing ? 'Menguji...' : 'Uji dan simpan'),
          ),
          if (message != null) ...[
            const SizedBox(height: 14),
            Notice(message!, tone: ok ? NoticeTone.info : NoticeTone.warn),
          ],
          const SizedBox(height: 22),
          const Eyebrow('Petunjuk'),
          const SizedBox(height: 8),
          const Text(
            'Emulator Android: pakai http://10.0.2.2:8000.\n'
            'HP sungguhan di Wi-Fi yang sama dengan laptop: pakai alamat IP laptop, misalnya '
            'http://192.168.1.10:8000, dan jalankan backend dengan --host 0.0.0.0.\n'
            'Server daring: pakai alamat https layanan yang sudah di-deploy.',
            style: TextStyle(fontSize: 14, height: 1.5, color: Palette.ink2),
          ),
        ],
      ),
    );
  }
}
