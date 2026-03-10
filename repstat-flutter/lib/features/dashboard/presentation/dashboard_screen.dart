import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/dashboard_repository.dart';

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

    return Scaffold(
      appBar: AppBar(
        title: const Text('Dashboard'),
      ),
      body: summary.when(
        data: (data) {
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              if (data.currentStreakWeeks > 0)
                Center(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Text(
                      '🔥 ${data.currentStreakWeeks} hetes sorozat',
                      style: Theme.of(context).textTheme.labelLarge?.copyWith(
                            color: Colors.orangeAccent,
                          ),
                    ),
                  ),
                ),
              _WeeklyGoalCard(
                weeklyWorkouts: data.weeklyWorkouts,
                weeklyGoal: 4,
                weeklyVolume: data.weeklyVolume,
                weeklyPrCount: data.weeklyPrCount,
              ),
              const SizedBox(height: 16),
              _LastWorkoutCard(
                summary: data.lastSummary,
              ),
              const SizedBox(height: 20),
              FilledButton.icon(
                onPressed: () {
                  context.push('/planner');
                },
                icon: const Icon(Icons.play_arrow),
                label: const Text('Edzes inditasa'),
              ),
            ],
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => const Center(child: Text('Nem sikerult betolteni.')),
      ),
    );
  }
}

class _WeeklyGoalCard extends StatelessWidget {
  const _WeeklyGoalCard({
    required this.weeklyWorkouts,
    required this.weeklyGoal,
    required this.weeklyVolume,
    required this.weeklyPrCount,
  });

  final int weeklyWorkouts;
  final int weeklyGoal;
  final double weeklyVolume;
  final int weeklyPrCount;

  @override
  Widget build(BuildContext context) {
    final progress = (weeklyWorkouts / weeklyGoal).clamp(0.0, 1.0);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Heti cel',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            LinearProgressIndicator(value: progress),
            const SizedBox(height: 12),
            Text(
              '$weeklyWorkouts / $weeklyGoal edzes',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Volumen: ${weeklyVolume.toStringAsFixed(0)} kg',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                Text(
                  'PR: $weeklyPrCount',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _LastWorkoutCard extends StatelessWidget {
  const _LastWorkoutCard({
    required this.summary,
  });

  final LastWorkoutSummary? summary;

  @override
  Widget build(BuildContext context) {
    if (summary == null) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Text(
            'Meg nincs rogzitett edzesed.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ),
      );
    }

    final date = summary!.sessionDate;
    final dateLabel =
        '${date.year}.${_pad(date.month)}.${_pad(date.day)}';
    final title = summary!.dayName?.isNotEmpty == true
        ? summary!.dayName!
        : summary!.planName ?? 'Szabad edzes';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Legutobbi edzes',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            Text(title, style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 4),
            Text(dateLabel, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 12),
            Row(
              children: [
                Text('Volumen: ${summary!.volume.toStringAsFixed(0)} kg'),
                const SizedBox(width: 16),
                Text('${summary!.exerciseCount} gyakorlat'),
                if (summary!.prCount > 0) ...[
                  const SizedBox(width: 12),
                  Text('PR ${summary!.prCount}'),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

String _pad(int value) => value.toString().padLeft(2, '0');
