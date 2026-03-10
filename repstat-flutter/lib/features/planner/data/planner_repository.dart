import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/seed/seed_loader.dart';

class WorkoutPlan {
  WorkoutPlan({
    required this.id,
    required this.name,
    required this.description,
    required this.isActive,
  });

  final int id;
  final String name;
  final String? description;
  final bool isActive;

  factory WorkoutPlan.fromJson(Map<String, dynamic> json) {
    return WorkoutPlan(
      id: json['id'] as int,
      name: json['name'] as String,
      description: json['description'] as String?,
      isActive: (json['is_active'] as bool?) ?? true,
    );
  }
}

class PlanDay {
  PlanDay({
    required this.id,
    required this.name,
    required this.orderIndex,
    required this.exercises,
  });

  final int id;
  final String name;
  final int orderIndex;
  final List<PlanExercise> exercises;

  factory PlanDay.fromJson(Map<String, dynamic> json) {
    final exercises = (json['exercises'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>()
        .map(PlanExercise.fromJson)
        .toList();

    return PlanDay(
      id: json['id'] as int,
      name: json['name'] as String,
      orderIndex: json['order_index'] as int,
      exercises: exercises,
    );
  }
}

class PlanExercise {
  PlanExercise({
    required this.id,
    required this.exerciseId,
    required this.orderIndex,
  });

  final int id;
  final int exerciseId;
  final int orderIndex;

  factory PlanExercise.fromJson(Map<String, dynamic> json) {
    return PlanExercise(
      id: json['id'] as int,
      exerciseId: json['exercise_id'] as int,
      orderIndex: json['order_index'] as int,
    );
  }
}

class WorkoutPlanDetail {
  WorkoutPlanDetail({
    required this.id,
    required this.name,
    required this.description,
    required this.days,
  });

  final int id;
  final String name;
  final String? description;
  final List<PlanDay> days;

  factory WorkoutPlanDetail.fromJson(Map<String, dynamic> json) {
    final days = (json['days'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>()
        .map(PlanDay.fromJson)
        .toList();

    return WorkoutPlanDetail(
      id: json['id'] as int,
      name: json['name'] as String,
      description: json['description'] as String?,
      days: days,
    );
  }
}

class PlannerRepository {
  PlannerRepository(this._dio) : _seedLoader = SeedLoader();

  final Dio _dio;
  final SeedLoader _seedLoader;

  Future<List<WorkoutPlan>> fetchPlans() async {
    try {
      final response = await _dio.get('/planner/plans');
      final data = (response.data as List<dynamic>)
          .cast<Map<String, dynamic>>()
          .map(WorkoutPlan.fromJson)
          .toList();
      return data;
    } on DioException {
      if (!AppConfig.showDevLogin) rethrow;
      try {
        final plans = await _seedLoader.loadList('assets/seed/plans.json');
        return plans.map(WorkoutPlan.fromJson).toList();
      } catch (_) {
        return _fallbackPlans;
      }
    }
  }

  Future<WorkoutPlanDetail> fetchPlanDetail(int planId) async {
    try {
      final response = await _dio.get('/planner/plans/$planId/detail');
      return WorkoutPlanDetail.fromJson(response.data as Map<String, dynamic>);
    } on DioException {
      if (!AppConfig.showDevLogin) rethrow;
      try {
        final plans = await _seedLoader.loadList('assets/seed/plans.json');
        final days = await _seedLoader.loadList('assets/seed/plan_days.json');
        final exercises =
            await _seedLoader.loadList('assets/seed/plan_exercises.json');

        final plan = plans
            .map(WorkoutPlan.fromJson)
            .firstWhere((p) => p.id == planId, orElse: () => plans.isNotEmpty
                ? WorkoutPlan.fromJson(plans.first)
                : WorkoutPlan(id: planId, name: 'Plan', description: null, isActive: true));

        final planDays = days
            .where((d) => d['plan_id'] == plan.id)
            .map((d) {
              final dayExercises = exercises
                  .where((ex) => ex['day_id'] == d['id'])
                  .map(PlanExercise.fromJson)
                  .toList();
              return PlanDay(
                id: d['id'] as int,
                name: d['name'] as String,
                orderIndex: d['order_index'] as int,
                exercises: dayExercises,
              );
            })
            .toList();

        return WorkoutPlanDetail(
          id: plan.id,
          name: plan.name,
          description: plan.description,
          days: planDays,
        );
      } catch (_) {
        return _fallbackDetail(planId);
      }
    }
  }
}

final plannerRepositoryProvider = Provider<PlannerRepository>((ref) {
  return PlannerRepository(ref.read(dioProvider));
});

final List<WorkoutPlan> _fallbackPlans = [
  WorkoutPlan(
    id: 1,
    name: 'PPL',
    description: 'Klasszikus felosztás: Nyomó, Húzó, Láb.',
    isActive: true,
  ),
  WorkoutPlan(
    id: 2,
    name: 'Arnold Split',
    description: 'Mell-Hát, Váll-Kar, Láb felosztás.',
    isActive: true,
  ),
];

WorkoutPlanDetail _fallbackDetail(int planId) {
  final plan = _fallbackPlans.firstWhere(
    (p) => p.id == planId,
    orElse: () => _fallbackPlans.first,
  );

  if (plan.id == 1) {
    return WorkoutPlanDetail(
      id: plan.id,
      name: plan.name,
      description: plan.description,
      days: [
        PlanDay(
          id: 101,
          name: 'Push',
          orderIndex: 1,
          exercises: [
            PlanExercise(id: 1001, exerciseId: 1, orderIndex: 1),
            PlanExercise(id: 1002, exerciseId: 4, orderIndex: 2),
            PlanExercise(id: 1003, exerciseId: 16, orderIndex: 3),
          ],
        ),
        PlanDay(
          id: 102,
          name: 'Pull',
          orderIndex: 2,
          exercises: [
            PlanExercise(id: 1004, exerciseId: 6, orderIndex: 1),
            PlanExercise(id: 1005, exerciseId: 7, orderIndex: 2),
            PlanExercise(id: 1006, exerciseId: 10, orderIndex: 3),
          ],
        ),
        PlanDay(
          id: 103,
          name: 'Legs',
          orderIndex: 3,
          exercises: [
            PlanExercise(id: 1007, exerciseId: 11, orderIndex: 1),
            PlanExercise(id: 1008, exerciseId: 12, orderIndex: 2),
            PlanExercise(id: 1009, exerciseId: 15, orderIndex: 3),
          ],
        ),
      ],
    );
  }

  return WorkoutPlanDetail(
    id: plan.id,
    name: plan.name,
    description: plan.description,
    days: [
      PlanDay(
        id: 201,
        name: 'Mell + Hát',
        orderIndex: 1,
        exercises: [
          PlanExercise(id: 2001, exerciseId: 1, orderIndex: 1),
          PlanExercise(id: 2002, exerciseId: 7, orderIndex: 2),
          PlanExercise(id: 2003, exerciseId: 10, orderIndex: 3),
        ],
      ),
      PlanDay(
        id: 202,
        name: 'Váll + Kar',
        orderIndex: 2,
        exercises: [
          PlanExercise(id: 2004, exerciseId: 16, orderIndex: 1),
          PlanExercise(id: 2005, exerciseId: 17, orderIndex: 2),
          PlanExercise(id: 2006, exerciseId: 18, orderIndex: 3),
        ],
      ),
      PlanDay(
        id: 203,
        name: 'Láb',
        orderIndex: 3,
        exercises: [
          PlanExercise(id: 2007, exerciseId: 11, orderIndex: 1),
          PlanExercise(id: 2008, exerciseId: 12, orderIndex: 2),
          PlanExercise(id: 2009, exerciseId: 14, orderIndex: 3),
        ],
      ),
    ],
  );
}
