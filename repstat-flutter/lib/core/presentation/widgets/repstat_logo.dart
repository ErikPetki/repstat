import 'package:flutter/cupertino.dart';

import '../../theme/app_colors.dart';

class RepstatLogo extends StatelessWidget {
  const RepstatLogo({
    super.key,
    this.size = 28,
    this.showText = true,
    this.textStyle,
  });

  final double size;
  final bool showText;
  final TextStyle? textStyle;

  @override
  Widget build(BuildContext context) {
    final markSize = size;
    final markRadius = markSize * 0.28;
    final text = Text(
      'RepStat',
      style: textStyle ??
          TextStyle(
            fontSize: size * 0.85,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
    );

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          height: markSize,
          width: markSize,
          decoration: BoxDecoration(
            color: AppColors.accent,
            borderRadius: BorderRadius.circular(markRadius),
          ),
          child: Center(
            child: Text(
              'R',
              style: TextStyle(
                fontSize: markSize * 0.62,
                fontWeight: FontWeight.w800,
                color: AppColors.background,
              ),
            ),
          ),
        ),
        if (showText) ...[
          SizedBox(width: size * 0.35),
          text,
        ],
      ],
    );
  }
}
