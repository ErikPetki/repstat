import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../../core/network/api_client.dart';
import '../../../core/seed/seed_loader.dart';

class WorkoutSessionSummary {
  WorkoutSessionSummary({
    required this.id,
    required this.sessionDate,
    this.planName,
    this.dayName,
  });

  final int id;
  final DateTime sessionDate;
  final String? planName;
  final String? dayName;

  factory WorkoutSessionSummary.fromJson(Map<String, dynamic> json) {
    return WorkoutSessionSummary(
      id: json['id'] as int,
      sessionDate: DateTime.parse(json['session_date'] as String),
      planName: json['plan_name'] as String?,
      dayName: json['day_name'] as String?,
    );
  }
}

class WorkoutSetDetail {
  WorkoutSetDetail({
    required this.id,
    required this.exerciseId,
    required this.exerciseName,
    required this.setIndex,
    required this.weight,
    required this.reps,
    required this.rir,
  });

  final int id;
  final int exerciseId;
  final String? exerciseName;
  final int setIndex;
  final double? weight;
  final int? reps;
  final int? rir;

  factory WorkoutSetDetail.fromJson(Map<String, dynamic> json) {
    return WorkoutSetDetail(
      id: json['id'] as int,
      exerciseId: json['exercise_id'] as int,
      exerciseName: json['exercise_name'] as String?,
      setIndex: json['set_index'] as int,
      weight: (json['weight'] as num?)?.toDouble(),
      reps: json['reps'] as int?,
      rir: json['rir'] as int?,
    );
  }
}

class WorkoutSessionDetail {
  WorkoutSessionDetail({
    required this.session,
    required this.sets,
  });

  final WorkoutSessionSummary session;
  final List<WorkoutSetDetail> sets;

  factory WorkoutSessionDetail.fromJson(Map<String, dynamic> json) {
    final sessionJson = json['session'] as Map<String, dynamic>;
    final setsJson = (json['sets'] as List<dynamic>)
        .cast<Map<String, dynamic>>()
        .map(WorkoutSetDetail.fromJson)
        .toList();
    return WorkoutSessionDetail(
      session: WorkoutSessionSummary.fromJson(sessionJson),
      sets: setsJson,
    );
  }
}

class HistoryRepository {
  HistoryRepository(this._dio, this._db) : _seedLoader = SeedLoader();

  final Dio _dio;
  final AppDatabase _db;
  final SeedLoader _seedLoader;
  static Future<_DemoHistoryData>? _demoCache;

  Future<List<WorkoutSessionSummary>> fetchSessions({int limit = 200}) async {
    try {
      final response = await _dio.get('/workouts/sessions', queryParameters: {
        'limit': limit,
      });
      final data = (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(WorkoutSessionSummary.fromJson)
          .toList();
      return data;
    } on DioException {
      if (!AppConfig.showDevLogin) rethrow;
      final demo = await _loadDemo();
      return demo.sessions.take(limit).toList();
    }
  }

  Future<WorkoutSessionDetail> fetchSessionDetail(int sessionId) async {
    try {
      final response = await _dio.get('/workouts/sessions/$sessionId/detail');
      return WorkoutSessionDetail.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (!AppConfig.showDevLogin) rethrow;
      final demo = await _loadDemo();
      return demo.details[sessionId] ?? demo.details.values.first;
    }
  }

  Future<_DemoHistoryData> _loadDemo() {
    _demoCache ??= _buildDemoHistory();
    return _demoCache!;
  }

  Future<_DemoHistoryData> _buildDemoHistory() async {
    final plans = await _seedLoader.loadList('assets/seed/plans.json');
    final days = await _seedLoader.loadList('assets/seed/plan_days.json');
    final planExercises =
        await _seedLoader.loadList('assets/seed/plan_exercises.json');
    final exercises = await _seedLoader.loadList('assets/seed/exercises.json');

    final planNameById = {
      for (final plan in plans) plan['id'] as int: plan['name'] as String,
    };
    final exerciseNameById = {
      for (final ex in exercises) ex['id'] as int: ex['name'] as String,
    };

    final sortedDays = [...days]
      ..sort((a, b) {
        final planCompare =
            (a['plan_id'] as int).compareTo(b['plan_id'] as int);
        if (planCompare != 0) return planCompare;
        return (a['order_index'] as int).compareTo(b['order_index'] as int);
      });

    final planExercisesByDay = <int, List<Map<String, dynamic>>>{};
    for (final item in planExercises) {
      final dayId = item['day_id'] as int;
      planExercisesByDay.putIfAbsent(dayId, () => []).add(item);
    }
    for (final entry in planExercisesByDay.entries) {
      entry.value.sort(
          (a, b) => (a['order_index'] as int).compareTo(b['order_index'] as int));
    }

    final rng = Random(1337);
    final now = DateTime.now();
    const sessionCount = 30;
    final sessions = <WorkoutSessionSummary>[];
    final details = <int, WorkoutSessionDetail>{};

    for (var i = 0; i < sessionCount; i++) {
      final day = sortedDays[i % sortedDays.length];
      final dayId = day['id'] as int;
      final planId = day['plan_id'] as int;
      final sessionDate = now.subtract(Duration(days: (i * 2) + rng.nextInt(2)));

      final session = WorkoutSessionSummary(
        id: i + 1,
        sessionDate: sessionDate,
        planName: planNameById[planId],
        dayName: day['name'] as String,
      );
      sessions.add(session);

      final exercisesForDay = planExercisesByDay[dayId] ?? [];
      final sets = <WorkoutSetDetail>[];
      var setIndex = 1;

      for (final pe in exercisesForDay) {
        final exerciseId = pe['exercise_id'] as int;
        final targetSets = (pe['target_sets'] as int?) ?? 3;
        final targetReps = (pe['target_reps'] as int?) ?? 10;
        final cappedSets = targetSets.clamp(2, 4);
        final baseWeight = 20 + (exerciseId % 10) * 5 + rng.nextInt(10);

        for (var s = 0; s < cappedSets; s++) {
          final weight = baseWeight + (s == 0 ? 5 : 0) + rng.nextInt(5);
          final reps = targetReps + rng.nextInt(3) - 1;
          sets.add(
            WorkoutSetDetail(
              id: (i * 1000) + setIndex,
              exerciseId: exerciseId,
              exerciseName: exerciseNameById[exerciseId],
              setIndex: setIndex,
              weight: weight.toDouble(),
              reps: reps,
              rir: 1 + rng.nextInt(3),
            ),
          );
          setIndex += 1;
        }
      }

      details[session.id] = WorkoutSessionDetail(
        session: session,
        sets: sets,
      );
    }

    sessions.sort((a, b) => b.sessionDate.compareTo(a.sessionDate));
    return _DemoHistoryData(sessions: sessions, details: details);
  }

  Future<void> deleteSession(
    int sessionId, {
    DateTime? sessionDate,
    String? planName,
    String? dayName,
  }) async {
    try {
      await _dio.delete('/workouts/sessions/$sessionId');
    } on DioException catch (error) {
      if (error.response?.statusCode != 404 && !AppConfig.showDevLogin) {
        rethrow;
      }
    }

    final localSession = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.serverId.equals(sessionId)))
        .getSingleOrNull();
    if (localSession != null) {
      await _deleteLocalSession(localSession.localId);
      return;
    }

    final fallbackLocal = await (_db.select(_db.workoutSessions)
          ..where((tbl) => tbl.localId.equals(sessionId)))
        .getSingleOrNull();
    if (fallbackLocal != null) {
      await _deleteLocalSession(fallbackLocal.localId);
      return;
    }

    if (sessionDate != null) {
      final dayStart =
          DateTime(sessionDate.year, sessionDate.month, sessionDate.day);
      final dayEnd = dayStart.add(const Duration(days: 1));

      final candidates = await (_db.select(_db.workoutSessions)
            ..where((tbl) => tbl.serverId.isNull()))
          .get();

      for (final candidate in candidates) {
        if (candidate.sessionDate.isBefore(dayStart) ||
            !candidate.sessionDate.isBefore(dayEnd)) {
          continue;
        }
        final planMatches =
            planName == null || planName == candidate.planName;
        final dayMatches = dayName == null || dayName == candidate.dayName;
        if (planMatches && dayMatches) {
          await _deleteLocalSession(candidate.localId);
          break;
        }
      }
    }
  }

  Future<void> _deleteLocalSession(int localId) async {
    await _db.transaction(() async {
      await (_db.delete(_db.workoutSets)
            ..where((tbl) => tbl.sessionLocalId.equals(localId)))
          .go();
      await (_db.delete(_db.workoutSessions)
            ..where((tbl) => tbl.localId.equals(localId)))
          .go();
    });
  }
}

final historyRepositoryProvider = Provider<HistoryRepository>((ref) {
  return HistoryRepository(ref.read(dioProvider), ref.read(appDatabaseProvider));
});

class _DemoHistoryData {
  _DemoHistoryData({required this.sessions, required this.details});

  final List<WorkoutSessionSummary> sessions;
  final Map<int, WorkoutSessionDetail> details;
}
