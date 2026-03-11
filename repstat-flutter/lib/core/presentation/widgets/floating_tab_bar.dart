import 'package:flutter/cupertino.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../theme/app_colors.dart';

class FloatingTabBar extends StatelessWidget {
  const FloatingTabBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
  });

  static const double barHeight = 64;

  final int currentIndex;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    final safeBottom = MediaQuery.of(context).padding.bottom;

    return Align(
      alignment: Alignment.bottomCenter,
      child: SizedBox(
        width: double.infinity,
        height: barHeight + safeBottom,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: const BorderRadius.only(
              topLeft: Radius.circular(32),
              topRight: Radius.circular(32),
            ),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF000000).withOpacity(0.35),
                blurRadius: 16,
                offset: const Offset(0, -6),
              ),
            ],
          ),
          child: Padding(
            padding: EdgeInsets.only(bottom: safeBottom),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                _TabItem(
                  index: 0,
                  currentIndex: currentIndex,
                  icon: CupertinoIcons.gear_alt,
                  onTap: onTap,
                ),
                _TabItem(
                  index: 1,
                  currentIndex: currentIndex,
                  icon: CupertinoIcons.chart_bar_alt_fill,
                  onTap: onTap,
                ),
                _TabItem(
                  index: 2,
                  currentIndex: currentIndex,
                  assetPath: 'assets/icons/dumbbell.svg',
                  onTap: onTap,
                ),
                _TabItem(
                  index: 3,
                  currentIndex: currentIndex,
                  icon: CupertinoIcons.calendar,
                  onTap: onTap,
                ),
                _TabItem(
                  index: 4,
                  currentIndex: currentIndex,
                  icon: CupertinoIcons.clock_fill,
                  onTap: onTap,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TabItem extends StatelessWidget {
  const _TabItem({
    required this.index,
    required this.currentIndex,
    this.icon,
    this.assetPath,
    required this.onTap,
  });

  final int index;
  final int currentIndex;
  final IconData? icon;
  final String? assetPath;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    final isActive = currentIndex == index;
    final color = isActive
        ? AppColors.accent
        : AppColors.textMuted.withOpacity(0.7);
    final size = isActive ? 28.0 : 24.0;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => onTap(index),
      child: SizedBox(
        width: 56,
        height: FloatingTabBar.barHeight,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (assetPath != null)
              SvgPicture.asset(
                assetPath!,
                width: size,
                height: size,
                colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
              )
            else
              Icon(icon, color: color, size: size),
            const SizedBox(height: 6),
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              height: 2,
              width: isActive ? 18 : 0,
              decoration: BoxDecoration(
                color:
                    isActive ? AppColors.accent : CupertinoColors.transparent,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
