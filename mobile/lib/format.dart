// Angka ditulis dengan koma desimal, konsisten dengan "97,06%" di naskah dan versi web.

String idNumber(String value) => value.replaceFirst('.', ',');

String percent(double fraction, {int digits = 1}) => '${idNumber((fraction * 100).toStringAsFixed(digits))}%';

/// Untuk metrik yang sudah dalam satuan persen (mis. macro-F1 97.06).
String pct(double value, {int digits = 2}) => '${idNumber(value.toStringAsFixed(digits))}%';

String ms(double? value) {
  if (value == null) return '-';
  if (value >= 1000) return '${idNumber((value / 1000).toStringAsFixed(2))} s';
  return '${value.round()} ms';
}

String clock(DateTime t) =>
    '${t.hour.toString().padLeft(2, '0')}.${t.minute.toString().padLeft(2, '0')}';
