import 'package:material_ui/material_ui.dart';

import 'screens/history_screen.dart';
import 'screens/identify_screen.dart';
import 'screens/varieties_screen.dart';
import 'state.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  appState.init();
  runApp(const SiCupangApp());
}

class SiCupangApp extends StatelessWidget {
  const SiCupangApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SiCupang',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      home: const HomeShell(),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int index = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: index,
        children: const [IdentifyScreen(), HistoryScreen(), VarietiesScreen()],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: Palette.line))),
        child: NavigationBar(
          selectedIndex: index,
          onDestinationSelected: (i) => setState(() => index = i),
          destinations: const [
            NavigationDestination(
                icon: Icon(Icons.center_focus_weak_outlined), selectedIcon: Icon(Icons.center_focus_weak), label: 'Identifikasi'),
            NavigationDestination(icon: Icon(Icons.history), label: 'Riwayat'),
            NavigationDestination(icon: Icon(Icons.menu_book_outlined), selectedIcon: Icon(Icons.menu_book), label: 'Varietas'),
          ],
        ),
      ),
    );
  }
}
