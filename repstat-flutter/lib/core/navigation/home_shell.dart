import 'dart:ui';

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

import '../../features/dashboard/presentation/dashboard_screen.dart';
import '../../features/exercises/presentation/exercises_screen.dart';
import '../../features/history/presentation/history_screen.dart';
import '../../features/planner/presentation/planner_screen.dart';
import '../../features/settings/presentation/settings_screen.dart';
import '../../features/statistics/presentation/statistics_screen.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, this.initialIndex = 2});

  final int initialIndex;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  late int _index;

  final _tabs = const [
    SettingsScreen(),
    StatisticsScreen(),
    DashboardScreen(),
    PlannerScreen(),
    HistoryScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _index = widget.initialIndex;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: IndexedStack(index: _index, children: _tabs),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: _BottomNav(
              currentIndex: _index,
              onTap: (index) {
                setState(() {
                  _index = index;
                });
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _BottomNav extends StatelessWidget {
  const _BottomNav({
    required this.currentIndex,
    required this.onTap,
  });

  final int currentIndex;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = theme.colorScheme.primary;
    final inactive = theme.colorScheme.onSurface.withOpacity(0.6);

    Widget item({
      required int index,
      required IconData icon,
      required String label,
    }) {
      final isActive = currentIndex == index;
      return Expanded(
        child: InkWell(
          onTap: () => onTap(index),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, color: isActive ? accent : inactive),
                const SizedBox(height: 4),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: isActive ? accent : inactive,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: SizedBox(
            height: 72,
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
              child: Container(
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface.withOpacity(0.8),
                  border: Border.all(
                    color: theme.colorScheme.outline.withOpacity(0.2),
                  ),
                ),
                child: Row(
                  children: [
                    item(
                      index: 0,
                      icon: CupertinoIcons.gear,
                      label: 'Beall',
                    ),
                    item(
                      index: 1,
                      icon: CupertinoIcons.chart_bar,
                      label: 'Stat',
                    ),
                    Expanded(
                      child: InkWell(
                        onTap: () => onTap(2),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Center(
                            child: Container(
                              height: 44,
                              width: 44,
                              decoration: BoxDecoration(
                                color: accent.withOpacity(0.2),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                CupertinoIcons.play_fill,
                                color: accent,
                                size: 24,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                    item(
                      index: 3,
                      icon: CupertinoIcons.calendar,
                      label: 'Planner',
                    ),
                    item(
                      index: 4,
                      icon: CupertinoIcons.time,
                      label: 'History',
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
