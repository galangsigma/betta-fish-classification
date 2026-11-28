// Sistem visual SiCupang, diturunkan dari app/DESIGN.md (versi web):
// netral hangat + satu aksen hijau, pemisah garis 1px, tanpa bayangan.
import 'package:material_ui/material_ui.dart';
import 'package:google_fonts/google_fonts.dart';

class Palette {
  static const paper = Color(0xFFF3F2ED);
  static const paper2 = Color(0xFFEBE9E2);
  static const card = Color(0xFFFFFFFF);
  static const ink = Color(0xFF14150F);
  static const ink2 = Color(0xFF55564E);
  static const ink3 = Color(0xFF66675E);
  static const line = Color(0xFFE2E1D9);
  static const line2 = Color(0xFFCDCCC2);
  static const accent = Color(0xFF5A9430);
  static const accent2 = Color(0xFF48771F);
  static const accentSoft = Color(0xFFEEF3E6);
  static const warn = Color(0xFF8A6D20);
  static const warnSoft = Color(0xFFF6F0DC);

  // Satu warna per kelas: membawa data, bukan hiasan.
  static const classColor = {
    'crowntail': Color(0xFFA8552F),
    'halfmoon': Color(0xFF2F6B7A),
    'plakat': Color(0xFF8A6D20),
    'veiltail': Color(0xFF6B5B86),
  };

  static Color forClass(String name) => classColor[name] ?? ink2;
}

class Radii {
  static const thumb = 8.0;
  static const panel = 12.0;
  static const area = 16.0;
  static const card = 20.0;
}

TextStyle mono({double size = 13, FontWeight weight = FontWeight.w500, Color color = Palette.ink}) =>
    GoogleFonts.jetBrainsMono(fontSize: size, fontWeight: weight, color: color);

/// Label kecil uppercase ber-tracking lebar, penanda "keterangan teknis".
TextStyle eyebrow({Color color = Palette.ink3}) => GoogleFonts.outfit(
      fontSize: 11,
      fontWeight: FontWeight.w600,
      letterSpacing: 1.8,
      color: color,
    );

ThemeData buildTheme() {
  final base = ThemeData(useMaterial3: true, brightness: Brightness.light);
  final text = GoogleFonts.outfitTextTheme(base.textTheme).apply(
    bodyColor: Palette.ink,
    displayColor: Palette.ink,
  );
  const pill = StadiumBorder();
  return base.copyWith(
    scaffoldBackgroundColor: Palette.paper,
    colorScheme: const ColorScheme.light(
      primary: Palette.accent,
      onPrimary: Colors.white,
      secondary: Palette.accent2,
      surface: Palette.paper,
      onSurface: Palette.ink,
      outline: Palette.line2,
      outlineVariant: Palette.line,
    ),
    textTheme: text,
    appBarTheme: AppBarTheme(
      backgroundColor: Palette.paper,
      foregroundColor: Palette.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: GoogleFonts.outfit(fontSize: 20, fontWeight: FontWeight.w600, color: Palette.ink),
    ),
    cardTheme: const CardThemeData(
      color: Palette.card,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(Radii.card)),
        side: BorderSide(color: Palette.line),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Palette.ink,
        foregroundColor: Palette.paper,
        shape: pill,
        minimumSize: const Size(48, 52),
        textStyle: GoogleFonts.outfit(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Palette.ink,
        side: const BorderSide(color: Palette.line2),
        shape: pill,
        minimumSize: const Size(48, 52),
        textStyle: GoogleFonts.outfit(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: Palette.accent2, shape: pill),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: Palette.card,
      selectedColor: Palette.accentSoft,
      side: const BorderSide(color: Palette.line2),
      shape: pill,
      labelStyle: GoogleFonts.outfit(fontSize: 14, color: Palette.ink),
      showCheckmark: false,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Palette.paper,
      indicatorColor: Palette.accentSoft,
      elevation: 0,
      labelTextStyle: WidgetStatePropertyAll(GoogleFonts.outfit(fontSize: 12, fontWeight: FontWeight.w500)),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: Palette.ink,
      unselectedLabelColor: Palette.ink3,
      indicatorColor: Palette.accent,
      dividerColor: Palette.line,
      labelStyle: GoogleFonts.outfit(fontSize: 15, fontWeight: FontWeight.w600),
      unselectedLabelStyle: GoogleFonts.outfit(fontSize: 15, fontWeight: FontWeight.w500),
    ),
    dividerTheme: const DividerThemeData(color: Palette.line, thickness: 1, space: 1),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: Palette.card,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(Radii.panel)),
        borderSide: BorderSide(color: Palette.line2),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.all(Radius.circular(Radii.panel)),
        borderSide: BorderSide(color: Palette.line2),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : Palette.ink3),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Palette.accent : Palette.paper2),
      trackOutlineColor: const WidgetStatePropertyAll(Palette.line2),
    ),
  );
}
