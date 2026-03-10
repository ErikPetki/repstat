import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../data/planner_repository.dart';

class PlannerController {
  PlannerController(this._ref);

  final Ref _ref;

  AppDatabase get _db => _ref.read(appDatabaseProvider);
  PlannerRepository get _repo => _ref.read(plannerRepositoryProvider);

  Future<void> createPlan(String name) async {
    final now = DateTime.now();
    final localId = await _db.into(_db.localWorkoutPlans).insert(
          LocalWorkoutPlansCompanion.insert(
            serverId: const Value(null),
            name: name.trim(),
            description: const Value(null),
            isActive: const Value(true),
            pendingSync: const Value(true),
            updatedAt: now,
          ),
        );

    try {
      final created = await _repo.createPlan(name.trim());
      await (_db.update(_db.localWorkoutPlans)
            ..where((tbl) => tbl.localId.equals(localId)))
          .write(
        LocalWorkoutPlansCompanion(
          serverId: Value(created.id),
          name: Value(created.name),
          description: Value(created.description),
          pendingSync: const Value(false),
          updatedAt: Value(DateTime.now()),
        ),
      );
    } catch (_) {
      // Keep local plan pending; sync later when backend is available.
    }
  }

  Future<void> renamePlan(int planId, String name) async {
    final now = DateTime.now();
    final trimmed = name.trim();
    final existing = await (_db.select(_db.localWorkoutPlans)
          ..where((tbl) => tbl.serverId.equals(planId)))
        .getSingleOrNull();

    if (existing == null) {
      await _db.into(_db.localWorkoutPlans).insert(
            LocalWorkoutPlansCompanion.insert(
              serverId: Value(planId),
              name: trimmed,
              description: const Value(null),
              isActive: const Value(true),
              pendingSync: const Value(true),
              updatedAt: now,
            ),
          );
    } else {
      await (_db.update(_db.localWorkoutPlans)
            ..where((tbl) => tbl.localId.equals(existing.localId)))
          .write(
        LocalWorkoutPlansCompanion(
          name: Value(trimmed),
          pendingSync: const Value(true),
          updatedAt: Value(now),
        ),
      );
    }

    try {
      final updated = await _repo.renamePlan(planId, trimmed);
      await (_db.update(_db.localWorkoutPlans)
            ..where((tbl) => tbl.serverId.equals(planId)))
          .write(
        LocalWorkoutPlansCompanion(
          name: Value(updated.name),
          description: Value(updated.description),
          pendingSync: const Value(false),
          updatedAt: Value(DateTime.now()),
        ),
      );
    } catch (_) {
      // Keep local changes pending.
    }
  }

  Future<void> deletePlan(int planId) async {
    final planRow = await (_db.select(_db.localWorkoutPlans)
          ..where((tbl) => tbl.serverId.equals(planId)))
        .getSingleOrNull();

    if (planRow != null) {
      await (_db.delete(_db.localPlanDays)
            ..where((tbl) => tbl.planLocalId.equals(planRow.localId)))
          .go();
      await (_db.delete(_db.localWorkoutPlans)
            ..where((tbl) => tbl.localId.equals(planRow.localId)))
          .go();
    }

    try {
      await _repo.deletePlan(planId);
    } catch (_) {
      // Backend unavailable; local plan already removed.
    }
  }

  Future<void> addDay(int planId, String name, {int? orderIndex}) async {
    final now = DateTime.now();
    final planLocalId = await _ensureLocalPlan(planId);
    final nextOrder = orderIndex ?? await _nextDayOrder(planLocalId);

    final localDayId = await _db.into(_db.localPlanDays).insert(
          LocalPlanDaysCompanion.insert(
            serverId: const Value(null),
            planLocalId: planLocalId,
            name: name.trim(),
            orderIndex: Value(nextOrder),
            pendingSync: const Value(true),
            updatedAt: now,
          ),
        );

    try {
      final created = await _repo.addDay(planId, name.trim(), orderIndex: nextOrder);
      await (_db.update(_db.localPlanDays)
            ..where((tbl) => tbl.localId.equals(localDayId)))
          .write(
        LocalPlanDaysCompanion(
          serverId: Value(created.id),
          name: Value(created.name),
          orderIndex: Value(created.orderIndex),
          pendingSync: const Value(false),
          updatedAt: Value(DateTime.now()),
        ),
      );
    } catch (_) {
      // Keep pending local day.
    }
  }

  Future<void> removeDay(int dayId) async {
    await (_db.delete(_db.localPlanDays)
          ..where((tbl) => tbl.serverId.equals(dayId)))
        .go();

    try {
      await _repo.deleteDay(dayId);
    } catch (_) {
      // Local delete succeeded; backend can be reconciled later.
    }
  }

  Future<void> renameDay(int dayId, String name) async {
    final now = DateTime.now();
    try {
      final updated = await _repo.updateDay(dayId, name: name.trim());
      final local = await (_db.select(_db.localPlanDays)
            ..where((tbl) => tbl.serverId.equals(dayId)))
          .getSingleOrNull();
      if (local != null) {
        await (_db.update(_db.localPlanDays)
              ..where((tbl) => tbl.localId.equals(local.localId)))
            .write(
          LocalPlanDaysCompanion(
            name: Value(updated.name),
            pendingSync: const Value(false),
            updatedAt: Value(now),
          ),
        );
      }
    } catch (_) {
      final local = await (_db.select(_db.localPlanDays)
            ..where((tbl) => tbl.serverId.equals(dayId)))
          .getSingleOrNull();
      if (local != null) {
        await (_db.update(_db.localPlanDays)
              ..where((tbl) => tbl.localId.equals(local.localId)))
            .write(
          LocalPlanDaysCompanion(
            name: Value(name.trim()),
            pendingSync: const Value(true),
            updatedAt: Value(now),
          ),
        );
      }
    }
  }

  Future<void> duplicateDay(int dayId) async {
    try {
      await _repo.duplicateDay(dayId);
    } catch (_) {
      // Ignore backend errors for now.
    }
  }

  Future<void> addExerciseToDay(
    int dayId, {
    required int exerciseId,
    int? orderIndex,
  }) async {
    try {
      await _repo.addDayExercise(
        dayId,
        exerciseId: exerciseId,
        orderIndex: orderIndex,
      );
    } catch (_) {
      // Ignore backend errors for now; detail reload will reflect state.
    }
  }

  Future<void> deletePlanExercise(int planExerciseId) async {
    try {
      await _repo.deletePlanExercise(planExerciseId);
    } catch (_) {
      // Ignore backend errors for now.
    }
  }

  Future<void> replacePlanExercise(
    int planExerciseId, {
    required int exerciseId,
  }) async {
    try {
      await _repo.replacePlanExercise(
        planExerciseId,
        exerciseId: exerciseId,
      );
    } catch (_) {
      // Ignore backend errors for now.
    }
  }

  Future<void> reorderDay(List<PlanDay> days, int oldIndex, int newIndex) async {
    if (days.isEmpty) return;
    final items = [...days];
    final adjusted = newIndex > oldIndex ? newIndex - 1 : newIndex;
    final moved = items.removeAt(oldIndex);
    items.insert(adjusted, moved);

    for (var i = 0; i < items.length; i++) {
      final day = items[i];
      final order = i + 1;
      try {
        await _repo.updateDay(day.id, orderIndex: order);
      } catch (_) {
        // Ignore backend errors for now.
      }

      final local = await (_db.select(_db.localPlanDays)
            ..where((tbl) => tbl.serverId.equals(day.id)))
          .getSingleOrNull();
      if (local != null) {
        await (_db.update(_db.localPlanDays)
              ..where((tbl) => tbl.localId.equals(local.localId)))
            .write(
          LocalPlanDaysCompanion(
            orderIndex: Value(order),
            pendingSync: const Value(true),
            updatedAt: Value(DateTime.now()),
          ),
        );
      }
    }
  }

  Future<void> reorderExercise(
    int dayId,
    List<PlanExercise> exercises,
    int oldIndex,
    int newIndex,
  ) async {
    if (exercises.isEmpty) return;
    final items = [...exercises];
    final adjusted = newIndex > oldIndex ? newIndex - 1 : newIndex;
    final moved = items.removeAt(oldIndex);
    items.insert(adjusted, moved);

    final orderedIds = items.map((ex) => ex.id).toList();
    try {
      await _repo.reorderDayExercises(dayId, orderedIds);
    } catch (_) {
      // Ignore backend errors for now.
    }
  }

  Future<PlanExercise?> updateExerciseParams(
    int planExerciseId, {
    int? targetSets,
    int? targetReps,
    int? targetRir,
    int? targetRestSeconds,
  }) async {
    try {
      return await _repo.updatePlanExerciseParams(
        planExerciseId,
        targetSets: targetSets,
        targetReps: targetReps,
        targetRir: targetRir,
        targetRestSeconds: targetRestSeconds,
      );
    } catch (_) {
      return null;
    }
  }

  Future<int> _ensureLocalPlan(int planId) async {
    final existing = await (_db.select(_db.localWorkoutPlans)
          ..where((tbl) => tbl.serverId.equals(planId)))
        .getSingleOrNull();
    if (existing != null) return existing.localId;

    return _db.into(_db.localWorkoutPlans).insert(
          LocalWorkoutPlansCompanion.insert(
            serverId: Value(planId),
            name: 'Edzésterv',
            description: const Value(null),
            isActive: const Value(true),
            pendingSync: const Value(false),
            updatedAt: DateTime.now(),
          ),
        );
  }

  Future<int> _nextDayOrder(int planLocalId) async {
    final rows = await (_db.select(_db.localPlanDays)
          ..where((tbl) => tbl.planLocalId.equals(planLocalId)))
        .get();
    if (rows.isEmpty) return 1;
    final maxIndex =
        rows.map((row) => row.orderIndex).fold<int>(0, (a, b) => a > b ? a : b);
    return maxIndex + 1;
  }
}

final plannerControllerProvider = Provider<PlannerController>(
  (ref) => PlannerController(ref),
);
