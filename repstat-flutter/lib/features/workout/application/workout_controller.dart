import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../data/workout_repository.dart';
import '../domain/deleted_set_snapshot.dart';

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
      localId: setRow.localId,
      serverId: setRow.serverId,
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
    await repo.restoreDeletedSet(snapshot);

    state = null;
  }
}

final workoutControllerProvider =
    NotifierProvider<WorkoutController, DeletedSetSnapshot?>(
  WorkoutController.new,
);
