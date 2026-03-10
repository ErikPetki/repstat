import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../data/workout_repository.dart';

class DeletedSetSnapshot {
  DeletedSetSnapshot({
    required this.sessionLocalId,
    required this.exerciseId,
    required this.setIndex,
    required this.weight,
    required this.reps,
    required this.rir,
    required this.supersetGroupId,
    required this.notes,
  });

  final int sessionLocalId;
  final int exerciseId;
  final int setIndex;
  final double? weight;
  final int? reps;
  final int? rir;
  final int? supersetGroupId;
  final String? notes;
}

class WorkoutController extends Notifier<DeletedSetSnapshot?> {
  @override
  DeletedSetSnapshot? build() => null;

  Future<void> deleteSet(int setLocalId) async {
    final db = ref.read(appDatabaseProvider);
    final repo = ref.read(workoutRepositoryProvider);

    final setRow = await (db.select(db.workoutSets)
          ..where((tbl) => tbl.localId.equals(setLocalId)))
        .getSingleOrNull();
    if (setRow == null) return;

    state = DeletedSetSnapshot(
      sessionLocalId: setRow.sessionLocalId,
      exerciseId: setRow.exerciseId,
      setIndex: setRow.setIndex,
      weight: setRow.weight,
      reps: setRow.reps,
      rir: setRow.rir,
      supersetGroupId: setRow.supersetGroupId,
      notes: setRow.notes,
    );

    await repo.deleteSet(setLocalId);
  }

  Future<void> undoDelete() async {
    final snapshot = state;
    if (snapshot == null) return;

    final repo = ref.read(workoutRepositoryProvider);
    await repo.addSet(
      sessionLocalId: snapshot.sessionLocalId,
      exerciseId: snapshot.exerciseId,
      setIndex: snapshot.setIndex,
      weight: snapshot.weight,
      reps: snapshot.reps,
      rir: snapshot.rir,
      supersetGroupId: snapshot.supersetGroupId,
      notes: snapshot.notes,
    );

    state = null;
  }
}

final workoutControllerProvider =
    NotifierProvider<WorkoutController, DeletedSetSnapshot?>(
  WorkoutController.new,
);
