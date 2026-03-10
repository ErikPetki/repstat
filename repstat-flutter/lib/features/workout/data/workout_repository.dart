import 'dart:convert';

import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';

const _queueEntitySession = 'session';
const _queueEntitySet = 'set';
const _queueActionCreate = 'create';
const _queueActionUpdate = 'update';
const _queueActionDelete = 'delete';

class WorkoutRepository {
  WorkoutRepository(this._db);

  final AppDatabase _db;

  Future<int> createSession({
    required DateTime sessionDate,
    int? planId,
    int? dayId,
    String? planName,
    String? dayName,
  }) async {
    final now = DateTime.now();
    final localId = await _db.into(_db.workoutSessions).insert(
          WorkoutSessionsCompanion.insert(
            serverId: const Value(null),
            sessionDate: sessionDate,
            planId: Value(planId),
            dayId: Value(dayId),
            planName: Value(planName),
            dayName: Value(dayName),
            notes: const Value(null),
            pendingSync: const Value(true),
            updatedAt: now,
          ),
        );

    await _enqueue(
      entityType: _queueEntitySession,
      entityLocalId: localId,
      action: _queueActionCreate,
      payload: {
        'session_date': sessionDate.toIso8601String(),
        if (planId != null) 'plan_id': planId,
        if (dayId != null) 'day_id': dayId,
        if (planName != null) 'plan_name': planName,
        if (dayName != null) 'day_name': dayName,
      },
    );

    return localId;
  }

  Future<int> addSet({
    required int sessionLocalId,
    required int exerciseId,
    required int setIndex,
    double? weight,
    int? reps,
    int? rir,
    int? supersetGroupId,
    String? notes,
  }) async {
    final now = DateTime.now();
    final localId = await _db.into(_db.workoutSets).insert(
          WorkoutSetsCompanion.insert(
            serverId: const Value(null),
            sessionLocalId: sessionLocalId,
            exerciseId: exerciseId,
            setIndex: setIndex,
            weight: Value(weight),
            reps: Value(reps),
            rir: Value(rir),
            supersetGroupId: Value(supersetGroupId),
            notes: Value(notes),
            pendingSync: const Value(true),
            updatedAt: now,
          ),
        );

    await _enqueue(
      entityType: _queueEntitySet,
      entityLocalId: localId,
      action: _queueActionCreate,
      payload: {
        'session_local_id': sessionLocalId,
        'exercise_id': exerciseId,
        'set_index': setIndex,
        'weight': weight,
        'reps': reps,
        'rir': rir,
        'superset_group_id': supersetGroupId,
        'notes': notes,
      },
    );

    return localId;
  }

  Future<void> updateSet({
    required int localId,
    double? weight,
    int? reps,
    int? rir,
    String? notes,
  }) async {
    final now = DateTime.now();
    await (_db.update(_db.workoutSets)..where((tbl) => tbl.localId.equals(localId)))
        .write(
      WorkoutSetsCompanion(
        weight: Value(weight),
        reps: Value(reps),
        rir: Value(rir),
        notes: Value(notes),
        pendingSync: const Value(true),
        updatedAt: Value(now),
      ),
    );

    final setRow = await (_db.select(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(localId)))
        .getSingleOrNull();
    if (setRow == null) return;

    if (setRow.serverId == null) {
      await _upsertCreatePayload(localId, setRow);
      return;
    }

    await _enqueue(
      entityType: _queueEntitySet,
      entityLocalId: localId,
      action: _queueActionUpdate,
      payload: {
        'server_id': setRow.serverId,
        'session_local_id': setRow.sessionLocalId,
        'exercise_id': setRow.exerciseId,
        'set_index': setRow.setIndex,
        'weight': setRow.weight,
        'reps': setRow.reps,
        'rir': setRow.rir,
        'superset_group_id': setRow.supersetGroupId,
        'notes': setRow.notes,
      },
    );
  }

  Future<void> deleteSet(int localId) async {
    final setRow = await (_db.select(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(localId)))
        .getSingleOrNull();

    if (setRow == null) return;

    if (setRow.serverId == null) {
      await _deleteQueuedCreate(localId);
      await (_db.delete(_db.workoutSets)
            ..where((tbl) => tbl.localId.equals(localId)))
          .go();
      return;
    }

    await _enqueue(
      entityType: _queueEntitySet,
      entityLocalId: localId,
      action: _queueActionDelete,
      payload: {
        'server_id': setRow.serverId,
        'session_local_id': setRow.sessionLocalId,
      },
    );

    await (_db.delete(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(localId)))
        .go();
  }

  Future<void> _enqueue({
    required String entityType,
    required int entityLocalId,
    required String action,
    required Map<String, dynamic> payload,
  }) async {
    await _db.into(_db.syncQueue).insert(
          SyncQueueCompanion.insert(
            entityType: entityType,
            entityLocalId: entityLocalId,
            action: action,
            payload: jsonEncode(payload),
            createdAt: DateTime.now(),
          ),
        );
  }

  Future<void> _upsertCreatePayload(int localId, WorkoutSet setRow) async {
    final existing = await (_db.select(_db.syncQueue)
          ..where((tbl) =>
              tbl.entityType.equals(_queueEntitySet) &
              tbl.entityLocalId.equals(localId) &
              tbl.action.equals(_queueActionCreate)))
        .getSingleOrNull();

    final payload = jsonEncode({
      'session_local_id': setRow.sessionLocalId,
      'exercise_id': setRow.exerciseId,
      'set_index': setRow.setIndex,
      'weight': setRow.weight,
      'reps': setRow.reps,
      'rir': setRow.rir,
      'superset_group_id': setRow.supersetGroupId,
      'notes': setRow.notes,
    });

    if (existing == null) {
      await _enqueue(
        entityType: _queueEntitySet,
        entityLocalId: localId,
        action: _queueActionCreate,
        payload: jsonDecode(payload) as Map<String, dynamic>,
      );
      return;
    }

    await (_db.update(_db.syncQueue)
          ..where((tbl) => tbl.id.equals(existing.id)))
        .write(
      SyncQueueCompanion(
        payload: Value(payload),
        createdAt: Value(DateTime.now()),
      ),
    );
  }

  Future<void> _deleteQueuedCreate(int localId) async {
    await (_db.delete(_db.syncQueue)
          ..where((tbl) =>
              tbl.entityType.equals(_queueEntitySet) &
              tbl.entityLocalId.equals(localId) &
              tbl.action.equals(_queueActionCreate)))
        .go();
  }
}

final workoutRepositoryProvider = Provider<WorkoutRepository>((ref) {
  return WorkoutRepository(ref.read(appDatabaseProvider));
});
