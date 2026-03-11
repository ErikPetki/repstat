import 'package:drift/drift.dart' show OrderingTerm, OrderingMode, innerJoin;
import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/database/app_database.dart';
import '../../../../core/database/database_provider.dart';
import '../../../../core/theme/app_colors.dart';

class ExerciseHistoryContext extends ConsumerWidget {
  const ExerciseHistoryContext({super.key, required this.exerciseId});

  final int exerciseId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final history = ref.watch(exerciseHistoryProvider(exerciseId));

    return history.when(
      data: (items) {
        if (items.isEmpty) return const SizedBox.shrink();
        const muted = TextStyle(
          color: AppColors.textMuted,
          fontSize: 12,
        );

        return Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final item in items)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Text(
                    '${_formatDate(item.sessionDate)}  ${item.setsLabel}',
                    style: muted,
                  ),
                ),
            ],
          ),
        );
      },
      loading: () => const SizedBox.shrink(),
      error: (_, __) => const SizedBox.shrink(),
    );
  }
}

class ExerciseHistoryItem {
  ExerciseHistoryItem({
    required this.sessionDate,
    required this.setsLabel,
  });

  final DateTime sessionDate;
  final String setsLabel;
}

final exerciseHistoryProvider =
    FutureProvider.family<List<ExerciseHistoryItem>, int>((ref, exerciseId) async {
  final db = ref.read(appDatabaseProvider);
  final rows = await (db.select(db.workoutSets).join([
        innerJoin(
          db.workoutSessions,
          db.workoutSessions.localId.equalsExp(db.workoutSets.sessionLocalId),
        ),
      ])
        ..where(db.workoutSets.exerciseId.equals(exerciseId))
        ..where(db.workoutSets.deletedAt.isNull())
        ..orderBy([
          OrderingTerm(
              expression: db.workoutSessions.sessionDate, mode: OrderingMode.desc),
          OrderingTerm(expression: db.workoutSets.setIndex),
        ]))
      .get();

  final grouped = <int, _SessionAccumulator>{};
  for (final row in rows) {
    final set = row.readTable(db.workoutSets);
    final session = row.readTable(db.workoutSessions);
    grouped.putIfAbsent(
      session.localId,
      () => _SessionAccumulator(session.sessionDate),
    );
    grouped[session.localId]!.sets.add(set);
  }

  final sortedSessions = grouped.entries.toList()
    ..sort((a, b) => b.value.sessionDate.compareTo(a.value.sessionDate));

  return sortedSessions.take(3).map((entry) {
    final setsLabel = entry.value.sets.map((set) {
      final weight = set.weight?.toStringAsFixed(1) ?? '-';
      final reps = set.reps?.toString() ?? '-';
      final rir = set.rir != null ? ' (${set.rir})' : '';
      return '$weight×$reps$rir';
    }).join(', ');
    return ExerciseHistoryItem(
      sessionDate: entry.value.sessionDate,
      setsLabel: setsLabel,
    );
  }).toList();
});

class _SessionAccumulator {
  _SessionAccumulator(this.sessionDate);

  final DateTime sessionDate;
  final List<WorkoutSet> sets = [];
}

String _formatDate(DateTime date) {
  final y = date.year.toString();
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y.$m.$d';
}
