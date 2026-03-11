import 'package:flutter/cupertino.dart';

import '../../features/dashboard/presentation/dashboard_screen.dart';
import '../../features/history/presentation/history_screen.dart';
import '../../features/planner/presentation/planner_screen.dart';
import '../../features/settings/presentation/settings_screen.dart';
import '../../features/statistics/presentation/statistics_screen.dart';
import '../presentation/widgets/floating_tab_bar.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, this.initialIndex = 2});

  final int initialIndex;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell>
    with SingleTickerProviderStateMixin {
  late int _index;
  int? _previousIndex;
  late final AnimationController _controller;
  bool _isForward = true;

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
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 140),
    );
    _controller.addStatusListener((status) {
      if (status == AnimationStatus.completed) {
        setState(() {
          _previousIndex = null;
        });
      }
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final safeBottom = MediaQuery.of(context).padding.bottom;
    final contentBottomPadding =
        FloatingTabBar.barHeight + safeBottom;

    return CupertinoPageScaffold(
      child: Stack(
        children: [
          Positioned.fill(
            child: Padding(
              padding: EdgeInsets.only(bottom: contentBottomPadding),
              child: HeroControllerScope.none(
                child: AnimatedBuilder(
                  animation: _controller,
                  builder: (context, _) {
                    if (_previousIndex == null) {
                      return _tabs[_index];
                    }
                    return Stack(
                      children: [
                        for (var i = 0; i < _tabs.length; i++)
                          _AnimatedTab(
                            child: _tabs[i],
                            isCurrent: i == _index,
                            isPrevious: i == _previousIndex,
                            progress: _controller.value,
                            isForward: _isForward,
                          ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: FloatingTabBar(
              currentIndex: _index,
              onTap: (index) {
                if (index == _index) return;
                setState(() {
                  _previousIndex = _index;
                  _isForward = index > _index;
                  _index = index;
                });
                _controller.forward(from: 0);
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _AnimatedTab extends StatelessWidget {
  const _AnimatedTab({
    required this.child,
    required this.isCurrent,
    required this.isPrevious,
    required this.progress,
    required this.isForward,
  });

  final Widget child;
  final bool isCurrent;
  final bool isPrevious;
  final double progress;
  final bool isForward;

  @override
  Widget build(BuildContext context) {
    if (!isCurrent && !isPrevious) {
      return Offstage(
        offstage: true,
        child: TickerMode(enabled: false, child: child),
      );
    }

    const offsetX = 0.0;
    final opacity = isCurrent ? progress : (1 - progress);

    return Offstage(
      offstage: false,
      child: TickerMode(
        enabled: true,
        child: FractionalTranslation(
          translation: const Offset(offsetX, 0),
          child: Opacity(opacity: opacity.clamp(0.0, 1.0), child: child),
        ),
      ),
    );
  }
}
