import 'package:flutter/material.dart';

Color getRirColor(int? rir, {required Brightness brightness}) {
  final base = switch (rir) {
    0 => Colors.red,
    1 => Colors.orange,
    2 => Colors.yellow,
    _ => rir == null ? Colors.grey : Colors.green,
  };

  final opacity = brightness == Brightness.dark ? 0.85 : 0.75;
  return base.withOpacity(opacity);
}
