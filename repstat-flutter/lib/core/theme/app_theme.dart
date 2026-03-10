import 'package:flutter/cupertino.dart';

import 'app_colors.dart';

CupertinoThemeData buildCupertinoTheme() {
  return const CupertinoThemeData(
    brightness: Brightness.dark,
    primaryColor: AppColors.accent,
    scaffoldBackgroundColor: AppColors.background,
    barBackgroundColor: Color(0x66000000),
    textTheme: CupertinoTextThemeData(
      primaryColor: AppColors.accent,
      textStyle: TextStyle(
        color: AppColors.textPrimary,
        fontSize: 16,
        fontFamily: 'Oswald',
        fontWeight: FontWeight.w400,
      ),
      navTitleTextStyle: TextStyle(
        color: AppColors.textPrimary,
        fontSize: 18,
        fontFamily: 'Oswald',
        fontWeight: FontWeight.w600,
      ),
      navLargeTitleTextStyle: TextStyle(
        color: AppColors.textPrimary,
        fontSize: 32,
        fontFamily: 'Oswald',
        fontWeight: FontWeight.w700,
      ),
      tabLabelTextStyle: TextStyle(
        color: AppColors.textMuted,
        fontSize: 11,
        fontFamily: 'Oswald',
        fontWeight: FontWeight.w500,
      ),
      actionTextStyle: TextStyle(
        color: AppColors.accent,
        fontSize: 16,
        fontFamily: 'Oswald',
        fontWeight: FontWeight.w600,
      ),
    ),
  );
}
