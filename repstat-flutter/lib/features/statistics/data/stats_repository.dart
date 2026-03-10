import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';

class ExerciseSummary {
  ExerciseSummary({
    required this.id,
    required this.name,
    required this.isStrengthExercise,
    required this.muscleGroupId,
  });

  final int id;
  final String name;
  final bool isStrengthExercise;
  final int muscleGroupId;

  factory ExerciseSummary.fromJson(Map<String, dynamic> json) {
    return ExerciseSummary(
      id: json['id'] as int,
      name: json['name'] as String,
      isStrengthExercise: (json['is_strength_exercise'] as bool?) ?? false,
      muscleGroupId: json['muscle_group_id'] as int? ?? 0,
    );
  }
}

class PRItem {
  PRItem({
    required this.exerciseId,
    required this.exerciseName,
    required this.isStrengthExercise,
    required this.heaviestWeight,
    required this.maxReps,
    required this.bestVolume,
    required this.bestEstimatedOneRm,
  });

  final int exerciseId;
  final String? exerciseName;
  final bool isStrengthExercise;
  final double? heaviestWeight;
  final int? maxReps;
  final double? bestVolume;
  final double? bestEstimatedOneRm;

  factory PRItem.fromJson(Map<String, dynamic> json) {
    return PRItem(
      exerciseId: json['exercise_id'] as int,
      exerciseName: json['exercise_name'] as String?,
      isStrengthExercise: json['is_strength_exercise'] as bool? ?? false,
      heaviestWeight: (json['heaviest_weight'] as num?)?.toDouble(),
      maxReps: json['max_reps'] as int?,
      bestVolume: (json['best_volume'] as num?)?.toDouble(),
      bestEstimatedOneRm: (json['best_estimated_1rm'] as num?)?.toDouble(),
    );
  }
}

class TrendPoint {
  TrendPoint({
    required this.setId,
    required this.timestamp,
    required this.weight,
    required this.reps,
    required this.estimatedOneRm,
  });

  final int setId;
  final DateTime timestamp;
  final double weight;
  final int reps;
  final double? estimatedOneRm;

  factory TrendPoint.fromJson(Map<String, dynamic> json) {
    return TrendPoint(
      setId: json['set_id'] as int,
      timestamp: DateTime.parse(json['timestamp'] as String),
      weight: (json['weight'] as num).toDouble(),
      reps: json['reps'] as int,
      estimatedOneRm: (json['estimated_1rm'] as num?)?.toDouble(),
    );
  }
}

class TrendSeries {
  TrendSeries({
    required this.exerciseId,
    required this.exerciseName,
    required this.isStrengthExercise,
    required this.points,
  });

  final int exerciseId;
  final String? exerciseName;
  final bool isStrengthExercise;
  final List<TrendPoint> points;

  factory TrendSeries.fromJson(Map<String, dynamic> json) {
    final points = (json['points'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>()
        .map(TrendPoint.fromJson)
        .toList();
    return TrendSeries(
      exerciseId: json['exercise_id'] as int,
      exerciseName: json['exercise_name'] as String?,
      isStrengthExercise: json['is_strength_exercise'] as bool? ?? false,
      points: points,
    );
  }
}

class TrendResponse {
  TrendResponse({
    required this.days,
    required this.items,
  });

  final int days;
  final List<TrendSeries> items;

  factory TrendResponse.fromJson(Map<String, dynamic> json) {
    final items = (json['items'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>()
        .map(TrendSeries.fromJson)
        .toList();
    return TrendResponse(
      days: json['days'] as int? ?? 0,
      items: items,
    );
  }
}

class WeeklyVolumeExerciseItem {
  WeeklyVolumeExerciseItem({
    required this.exerciseId,
    required this.exerciseName,
    required this.weekStart,
    required this.weekEnd,
    required this.volume,
  });

  final int exerciseId;
  final String? exerciseName;
  final DateTime weekStart;
  final DateTime weekEnd;
  final double volume;

  factory WeeklyVolumeExerciseItem.fromJson(Map<String, dynamic> json) {
    return WeeklyVolumeExerciseItem(
      exerciseId: json['exercise_id'] as int,
      exerciseName: json['exercise_name'] as String?,
      weekStart: DateTime.parse(json['week_start'] as String),
      weekEnd: DateTime.parse(json['week_end'] as String),
      volume: (json['volume'] as num).toDouble(),
    );
  }
}

class WeeklyVolumeMuscleItem {
  WeeklyVolumeMuscleItem({
    required this.muscleGroupId,
    required this.muscleGroupName,
    required this.weekStart,
    required this.weekEnd,
    required this.volume,
  });

  final int muscleGroupId;
  final String? muscleGroupName;
  final DateTime weekStart;
  final DateTime weekEnd;
  final double volume;

  factory WeeklyVolumeMuscleItem.fromJson(Map<String, dynamic> json) {
    return WeeklyVolumeMuscleItem(
      muscleGroupId: json['muscle_group_id'] as int,
      muscleGroupName: json['muscle_group_name'] as String?,
      weekStart: DateTime.parse(json['week_start'] as String),
      weekEnd: DateTime.parse(json['week_end'] as String),
      volume: (json['volume'] as num).toDouble(),
    );
  }
}

class WeeklyVolumeResponse {
  WeeklyVolumeResponse({
    required this.weeklyVolumePerExercise,
    required this.weeklyVolumePerMuscleGroup,
  });

  final List<WeeklyVolumeExerciseItem> weeklyVolumePerExercise;
  final List<WeeklyVolumeMuscleItem> weeklyVolumePerMuscleGroup;

  factory WeeklyVolumeResponse.fromJson(Map<String, dynamic> json) {
    return WeeklyVolumeResponse(
      weeklyVolumePerExercise:
          (json['weekly_volume_per_exercise'] as List<dynamic>? ?? [])
              .cast<Map<String, dynamic>>()
              .map(WeeklyVolumeExerciseItem.fromJson)
              .toList(),
      weeklyVolumePerMuscleGroup:
          (json['weekly_volume_per_muscle_group'] as List<dynamic>? ?? [])
              .cast<Map<String, dynamic>>()
              .map(WeeklyVolumeMuscleItem.fromJson)
              .toList(),
    );
  }
}

class OneRmResponse {
  OneRmResponse({
    required this.days,
    required this.items,
  });

  final int days;
  final List<TrendSeries> items;

  factory OneRmResponse.fromJson(Map<String, dynamic> json) {
    return OneRmResponse(
      days: json['days'] as int? ?? 0,
      items: (json['items'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>()
          .map((item) => TrendSeries.fromJson({
                ...item,
                'is_strength_exercise': true,
              }))
          .toList(),
    );
  }
}

class TopSetHistoryItem {
  TopSetHistoryItem({
    required this.date,
    required this.weight,
    required this.reps,
    required this.rir,
  });

  final DateTime date;
  final double weight;
  final int reps;
  final int? rir;

  factory TopSetHistoryItem.fromJson(Map<String, dynamic> json) {
    return TopSetHistoryItem(
      date: DateTime.parse(json['date'] as String),
      weight: (json['weight'] as num).toDouble(),
      reps: json['reps'] as int,
      rir: json['rir'] as int?,
    );
  }
}

class SetsPerMuscleGroupItem {
  SetsPerMuscleGroupItem({
    required this.muscleGroup,
    required this.setCount,
    required this.strengthSetCount,
    required this.isolationSetCount,
    required this.sessionCount,
  });

  final String muscleGroup;
  final int setCount;
  final int strengthSetCount;
  final int isolationSetCount;
  final int sessionCount;

  factory SetsPerMuscleGroupItem.fromJson(Map<String, dynamic> json) {
    return SetsPerMuscleGroupItem(
      muscleGroup: json['muscle_group'] as String? ?? 'Ismeretlen',
      setCount: json['set_count'] as int? ?? 0,
      strengthSetCount: json['strength_set_count'] as int? ?? 0,
      isolationSetCount: json['isolation_set_count'] as int? ?? 0,
      sessionCount: json['session_count'] as int? ?? 0,
    );
  }
}

class HighestVolumeSession {
  HighestVolumeSession({
    required this.date,
    required this.volume,
    required this.setCount,
  });

  final DateTime date;
  final double volume;
  final int setCount;

  factory HighestVolumeSession.fromJson(Map<String, dynamic> json) {
    return HighestVolumeSession(
      date: DateTime.parse(json['date'] as String),
      volume: (json['volume'] as num).toDouble(),
      setCount: json['set_count'] as int? ?? 0,
    );
  }
}

class RepMaxItem {
  RepMaxItem({
    required this.reps,
    required this.weight,
  });

  final int reps;
  final double weight;

  factory RepMaxItem.fromJson(Map<String, dynamic> json) {
    return RepMaxItem(
      reps: json['reps'] as int,
      weight: (json['weight'] as num).toDouble(),
    );
  }
}

class StatsRepository {
  StatsRepository(this._dio);

  final Dio _dio;

  Future<List<ExerciseSummary>> fetchExercises() async {
    try {
      final response = await _dio.get('/exercises');
      final data = (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(ExerciseSummary.fromJson)
          .toList();
      return data;
    } on DioException {
      if (AppConfig.showDevLogin) {
        return [
          ExerciseSummary(
            id: 1,
            name: 'Fekvenyomas',
            isStrengthExercise: true,
            muscleGroupId: 1,
          ),
          ExerciseSummary(
            id: 10,
            name: 'Felhuzas',
            isStrengthExercise: true,
            muscleGroupId: 2,
          ),
          ExerciseSummary(
            id: 11,
            name: 'Guggolas',
            isStrengthExercise: true,
            muscleGroupId: 3,
          ),
        ];
      }
      rethrow;
    }
  }

  Future<List<PRItem>> fetchPr({int days = 36500, int? exerciseId}) async {
    try {
      final params = {'days': days};
      if (exerciseId != null) {
        params['exercise_id'] = exerciseId;
      }
      final response = await _dio.get('/analytics/pr', queryParameters: params);
      final data = (response.data as Map<String, dynamic>)['items'] as List<dynamic>;
      return data.cast<Map<String, dynamic>>().map(PRItem.fromJson).toList();
    } on DioException {
      if (AppConfig.showDevLogin) {
        return [
          PRItem(
            exerciseId: 1,
            exerciseName: 'Fekvenyomas',
            isStrengthExercise: true,
            heaviestWeight: 110,
            maxReps: 8,
            bestVolume: 2400,
            bestEstimatedOneRm: 140,
          ),
        ];
      }
      rethrow;
    }
  }

  Future<WeeklyVolumeResponse> fetchWeeklyVolume({
    int days = 30,
    int? exerciseId,
  }) async {
    try {
      final params = {'days': days};
      if (exerciseId != null) {
        params['exercise_id'] = exerciseId;
      }
      final response =
          await _dio.get('/analytics/weekly-volume', queryParameters: params);
      return WeeklyVolumeResponse.fromJson(
          response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        final now = DateTime.now();
        return WeeklyVolumeResponse(
          weeklyVolumePerExercise: [
            WeeklyVolumeExerciseItem(
              exerciseId: 1,
              exerciseName: 'Fekvenyomas',
              weekStart: now.subtract(const Duration(days: 21)),
              weekEnd: now.subtract(const Duration(days: 14)),
              volume: 12000,
            ),
            WeeklyVolumeExerciseItem(
              exerciseId: 1,
              exerciseName: 'Fekvenyomas',
              weekStart: now.subtract(const Duration(days: 14)),
              weekEnd: now.subtract(const Duration(days: 7)),
              volume: 13500,
            ),
            WeeklyVolumeExerciseItem(
              exerciseId: 1,
              exerciseName: 'Fekvenyomas',
              weekStart: now.subtract(const Duration(days: 7)),
              weekEnd: now,
              volume: 15200,
            ),
          ],
          weeklyVolumePerMuscleGroup: [],
        );
      }
      rethrow;
    }
  }

  Future<TrendResponse> fetchTrend({
    int days = 90,
    int? exerciseId,
    String downsample = 'auto',
    int pointsLimit = 24,
    int limit = 5,
  }) async {
    try {
      final params = {
        'days': days,
        'downsample': downsample,
        'points_limit': pointsLimit,
        'limit': limit,
      };
      if (exerciseId != null) {
        params['exercise_id'] = exerciseId;
      }
      final response = await _dio.get('/analytics/trend', queryParameters: params);
      return TrendResponse.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        final now = DateTime.now();
        return TrendResponse(
          days: days,
          items: [
            TrendSeries(
              exerciseId: 1,
              exerciseName: 'Fekvenyomas',
              isStrengthExercise: true,
              points: List.generate(
                8,
                (i) => TrendPoint(
                  setId: i + 1,
                  timestamp: now.subtract(Duration(days: (7 - i) * 3)),
                  weight: 80 + (i * 2),
                  reps: 6,
                  estimatedOneRm: 100 + (i * 2),
                ),
              ),
            ),
          ],
        );
      }
      rethrow;
    }
  }

  Future<OneRmResponse> fetchOneRm({
    required int exerciseId,
    int days = 90,
    String downsample = 'auto',
    int pointsLimit = 24,
  }) async {
    try {
      final params = {
        'days': days,
        'exercise_id': exerciseId,
        'downsample': downsample,
        'points_limit': pointsLimit,
      };
      final response = await _dio.get('/analytics/1rm', queryParameters: params);
      return OneRmResponse.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        final now = DateTime.now();
        return OneRmResponse(
          days: days,
          items: [
            TrendSeries(
              exerciseId: exerciseId,
              exerciseName: 'Fekvenyomas',
              isStrengthExercise: true,
              points: List.generate(
                8,
                (i) => TrendPoint(
                  setId: i + 1,
                  timestamp: now.subtract(Duration(days: (7 - i) * 3)),
                  weight: 85 + (i * 2),
                  reps: 5,
                  estimatedOneRm: 110 + (i * 2),
                ),
              ),
            ),
          ],
        );
      }
      rethrow;
    }
  }

  Future<List<TopSetHistoryItem>> fetchTopSetHistory({
    required int exerciseId,
    int days = 30,
  }) async {
    try {
      final response = await _dio.get('/analytics/top-set-history',
          queryParameters: {'exercise_id': exerciseId, 'days': days});
      return (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(TopSetHistoryItem.fromJson)
          .toList();
    } on DioException {
      if (AppConfig.showDevLogin) {
        final now = DateTime.now();
        return List.generate(
          5,
          (i) => TopSetHistoryItem(
            date: now.subtract(Duration(days: (4 - i) * 6)),
            weight: 80 + (i * 2),
            reps: 6,
            rir: 2,
          ),
        );
      }
      rethrow;
    }
  }

  Future<List<SetsPerMuscleGroupItem>> fetchSetsPerMuscleGroup({
    int days = 30,
  }) async {
    try {
      final response = await _dio.get('/analytics/sets-per-muscle-group',
          queryParameters: {'days': days});
      return (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(SetsPerMuscleGroupItem.fromJson)
          .toList();
    } on DioException {
      if (AppConfig.showDevLogin) {
        return [
          SetsPerMuscleGroupItem(
            muscleGroup: 'Mell',
            setCount: 24,
            strengthSetCount: 10,
            isolationSetCount: 14,
            sessionCount: 6,
          ),
          SetsPerMuscleGroupItem(
            muscleGroup: 'Hat',
            setCount: 20,
            strengthSetCount: 12,
            isolationSetCount: 8,
            sessionCount: 5,
          ),
        ];
      }
      rethrow;
    }
  }

  Future<HighestVolumeSession?> fetchHighestVolumeSession() async {
    try {
      final response = await _dio.get('/analytics/highest-volume-session');
      if (response.data == null) return null;
      return HighestVolumeSession.fromJson(
          response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        return HighestVolumeSession(
          date: DateTime.now().subtract(const Duration(days: 12)),
          volume: 24000,
          setCount: 32,
        );
      }
      rethrow;
    }
  }

  Future<List<RepMaxItem>> fetchRepMaxes({required int exerciseId}) async {
    try {
      final response = await _dio.get('/analytics/rep-maxes',
          queryParameters: {'exercise_id': exerciseId});
      return (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(RepMaxItem.fromJson)
          .toList();
    } on DioException {
      if (AppConfig.showDevLogin) {
        return [
          RepMaxItem(reps: 3, weight: 120),
          RepMaxItem(reps: 5, weight: 110),
          RepMaxItem(reps: 8, weight: 100),
        ];
      }
      rethrow;
    }
  }
}

final statsRepositoryProvider = Provider<StatsRepository>((ref) {
  return StatsRepository(ref.read(dioProvider));
});
