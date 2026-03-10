import 'package:flutter/material.dart';

@immutable
class RepStatColors extends ThemeExtension<RepStatColors> {
  const RepStatColors({
    required this.activeSet,
    required this.restTimer,
    required this.accentSurface,
  });

  final Color activeSet;
  final Color restTimer;
  final Color accentSurface;

  static const light = RepStatColors(
    activeSet: Color(0xFF0F766E),
    restTimer: Color(0xFFEA580C),
    accentSurface: Color(0xFFF1F5F9),
  );

  static const dark = RepStatColors(
    activeSet: Color(0xFF5EEAD4),
    restTimer: Color(0xFFF97316),
    accentSurface: Color(0xFF000000),
  );

  @override
  ThemeExtension<RepStatColors> copyWith({
    Color? activeSet,
    Color? restTimer,
    Color? accentSurface,
  }) {
    return RepStatColors(
      activeSet: activeSet ?? this.activeSet,
      restTimer: restTimer ?? this.restTimer,
      accentSurface: accentSurface ?? this.accentSurface,
    );
  }

  @override
  ThemeExtension<RepStatColors> lerp(
    ThemeExtension<RepStatColors>? other,
    double t,
  ) {
    if (other is! RepStatColors) {
      return this;
    }

    return RepStatColors(
      activeSet: Color.lerp(activeSet, other.activeSet, t) ?? activeSet,
      restTimer: Color.lerp(restTimer, other.restTimer, t) ?? restTimer,
      accentSurface:
          Color.lerp(accentSurface, other.accentSurface, t) ?? accentSurface,
    );
  }
}

ThemeData buildLightTheme() {
  const seed = Color(0xFF0F172A);
  final colorScheme = ColorScheme.fromSeed(
    seedColor: seed,
    brightness: Brightness.light,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: const Color(0xFFF8FAFC),
    appBarTheme: AppBarTheme(
      backgroundColor: colorScheme.surface,
      foregroundColor: colorScheme.onSurface,
      elevation: 0,
    ),
    extensions: const [RepStatColors.light],
  );
}

ThemeData buildDarkTheme() {
  const seed = Color(0xFF38BDF8);
  final colorScheme = ColorScheme.fromSeed(
    seedColor: seed,
    brightness: Brightness.dark,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: const Color(0xFF000000),
    appBarTheme: AppBarTheme(
      backgroundColor: const Color(0xFF000000),
      foregroundColor: colorScheme.onSurface,
      elevation: 0,
    ),
    extensions: const [RepStatColors.dark],
  );
}
