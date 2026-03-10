import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/presentation/widgets/repstat_logo.dart';
import '../data/dashboard_repository.dart';
import 'widgets/last_workout_card.dart';
import 'widgets/weekly_goal_widget.dart';

class DashboardSummary {
  DashboardSummary({
    required this.weeklyWorkouts,
    required this.weeklyVolume,
    required this.weeklyPrCount,
    required this.currentStreakWeeks,
    required this.lastSummary,
  });

  final int weeklyWorkouts;
  final double weeklyVolume;
  final int weeklyPrCount;
  final int currentStreakWeeks;
  final LastWorkoutSummary? lastSummary;
}

final dashboardSummaryProvider = FutureProvider<DashboardSummary>((ref) async {
  final repo = ref.read(dashboardRepositoryProvider);
  final stats = await repo.fetchDashboardStats();
  final lastSummary = await repo.fetchLastWorkoutSummary();

  return DashboardSummary(
    weeklyWorkouts: stats.weeklyWorkoutCount,
    weeklyVolume: stats.weeklyVolume,
    weeklyPrCount: stats.weeklyPrCount,
    currentStreakWeeks: stats.currentStreakWeeks,
    lastSummary: lastSummary,
  );
});

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(dashboardSummaryProvider);

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        leading: RepstatLogo(size: 22, showText: false),
        middle: Text(
          'Dashboard',
          style: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w700,
          ),
        ),
        backgroundColor: Color(0x00000000),
        border: null,
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: summary.when(
          data: (data) {
            return ListView(
              padding: const EdgeInsets.all(20),
              children: [
                _HeroCard(
                  weeklyWorkouts: data.weeklyWorkouts,
                  weeklyVolume: data.weeklyVolume,
                ),
                const SizedBox(height: 16),
                if (data.currentStreakWeeks > 0)
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        '🔥 ${data.currentStreakWeeks} hetes sorozat',
                        style: const TextStyle(
                          color: CupertinoColors.systemOrange,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                const WeeklyGoalWidget(weeklyGoal: 4),
                const SizedBox(height: 16),
                const LastWorkoutCard(),
                const SizedBox(height: 20),
                CupertinoButton(
                  onPressed: () {
                    context.push('/planner');
                  },
                  color: AppColors.accent,
                  borderRadius: BorderRadius.circular(16),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: const [
                      Icon(
                        CupertinoIcons.play_fill,
                        color: AppColors.textPrimary,
                        size: 18,
                      ),
                      SizedBox(width: 8),
                      Text(
                        'Edzés indítása',
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            );
          },
          loading: () =>
              const Center(child: CupertinoActivityIndicator()),
          error: (_, __) =>
              const Center(
                child: EmptyState(
                  icon: CupertinoIcons.exclamationmark_triangle,
                  title: 'Nem sikerült betölteni',
                  subtitle: 'Próbáld újra később.',
                ),
              ),
        ),
        ),
      ),
    );
  }
}

class _HeroCard extends StatelessWidget {
  const _HeroCard({
    required this.weeklyWorkouts,
    required this.weeklyVolume,
  });

  final int weeklyWorkouts;
  final double weeklyVolume;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: LinearGradient(
          colors: [
            AppColors.accent.withOpacity(0.25),
            AppColors.accentGreen.withOpacity(0.12),
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        color: AppColors.surface,
        border: Border.all(
          color: AppColors.accent.withOpacity(0.35),
          width: 1,
        ),
      ),
      child: Row(
        children: [
          Container(
            height: 44,
            width: 44,
            decoration: BoxDecoration(
              color: AppColors.accent.withOpacity(0.2),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Icon(
              CupertinoIcons.play_fill,
              color: AppColors.accent,
              size: 20,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Heti összegzés',
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '$weeklyWorkouts edzés • ${weeklyVolume.toStringAsFixed(0)} kg',
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: AppColors.surface.withOpacity(0.65),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Text(
              'Today',
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

String _pad(int value) => value.toString().padLeft(2, '0');
