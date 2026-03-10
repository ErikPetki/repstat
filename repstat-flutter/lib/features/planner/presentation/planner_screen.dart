import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../exercises/data/exercises_repository.dart';
import '../../workout/data/workout_repository.dart';
import '../data/planner_repository.dart';

final plansProvider = FutureProvider<List<WorkoutPlan>>((ref) async {
  try {
    return await ref.read(plannerRepositoryProvider).fetchPlans();
  } catch (_) {
    ref.invalidateSelf();
    return await ref.read(plannerRepositoryProvider).fetchPlans();
  }
});

class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key});

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  int? _expandedPlanId;
  WorkoutPlanDetail? _detail;
  bool _loadingDetail = false;
  String? _detailError;
  Map<int, String> _exerciseNames = const {};

  @override
  void initState() {
    super.initState();
    ref.read(exercisesRepositoryProvider).seedIfEmpty();
  }

  Future<void> _togglePlan(WorkoutPlan plan) async {
    if (_expandedPlanId == plan.id) {
      setState(() {
        _expandedPlanId = null;
        _detail = null;
        _detailError = null;
      });
      return;
    }

    setState(() {
      _expandedPlanId = plan.id;
      _detail = null;
      _detailError = null;
      _loadingDetail = true;
    });

    try {
      final detail =
          await ref.read(plannerRepositoryProvider).fetchPlanDetail(plan.id);
      final names = await _loadExerciseNames(detail.days);
      if (!mounted) return;
      setState(() {
        _detail = detail;
        _exerciseNames = names;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _detailError = 'Nem sikerult betolteni a tervet.';
      });
    } finally {
      if (!mounted) return;
      setState(() {
        _loadingDetail = false;
      });
    }
  }

  Future<void> _startWorkout(PlanDay day) async {
    final repo = ref.read(workoutRepositoryProvider);
    final sessionId = await repo.createSession(
      sessionDate: DateTime.now(),
      planId: _detail?.id,
      dayId: day.id,
      planName: _detail?.name,
      dayName: day.name,
    );

    final exercises = [...day.exercises]
      ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));

    for (var i = 0; i < exercises.length; i++) {
      await repo.addSet(
        sessionLocalId: sessionId,
        exerciseId: exercises[i].exerciseId,
        setIndex: 1,
      );
    }

    if (!mounted) return;
    context.push('/workout/$sessionId');
  }

  Future<Map<int, String>> _loadExerciseNames(List<PlanDay> days) async {
    final ids = <int>{};
    for (final day in days) {
      for (final exercise in day.exercises) {
        ids.add(exercise.exerciseId);
      }
    }

    if (ids.isEmpty) return {};

    final db = ref.read(appDatabaseProvider);
    final results = await (db.select(db.exercises)
          ..where((tbl) => tbl.id.isIn(ids)))
        .get();

    return {
      for (final row in results) row.id: row.name,
    };
  }

  @override
  Widget build(BuildContext context) {
    final plans = ref.watch(plansProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Edzestervek'),
        actions: [
          IconButton(
            onPressed: () => ref.invalidate(plansProvider),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: plans.when(
        data: (items) {
          if (items.isEmpty) {
            return const Center(child: Text('Nincsenek edzestervek.'));
          }

          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final plan = items[index];
              final isExpanded = _expandedPlanId == plan.id;

              return Card(
                child: Column(
                  children: [
                    ListTile(
                      title: Text(plan.name),
                      subtitle:
                          plan.description == null ? null : Text(plan.description!),
                      trailing: Icon(
                        isExpanded
                            ? Icons.keyboard_arrow_up
                            : Icons.keyboard_arrow_down,
                      ),
                      onTap: () => _togglePlan(plan),
                    ),
                    if (isExpanded)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                        child: _buildDetailSection(),
                      ),
                  ],
                ),
              );
            },
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => Center(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text('Nem sikerult betolteni.\n$error'),
          ),
        ),
      ),
    );
  }

  Widget _buildDetailSection() {
    if (_loadingDetail) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 12),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (_detailError != null) {
      return Text(
        _detailError!,
        style: const TextStyle(color: Colors.redAccent),
      );
    }

    final detail = _detail;
    if (detail == null) {
      return const SizedBox.shrink();
    }

    final days = [...detail.days]
      ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final day in days) ...[
          Row(
            children: [
              Expanded(
                child: Text(
                  day.name,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
              Text('${day.exercises.length} gyakorlat'),
              const SizedBox(width: 8),
              TextButton(
                onPressed: () => _startWorkout(day),
                child: const Text('Inditas'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (day.exercises.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(left: 8, bottom: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final ex in (day.exercises.toList()
                    ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex))))
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Text(
                        '- ${_exerciseNames[ex.exerciseId] ?? 'Ismeretlen gyakorlat'}',
                        style: const TextStyle(fontSize: 13),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ],
    );
  }
}
