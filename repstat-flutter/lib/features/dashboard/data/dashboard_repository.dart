import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';

class DashboardStats {
  DashboardStats({
    required this.currentStreakWeeks,
    required this.weeklyVolume,
    required this.weeklyPrCount,
    required this.weeklyWorkoutCount,
  });

  final int currentStreakWeeks;
  final double weeklyVolume;
  final int weeklyPrCount;
  final int weeklyWorkoutCount;

  factory DashboardStats.fromJson(Map<String, dynamic> json) {
    return DashboardStats(
      currentStreakWeeks: json['current_streak_weeks'] as int? ?? 0,
      weeklyVolume: (json['weekly_volume'] as num?)?.toDouble() ?? 0,
      weeklyPrCount: json['weekly_pr_count'] as int? ?? 0,
      weeklyWorkoutCount: json['weekly_workout_count'] as int? ?? 0,
    );
  }
}

class LastWorkoutSummary {
  LastWorkoutSummary({
    required this.id,
    required this.sessionDate,
    required this.volume,
    required this.prCount,
    required this.exerciseCount,
    this.planName,
    this.dayName,
    this.nextPlanId,
    this.nextDayId,
    this.nextDayName,
  });

  final int id;
  final DateTime sessionDate;
  final double volume;
  final int prCount;
  final int exerciseCount;
  final String? planName;
  final String? dayName;
  final int? nextPlanId;
  final int? nextDayId;
  final String? nextDayName;

  factory LastWorkoutSummary.fromJson(Map<String, dynamic> json) {
    return LastWorkoutSummary(
      id: json['id'] as int,
      sessionDate: DateTime.parse(json['session_date'] as String),
      planName: json['plan_name'] as String?,
      dayName: json['day_name'] as String?,
      volume: (json['volume'] as num?)?.toDouble() ?? 0,
      prCount: json['pr_count'] as int? ?? 0,
      exerciseCount: json['exercise_count'] as int? ?? 0,
      nextPlanId: json['next_plan_id'] as int?,
      nextDayId: json['next_day_id'] as int?,
      nextDayName: json['next_day_name'] as String?,
    );
  }
}

class DashboardRepository {
  DashboardRepository(this._dio);

  final Dio _dio;

  Future<DashboardStats> fetchDashboardStats() async {
    try {
      final response = await _dio.get('/analytics/dashboard-stats');
      return DashboardStats.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        return DashboardStats(
          currentStreakWeeks: 3,
          weeklyVolume: 18250,
          weeklyPrCount: 2,
          weeklyWorkoutCount: 4,
        );
      }
      rethrow;
    }
  }

  Future<LastWorkoutSummary?> fetchLastWorkoutSummary() async {
    try {
      final response = await _dio.get('/analytics/last-workout-summary');
      if (response.data == null) return null;
      return LastWorkoutSummary.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (AppConfig.showDevLogin) {
        return LastWorkoutSummary(
          id: 1,
          sessionDate: DateTime.now().subtract(const Duration(days: 1)),
          planName: 'PPL',
          dayName: 'Push',
          volume: 7200,
          prCount: 1,
          exerciseCount: 6,
          nextPlanId: 1,
          nextDayId: 2,
          nextDayName: 'Pull',
        );
      }
      rethrow;
    }
  }
}

final dashboardRepositoryProvider = Provider<DashboardRepository>((ref) {
  return DashboardRepository(ref.read(dioProvider));
});
