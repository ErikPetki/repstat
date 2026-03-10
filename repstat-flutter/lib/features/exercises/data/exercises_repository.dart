import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../../core/seed/seed_loader.dart';

class ExercisesRepository {
  ExercisesRepository(this._db) : _seedLoader = SeedLoader();

  final AppDatabase _db;
  final SeedLoader _seedLoader;

  Stream<List<MuscleGroup>> watchMuscleGroups() {
    return (_db.select(_db.muscleGroups)
          ..orderBy([(t) => OrderingTerm(expression: t.name)]))
        .watch();
  }

  Stream<List<Exercise>> watchExercises() {
    return (_db.select(_db.exercises)
          ..orderBy([(t) => OrderingTerm(expression: t.name)]))
        .watch();
  }

  Future<List<Exercise>> searchExercises({
    required String query,
    int? muscleGroupId,
  }) async {
    final normalized = query.trim().toLowerCase();
    final stmt = _db.select(_db.exercises)
      ..orderBy([(t) => OrderingTerm(expression: t.name)]);

    if (muscleGroupId != null) {
      stmt.where((tbl) => tbl.muscleGroupId.equals(muscleGroupId));
    }

    final all = await stmt.get();
    if (normalized.isEmpty) return all;

    return all
        .where((ex) => ex.name.toLowerCase().contains(normalized))
        .toList();
  }

  Future<void> seedIfEmpty() async {
    if (!AppConfig.showDevLogin) return;

    final existing = await _db.select(_db.exercises).get();
    if (existing.isNotEmpty) return;

    final muscles = await _seedLoader.loadList('assets/seed/muscle_groups.json');
    final exercises = await _seedLoader.loadList('assets/seed/exercises.json');

    final muscleRows = muscles
        .map((item) => MuscleGroupsCompanion.insert(
              id: Value(item['id'] as int),
              name: item['name'] as String,
            ))
        .toList();

    final exerciseRows = exercises
        .map((item) => ExercisesCompanion.insert(
              id: Value(item['id'] as int),
              name: item['name'] as String,
              muscleGroupId: item['muscle_group_id'] as int,
              isStrengthExercise: Value(
                (item['is_strength_exercise'] as int? ?? 0) == 1,
              ),
            ))
        .toList();

    await _db.transaction(() async {
      await _db.delete(_db.muscleGroups).go();
      await _db.delete(_db.exercises).go();
      if (muscleRows.isNotEmpty) {
        await _db.batch((batch) => batch.insertAll(_db.muscleGroups, muscleRows));
      }
      if (exerciseRows.isNotEmpty) {
        await _db.batch((batch) => batch.insertAll(_db.exercises, exerciseRows));
      }
    });
  }
}

final exercisesRepositoryProvider = Provider<ExercisesRepository>((ref) {
  return ExercisesRepository(ref.read(appDatabaseProvider));
});
