import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import '../database/app_database.dart';
import '../database/database_provider.dart';
import '../network/api_client.dart';
import '../seed/seed_loader.dart';

class SyncService {
  SyncService({required Dio dio, required AppDatabase db})
      : _dio = dio,
        _db = db;

  final Dio _dio;
  final AppDatabase _db;
  final _seedLoader = SeedLoader();

  Future<void> syncInitialData() async {
    try {
      await Future.wait([
        _syncMuscleGroups(),
        _syncExercises(),
      ]);
    } catch (_) {
      // Offline or backend unavailable.
      if (AppConfig.showDevLogin) {
        await _seedFromAssetsIfEmpty();
      }
    }
  }

  Future<void> processQueue() async {
    final queueItems = await (_db.select(_db.syncQueue)
          ..orderBy([(t) => OrderingTerm(expression: t.createdAt)]))
        .get();

    for (final item in queueItems) {
      try {
        final payload = jsonDecode(item.payload) as Map<String, dynamic>;
        final handled = await _processItem(item, payload);
        if (handled) {
          await (_db.delete(_db.syncQueue)..where((tbl) => tbl.id.equals(item.id)))
              .go();
        }
      } on DioException catch (error) {
        if (error.response?.statusCode == 401) {
          break;
        }
        break;
      } catch (_) {
        break;
      }
    }
  }

  Future<bool> _processItem(SyncQueueData item, Map<String, dynamic> payload) async {
    switch ('${item.entityType}:${item.action}') {
      case 'session:create':
        return _processCreateSession(item, payload);
      case 'set:create':
        return _processCreateSet(item, payload);
      case 'set:update':
        return _processUpdateSet(item, payload);
      case 'set:delete':
        return _processDeleteSet(item, payload);
      default:
        return true;
    }
  }

  Future<bool> _processCreateSession(
    SyncQueueData item,
    Map<String, dynamic> payload,
  ) async {
    final localSession = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(item.entityLocalId)))
        .getSingleOrNull();

    if (localSession == null) return true;
    if (localSession.serverId != null) return true;

    final response = await _dio.post(
      '/workouts/sessions',
      data: _sanitizeSessionPayload(payload),
    );
    final data = response.data as Map<String, dynamic>;
    final serverId = data['id'] as int?;
    if (serverId == null) return false;

    await (_db.update(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(localSession.localId)))
        .write(
      WorkoutSessionsCompanion(
        serverId: Value(serverId),
        pendingSync: const Value(false),
        updatedAt: Value(DateTime.now()),
      ),
    );

    return true;
  }

  Future<bool> _processCreateSet(
    SyncQueueData item,
    Map<String, dynamic> payload,
  ) async {
    final setRow = await (_db.select(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(item.entityLocalId)))
        .getSingleOrNull();
    if (setRow == null) return true;
    if (setRow.deletedAt != null) return true;

    final session = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(setRow.sessionLocalId)))
        .getSingleOrNull();

    final sessionServerId = session?.serverId;
    if (sessionServerId == null) {
      return false;
    }

    final response = await _dio.post(
      '/workouts/sessions/$sessionServerId/sets',
      data: _sanitizeSetPayload(payload),
    );
    final data = response.data as Map<String, dynamic>;
    final serverId = data['id'] as int?;
    if (serverId == null) return false;

    await (_db.update(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(setRow.localId)))
        .write(
      WorkoutSetsCompanion(
        serverId: Value(serverId),
        pendingSync: const Value(false),
        updatedAt: Value(DateTime.now()),
      ),
    );

    return true;
  }

  Future<bool> _processUpdateSet(
    SyncQueueData item,
    Map<String, dynamic> payload,
  ) async {
    final setRow = await (_db.select(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(item.entityLocalId)))
        .getSingleOrNull();
    if (setRow != null && setRow.deletedAt != null) return true;
    final serverId = payload['server_id'] as int?;
    final sessionLocalId = payload['session_local_id'] as int?;
    if (serverId == null || sessionLocalId == null) return true;

    final session = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(sessionLocalId)))
        .getSingleOrNull();

    final sessionServerId = session?.serverId;
    if (sessionServerId == null) return false;

    await _dio.put(
      '/workouts/sessions/$sessionServerId/sets/$serverId',
      data: _sanitizeSetPayload(payload),
    );

    await (_db.update(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(item.entityLocalId)))
        .write(
      WorkoutSetsCompanion(
        pendingSync: const Value(false),
        updatedAt: Value(DateTime.now()),
      ),
    );

    return true;
  }

  Future<bool> _processDeleteSet(
    SyncQueueData item,
    Map<String, dynamic> payload,
  ) async {
    final serverId = payload['server_id'] as int?;
    final sessionLocalId = payload['session_local_id'] as int?;
    if (serverId == null || sessionLocalId == null) return true;

    final session = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(sessionLocalId)))
        .getSingleOrNull();

    final sessionServerId = session?.serverId;
    if (sessionServerId == null) return false;

    await _dio.delete('/workouts/sessions/$sessionServerId/sets/$serverId');
    final deletedRow = await (_db.select(_db.workoutSets)
          ..where((tbl) => tbl.localId.equals(item.entityLocalId)))
        .getSingleOrNull();
    if (deletedRow != null && deletedRow.deletedAt != null) {
      await (_db.delete(_db.workoutSets)
            ..where((tbl) => tbl.localId.equals(deletedRow.localId)))
          .go();
    }
    return true;
  }

  Map<String, dynamic> _sanitizeSessionPayload(Map<String, dynamic> payload) {
    return {
      if (payload['session_date'] != null) 'session_date': payload['session_date'],
      if (payload['plan_id'] != null) 'plan_id': payload['plan_id'],
      if (payload['day_id'] != null) 'day_id': payload['day_id'],
      if (payload['notes'] != null) 'notes': payload['notes'],
    };
  }

  Map<String, dynamic> _sanitizeSetPayload(Map<String, dynamic> payload) {
    return {
      if (payload['exercise_id'] != null) 'exercise_id': payload['exercise_id'],
      if (payload['set_index'] != null) 'set_index': payload['set_index'],
      if (payload['weight'] != null) 'weight': payload['weight'],
      if (payload['reps'] != null) 'reps': payload['reps'],
      if (payload['rir'] != null) 'rir': payload['rir'],
      if (payload['created_at'] != null) 'created_at': payload['created_at'],
      if (payload['logged_at'] != null) 'logged_at': payload['logged_at'],
      if (payload['tempo'] != null) 'tempo': payload['tempo'],
      if (payload['notes'] != null) 'notes': payload['notes'],
    };
  }

  Future<void> _syncMuscleGroups() async {
    final response = await _dio.get('/exercises/muscle-groups');
    final data = (response.data as List<dynamic>)
        .cast<Map<String, dynamic>>()
        .map((item) => MuscleGroupsCompanion.insert(
              id: Value(item['id'] as int),
              name: item['name'] as String,
            ))
        .toList();

    await _db.transaction(() async {
      await _db.delete(_db.muscleGroups).go();
      if (data.isNotEmpty) {
        await _db.batch((batch) => batch.insertAll(_db.muscleGroups, data));
      }
    });
  }

  Future<void> _syncExercises() async {
    final response = await _dio.get('/exercises');
    final data = (response.data as List<dynamic>)
        .cast<Map<String, dynamic>>()
        .map((item) => ExercisesCompanion.insert(
              id: Value(item['id'] as int),
              name: item['name'] as String,
              muscleGroupId: item['muscle_group_id'] as int,
              isStrengthExercise: Value(
                (item['is_strength_exercise'] as bool?) ?? false,
              ),
            ))
        .toList();

    await _db.transaction(() async {
      await _db.delete(_db.exercises).go();
      if (data.isNotEmpty) {
        await _db.batch((batch) => batch.insertAll(_db.exercises, data));
      }
    });
  }

  Future<void> _seedFromAssetsIfEmpty() async {
    final existingMuscles = await _db.select(_db.muscleGroups).get();
    final existingExercises = await _db.select(_db.exercises).get();
    if (existingMuscles.isNotEmpty || existingExercises.isNotEmpty) {
      return;
    }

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

final syncServiceProvider = Provider<SyncService>((ref) {
  return SyncService(
    dio: ref.read(dioProvider),
    db: ref.read(appDatabaseProvider),
  );
});
