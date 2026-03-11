import 'package:drift/drift.dart' show OrderingTerm, OrderingMode, innerJoin;
import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/database/app_database.dart';
import '../../../../core/database/database_provider.dart';
import '../../../../core/theme/app_colors.dart';

class WeeklyGoalWidget extends ConsumerWidget {
  const WeeklyGoalWidget({super.key, this.weeklyGoal = 4});

  final int weeklyGoal;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final days = ref.watch(weeklyDaysProvider);
    const accent = AppColors.accent;
    final muted = AppColors.textMuted.withOpacity(0.4);

    return days.when(
      data: (items) {
        final completed = items.where((item) => item.hasWorkout).length;
        return Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Heti cél',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontWeight: FontWeight.w600,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  for (final item in items)
                    Column(
                      children: [
                        Container(
                          width: 10,
                          height: 10,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: item.hasWorkout ? accent : muted,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          item.label,
                          style: TextStyle(
                            color: item.hasWorkout ? accent : muted,
                            fontWeight: FontWeight.w600,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                '$completed / $weeklyGoal',
                style: const TextStyle(
                  color: AppColors.accent,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        );
      },
      loading: () => const _LoadingCard(),
      error: (_, __) => const _ErrorCard(),
    );
  }
}

class WeeklyDayItem {
  WeeklyDayItem({
    required this.label,
    required this.hasWorkout,
  });

  final String label;
  final bool hasWorkout;
}

final weeklyDaysProvider = FutureProvider<List<WeeklyDayItem>>((ref) async {
  final db = ref.read(appDatabaseProvider);
  final now = DateTime.now();
  final startOfWeek =
      DateTime(now.year, now.month, now.day).subtract(Duration(days: now.weekday - 1));
  final endOfWeek = startOfWeek.add(const Duration(days: 7));

  final rows = await (db.select(db.workoutSets).join([
        innerJoin(
          db.workoutSessions,
          db.workoutSessions.localId.equalsExp(db.workoutSets.sessionLocalId),
        ),
      ])
        ..where(db.workoutSets.deletedAt.isNull())
        ..orderBy([
          OrderingTerm(
            expression: db.workoutSessions.sessionDate,
            mode: OrderingMode.desc,
          ),
        ]))
      .get();

  final workoutDays = <DateTime>{};
  for (final row in rows) {
    final session = row.readTable(db.workoutSessions);
    final date = session.sessionDate.toLocal();
    if (date.isBefore(startOfWeek) || !date.isBefore(endOfWeek)) {
      continue;
    }
    workoutDays.add(DateTime(date.year, date.month, date.day));
  }

  const labels = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];
  final result = <WeeklyDayItem>[];
  for (var i = 0; i < 7; i++) {
    final date = startOfWeek.add(Duration(days: i));
    final normalized = DateTime(date.year, date.month, date.day);
    result.add(
      WeeklyDayItem(
        label: labels[i],
        hasWorkout: workoutDays.contains(normalized),
      ),
    );
  }

  return result;
});

class _LoadingCard extends StatelessWidget {
  const _LoadingCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
      ),
      child: const Center(child: CupertinoActivityIndicator()),
    );
  }
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
      ),
      child: const Text(
        'Nem sikerült betölteni.',
        style: TextStyle(color: AppColors.textMuted),
      ),
    );
  }
}
