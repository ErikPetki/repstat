import 'package:drift/drift.dart' show OrderingMode, OrderingTerm, innerJoin;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart' show ReorderableListView, ReorderableDragStartListener;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/theme/app_colors.dart';
import '../../exercises/data/exercises_repository.dart';
import '../../workout/data/workout_repository.dart';
import '../application/planner_controller.dart';
import '../data/planner_repository.dart';
import 'widgets/plan_edit_bottom_sheet.dart';
import 'widgets/target_params_edit_sheet.dart';

final plansProvider = FutureProvider<List<WorkoutPlan>>((ref) async {
  try {
    return await ref.read(plannerRepositoryProvider).fetchPlans();
  } catch (_) {
    ref.invalidateSelf();
    return await ref.read(plannerRepositoryProvider).fetchPlans();
  }
});

class PlanCardSummary {
  PlanCardSummary({
    required this.dayCount,
    required this.exerciseCount,
    required this.dayNames,
    required this.lastSessionDate,
  });

  final int dayCount;
  final int exerciseCount;
  final List<String> dayNames;
  final DateTime? lastSessionDate;
}

final planCardSummaryProvider =
    FutureProvider.family<PlanCardSummary, int>((ref, planId) async {
  final repo = ref.read(plannerRepositoryProvider);
  final detail = await repo.fetchPlanDetail(planId);
  final dayCount = detail.days.length;
  final exerciseCount = detail.days.fold<int>(
    0,
    (sum, day) => sum + day.exercises.length,
  );
  final dayNames = detail.days.map((day) => day.name).toList();

  final db = ref.read(appDatabaseProvider);
  final lastSession = await (db.select(db.workoutSessions)
        ..where((tbl) => tbl.planId.equals(planId))
        ..orderBy([
          (tbl) => OrderingTerm(
                expression: tbl.sessionDate,
                mode: OrderingMode.desc,
              ),
        ])
        ..limit(1))
      .getSingleOrNull();

  return PlanCardSummary(
    dayCount: dayCount,
    exerciseCount: exerciseCount,
    dayNames: dayNames,
    lastSessionDate: lastSession?.sessionDate,
  );
});

class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key});

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  bool _editMode = false;

  @override
  void initState() {
    super.initState();
    ref.read(exercisesRepositoryProvider).seedIfEmpty();
  }

  Future<void> _createPlan() async {
    final name = await showCupertinoModalPopup<String>(
      context: context,
      builder: (context) => const PlanEditBottomSheet(
        title: 'Új edzésterv',
        confirmLabel: 'Létrehozás',
      ),
    );
    if (name == null || name.trim().isEmpty) return;
    await ref.read(plannerControllerProvider).createPlan(name);
    ref.invalidate(plansProvider);
  }

  Future<void> _renamePlan(WorkoutPlan plan) async {
    final name = await showCupertinoModalPopup<String>(
      context: context,
      builder: (context) => PlanEditBottomSheet(
        title: 'Terv átnevezése',
        confirmLabel: 'Mentés',
        initialName: plan.name,
      ),
    );
    if (name == null || name.trim().isEmpty || name.trim() == plan.name) return;
    await ref.read(plannerControllerProvider).renamePlan(plan.id, name);
    ref.invalidate(plansProvider);
  }

  Future<void> _deletePlan(WorkoutPlan plan) async {
    final confirm = await showCupertinoDialog<bool>(
      context: context,
      builder: (context) => CupertinoAlertDialog(
        title: const Text('Edzésterv törlése'),
        content: Text('Biztos törlöd: ${plan.name}?'),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Mégse'),
          ),
          CupertinoDialogAction(
            onPressed: () => Navigator.of(context).pop(true),
            isDestructiveAction: true,
            child: const Text('Törlés'),
          ),
        ],
      ),
    );
    if (confirm != true) return;

    await ref.read(plannerControllerProvider).deletePlan(plan.id);
    ref.invalidate(plansProvider);
  }

  void _openPlan(WorkoutPlan plan) {
    Navigator.of(context).push(
      CupertinoPageRoute(
        builder: (_) => PlannerDetailScreen(
          planId: plan.id,
          planName: plan.name,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final plans = ref.watch(plansProvider);

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: const Text(
          'Edzéstervek',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        backgroundColor: const Color(0x00000000),
        border: null,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => ref.invalidate(plansProvider),
              child: const Icon(
                CupertinoIcons.refresh,
                color: AppColors.textPrimary,
                size: 20,
              ),
            ),
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => setState(() {
                _editMode = !_editMode;
              }),
              child: Icon(
                _editMode ? CupertinoIcons.check_mark : CupertinoIcons.pencil,
                color: AppColors.textPrimary,
                size: 20,
              ),
            ),
          ],
        ),
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: plans.when(
        data: (items) {
          if (items.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const EmptyState(
                      icon: CupertinoIcons.calendar,
                      title: 'Nincsenek edzéstervek',
                      subtitle: 'Hozz létre egy új tervet a kezdéshez.',
                    ),
                    if (_editMode) ...[
                      const SizedBox(height: 12),
                      CupertinoButton(
                        onPressed: _createPlan,
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(14),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: const [
                            Icon(CupertinoIcons.add,
                                color: AppColors.textPrimary, size: 18),
                            SizedBox(width: 6),
                            Text(
                              'Új terv',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            );
          }

          return Column(
            children: [
              Expanded(
                child: ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: items.length + 1,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (context, index) {
                    if (index == items.length) {
                      return Center(
                        child: CupertinoButton(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 18,
                            vertical: 10,
                          ),
                          onPressed: _createPlan,
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(16),
                          child: const Icon(
                            CupertinoIcons.add,
                            color: AppColors.textMuted,
                            size: 20,
                          ),
                        ),
                      );
                    }

                    final plan = items[index];
                    return _PlanCard(
                      plan: plan,
                      editMode: _editMode,
                      onOpen: () => _openPlan(plan),
                      onRename: () => _renamePlan(plan),
                      onDelete: () => _deletePlan(plan),
                    );
                  },
                ),
              ),
            ],
          );
        },
        loading: () =>
            const Center(child: CupertinoActivityIndicator()),
        error: (error, __) => Center(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text('Nem sikerult betolteni.\n$error'),
          ),
        ),
        ),
        ),
      ),
    );
  }
}

class PlannerDetailScreen extends ConsumerStatefulWidget {
  const PlannerDetailScreen({
    super.key,
    required this.planId,
    required this.planName,
  });

  final int planId;
  final String planName;

  @override
  ConsumerState<PlannerDetailScreen> createState() =>
      _PlannerDetailScreenState();
}

class _PlannerDetailScreenState extends ConsumerState<PlannerDetailScreen> {
  WorkoutPlanDetail? _detail;
  bool _loadingDetail = false;
  String? _detailError;
  Map<int, String> _exerciseNames = const {};
  int _selectedDayIndex = 0;
  int? _lastPerformanceDayId;
  Map<int, TargetLastPerformance> _lastPerformanceByExerciseId = {};

  @override
  void initState() {
    super.initState();
    _loadPlanDetail(widget.planId);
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

  Future<void> _loadPlanDetail(int planId) async {
    setState(() {
      _detail = null;
      _detailError = null;
      _loadingDetail = true;
    });

    try {
      final detail =
          await ref.read(plannerRepositoryProvider).fetchPlanDetail(planId);
      final names = await _loadExerciseNames(detail.days);
      if (!mounted) return;
      setState(() {
        _detail = detail;
        _exerciseNames = names;
        if (_selectedDayIndex >= detail.days.length) {
          _selectedDayIndex = 0;
        }
      });
    } catch (_) {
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

  Future<void> _addDay(WorkoutPlanDetail detail) async {
    final name = await showCupertinoModalPopup<String>(
      context: context,
      builder: (context) => const PlanEditBottomSheet(
        title: 'Új nap',
        confirmLabel: 'Hozzáadás',
        hintText: 'Nap neve',
      ),
    );
    if (name == null || name.trim().isEmpty) return;

    final nextOrder = detail.days.isEmpty
        ? 1
        : detail.days
                .map((day) => day.orderIndex)
                .fold<int>(0, (a, b) => a > b ? a : b) +
            1;
    await ref
        .read(plannerControllerProvider)
        .addDay(detail.id, name, orderIndex: nextOrder);
    await _loadPlanDetail(detail.id);
  }

  Future<void> _renameDay(PlanDay day) async {
    final name = await showCupertinoModalPopup<String>(
      context: context,
      builder: (context) => PlanEditBottomSheet(
        title: 'Nap átnevezése',
        confirmLabel: 'Mentés',
        initialName: day.name,
        hintText: 'Nap neve',
      ),
    );
    if (name == null || name.trim().isEmpty || name.trim() == day.name) return;
    await ref.read(plannerControllerProvider).renameDay(day.id, name.trim());
    await _loadPlanDetail(widget.planId);
  }

  Future<void> _addExercise(PlanDay day) async {
    final db = ref.read(appDatabaseProvider);
    final exercises = await (db.select(db.exercises)
          ..orderBy([(t) => OrderingTerm(expression: t.name)]))
        .get();
    if (!mounted) return;

    await showCupertinoModalPopup<void>(
      context: context,
      builder: (sheetContext) => _ExercisePickerSheet(
        exercises: exercises,
        onSelected: (exercise) async {
          final orderIndex = day.exercises.length + 1;
          await ref.read(plannerControllerProvider).addExerciseToDay(
                day.id,
                exerciseId: exercise.id,
                orderIndex: orderIndex,
              );
          if (!mounted) return;
          Navigator.of(sheetContext).pop();
          await _loadPlanDetail(widget.planId);
        },
      ),
    );
  }

  Future<void> _replaceExercise(PlanExercise ex) async {
    final db = ref.read(appDatabaseProvider);
    final exercises = await (db.select(db.exercises)
          ..orderBy([(t) => OrderingTerm(expression: t.name)]))
        .get();
    if (!mounted) return;

    await showCupertinoModalPopup<void>(
      context: context,
      builder: (sheetContext) => _ExercisePickerSheet(
        exercises: exercises,
        onSelected: (exercise) async {
          await ref.read(plannerControllerProvider).replacePlanExercise(
                ex.id,
                exerciseId: exercise.id,
              );
          if (!mounted) return;
          Navigator.of(sheetContext).pop();
          await _loadPlanDetail(widget.planId);
        },
      ),
    );
  }

  Future<void> _loadLastPerformanceForDay(PlanDay day) async {
    final ids = day.exercises.map((e) => e.exerciseId).toSet();
    if (ids.isEmpty) {
      setState(() {
        _lastPerformanceByExerciseId = {};
        _lastPerformanceDayId = day.id;
      });
      return;
    }

    final db = ref.read(appDatabaseProvider);
    final rows = await (db.select(db.workoutSets).join([
          innerJoin(
            db.workoutSessions,
            db.workoutSessions.localId.equalsExp(db.workoutSets.sessionLocalId),
          ),
      ])
          ..where(db.workoutSets.exerciseId.isIn(ids))
          ..where(db.workoutSets.deletedAt.isNull())
          ..orderBy([
            OrderingTerm(
              expression: db.workoutSessions.sessionDate,
              mode: OrderingMode.desc,
            ),
            OrderingTerm(
              expression: db.workoutSets.setIndex,
              mode: OrderingMode.desc,
            ),
          ]))
        .get();

    final latestByExercise = <int, TargetLastPerformance>{};
    for (final row in rows) {
      final set = row.readTable(db.workoutSets);
      final session = row.readTable(db.workoutSessions);
      if (latestByExercise.containsKey(set.exerciseId)) continue;
      latestByExercise[set.exerciseId] = TargetLastPerformance(
        sessionDate: session.sessionDate,
        weight: set.weight,
        reps: set.reps,
        rir: set.rir,
      );
    }

    if (!mounted) return;
    setState(() {
      _lastPerformanceByExerciseId = latestByExercise;
      _lastPerformanceDayId = day.id;
    });
  }

  Future<void> _duplicateDay(PlanDay day) async {
    await ref.read(plannerControllerProvider).duplicateDay(day.id);
    await _loadPlanDetail(widget.planId);
    if (_detail != null) {
      final days = [..._detail!.days]
        ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));
      if (days.isNotEmpty) {
        setState(() {
          _selectedDayIndex = days.length - 1;
        });
      }
    }
  }

  Future<void> _removeDay(PlanDay day, WorkoutPlanDetail detail) async {
    final confirm = await showCupertinoDialog<bool>(
      context: context,
      builder: (context) => CupertinoAlertDialog(
        title: const Text('Nap törlése'),
        content: Text('Biztos törlöd: ${day.name}?'),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Mégse'),
          ),
          CupertinoDialogAction(
            onPressed: () => Navigator.of(context).pop(true),
            isDestructiveAction: true,
            child: const Text('Törlés'),
          ),
        ],
      ),
    );
    if (confirm != true) return;

    await ref.read(plannerControllerProvider).removeDay(day.id);
    await _loadPlanDetail(detail.id);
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
    final days = _sortedDays();
    final safeIndex =
        days.isEmpty ? 0 : _selectedDayIndex.clamp(0, days.length - 1);
    final currentDay = days.isEmpty ? null : days[safeIndex];
    final detail = _detail;
    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        transitionBetweenRoutes: false,
        middle: Text(
          widget.planName,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w700,
          ),
        ),
        backgroundColor: const Color(0x00000000),
        border: null,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => _loadPlanDetail(widget.planId),
              child: const Icon(
                CupertinoIcons.refresh,
                color: AppColors.textPrimary,
                size: 20,
              ),
            ),
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: currentDay == null || detail == null
                  ? null
                  : () => _showDayActions(currentDay, detail),
              child: const Icon(
                CupertinoIcons.ellipsis_vertical,
                color: AppColors.textPrimary,
                size: 20,
              ),
            ),
          ],
        ),
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: _buildDetailSection(),
        ),
      ),
    );
  }

  String _planSubtitle() {
    final detail = _detail;
    if (detail == null) return 'Betöltés...';
    final dayCount = detail.days.length;
    final exerciseCount = detail.days.fold<int>(
      0,
      (sum, day) => sum + day.exercises.length,
    );
    return '$dayCount nap • $exerciseCount gyakorlat';
  }

  Widget _buildDetailSection() {
    if (_loadingDetail) {
      return const Center(child: CupertinoActivityIndicator());
    }

    if (_detailError != null) {
      return Center(
        child: Text(
          _detailError!,
          style: const TextStyle(color: CupertinoColors.systemRed),
        ),
      );
    }

    final detail = _detail;
    if (detail == null) {
      return const Center(child: CupertinoActivityIndicator());
    }

    final days = _sortedDays();

    if (days.isEmpty) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const EmptyState(
              icon: CupertinoIcons.calendar,
              title: 'Nincs nap ebben a tervben',
              subtitle: 'Adj hozzá egy napot a folytatáshoz.',
            ),
            const SizedBox(height: 12),
            CupertinoButton(
              onPressed: () => _addDay(detail),
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(14),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: const [
                  Icon(CupertinoIcons.add,
                      color: AppColors.textPrimary, size: 18),
                  SizedBox(width: 6),
                  Text(
                    'Nap hozzáadása',
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    final safeIndex =
        _selectedDayIndex.clamp(0, days.length - 1);
    if (safeIndex != _selectedDayIndex) {
      _selectedDayIndex = safeIndex;
    }
    final selectedDay = days[safeIndex];
    if (_lastPerformanceDayId != selectedDay.id) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _loadLastPerformanceForDay(selectedDay);
        }
      });
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          _planSubtitle(),
          style: const TextStyle(
            color: AppColors.textMuted,
            fontSize: 12,
          ),
        ),
        const SizedBox(height: 12),
        _DayTabs(
          days: days,
          selectedIndex: safeIndex,
          onSelect: (index) => setState(() {
            _selectedDayIndex = index;
          }),
          onReorder: (oldIndex, newIndex) =>
              _reorderDays(days, oldIndex, newIndex),
        ),
        const SizedBox(height: 16),
        if (selectedDay.exercises.isEmpty)
          const EmptyState(
            icon: CupertinoIcons.add_circled,
            title: 'Nincs gyakorlat ebben a napban',
            subtitle: 'Adj hozzá gyakorlatot a szerkesztésben.',
          )
        else
          _ExerciseList(
            day: selectedDay,
            exerciseNames: _exerciseNames,
            onEditParams: _editTargetParams,
            onReorder: _reorderExercises,
            onReplace: _replaceExercise,
            onDelete: (planExerciseId) async {
              await ref
                  .read(plannerControllerProvider)
                  .deletePlanExercise(planExerciseId);
              await _loadPlanDetail(widget.planId);
            },
          ),
        const SizedBox(height: 16),
        CupertinoButton(
          onPressed: () => _startWorkout(selectedDay),
          color: AppColors.accent,
          borderRadius: BorderRadius.circular(16),
          padding: const EdgeInsets.symmetric(vertical: 16),
          child: const Text(
            'Edzés indítása',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    );
  }

  List<PlanDay> _sortedDays() {
    final detail = _detail;
    if (detail == null) return [];
    final days = [...detail.days]
      ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));
    return days;
  }

  Future<void> _showDayActions(
    PlanDay selectedDay,
    WorkoutPlanDetail detail,
  ) async {
    await showCupertinoModalPopup<void>(
      context: context,
      builder: (context) => CupertinoActionSheet(
        title: const Text('Szerkesztés'),
        actions: [
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.of(context).pop();
              _renameDay(selectedDay);
            },
            child: const Text('Nap átnevezése'),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.of(context).pop();
              _duplicateDay(selectedDay);
            },
            child: const Text('Nap duplikálása'),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.of(context).pop();
              _addExercise(selectedDay);
            },
            child: const Text('Gyakorlat hozzáadása'),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.of(context).pop();
              _addDay(detail);
            },
            child: const Text('Nap hozzáadása'),
          ),
          CupertinoActionSheetAction(
            isDestructiveAction: true,
            onPressed: () {
              Navigator.of(context).pop();
              _removeDay(selectedDay, detail);
            },
            child: const Text('Nap törlése'),
          ),
        ],
        cancelButton: CupertinoActionSheetAction(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Mégse'),
        ),
      ),
    );
  }

  Future<void> _editTargetParams(PlanExercise ex) async {
    final last = _lastPerformanceByExerciseId[ex.exerciseId];
    final result = await showCupertinoModalPopup<TargetParams>(
      context: context,
      builder: (context) => TargetParamsEditSheet(
        initialSets: ex.targetSets,
        initialReps: ex.targetReps,
        initialRir: ex.targetRir,
        initialRestSeconds: ex.targetRestSeconds,
        lastPerformance: last,
      ),
    );
    if (result == null) return;

    final updated = await ref.read(plannerControllerProvider).updateExerciseParams(
          ex.id,
          targetSets: result.targetSets,
          targetReps: result.targetReps,
          targetRir: result.targetRir,
          targetRestSeconds: result.targetRestSeconds,
        );

    if (updated == null) return;

    setState(() {
      final detail = _detail;
      if (detail == null) return;
      final updatedDays = detail.days.map((day) {
        final updatedExercises = day.exercises.map((item) {
          if (item.id != updated.id) return item;
          return PlanExercise(
            id: item.id,
            exerciseId: item.exerciseId,
            orderIndex: item.orderIndex,
            targetSets: updated.targetSets,
            targetReps: updated.targetReps,
            targetRir: updated.targetRir,
            targetRestSeconds: updated.targetRestSeconds,
          );
        }).toList();
        return PlanDay(
          id: day.id,
          name: day.name,
          orderIndex: day.orderIndex,
          exercises: updatedExercises,
        );
      }).toList();

      _detail = WorkoutPlanDetail(
        id: detail.id,
        name: detail.name,
        description: detail.description,
        days: updatedDays,
      );
    });
  }

  void _reorderDays(List<PlanDay> days, int oldIndex, int newIndex) {
    final adjusted = newIndex > oldIndex ? newIndex - 1 : newIndex;
    final reordered = [...days];
    final moved = reordered.removeAt(oldIndex);
    reordered.insert(adjusted, moved);

    final updatedDays = <PlanDay>[];
    for (var i = 0; i < reordered.length; i++) {
      final day = reordered[i];
      updatedDays.add(
        PlanDay(
          id: day.id,
          name: day.name,
          orderIndex: i + 1,
          exercises: day.exercises,
        ),
      );
    }

    setState(() {
      final detail = _detail;
      if (detail == null) return;
      _detail = WorkoutPlanDetail(
        id: detail.id,
        name: detail.name,
        description: detail.description,
        days: updatedDays,
      );
      if (_selectedDayIndex == oldIndex) {
        _selectedDayIndex = adjusted;
      } else if (oldIndex < _selectedDayIndex &&
          adjusted >= _selectedDayIndex) {
        _selectedDayIndex -= 1;
      } else if (oldIndex > _selectedDayIndex &&
          adjusted <= _selectedDayIndex) {
        _selectedDayIndex += 1;
      }
    });

    ref.read(plannerControllerProvider).reorderDay(days, oldIndex, newIndex);
  }

  void _reorderExercises(
    PlanDay day,
    List<PlanExercise> exercises,
    int oldIndex,
    int newIndex,
  ) {
    final adjusted = newIndex > oldIndex ? newIndex - 1 : newIndex;
    final reordered = [...exercises];
    final moved = reordered.removeAt(oldIndex);
    reordered.insert(adjusted, moved);

    final updatedExercises = <PlanExercise>[];
    for (var i = 0; i < reordered.length; i++) {
      final ex = reordered[i];
      updatedExercises.add(
        PlanExercise(
          id: ex.id,
          exerciseId: ex.exerciseId,
          orderIndex: i + 1,
          targetSets: ex.targetSets,
          targetReps: ex.targetReps,
          targetRir: ex.targetRir,
          targetRestSeconds: ex.targetRestSeconds,
        ),
      );
    }

    setState(() {
      final detail = _detail;
      if (detail == null) return;
      final updatedDays = detail.days.map((d) {
        if (d.id != day.id) return d;
        return PlanDay(
          id: d.id,
          name: d.name,
          orderIndex: d.orderIndex,
          exercises: updatedExercises,
        );
      }).toList();

      _detail = WorkoutPlanDetail(
        id: detail.id,
        name: detail.name,
        description: detail.description,
        days: updatedDays,
      );
    });

    ref.read(plannerControllerProvider).reorderExercise(
          day.id,
          exercises,
          oldIndex,
          newIndex,
        );
  }
}

class _PlanCard extends ConsumerWidget {
  const _PlanCard({
    required this.plan,
    required this.editMode,
    required this.onOpen,
    required this.onRename,
    required this.onDelete,
  });

  final WorkoutPlan plan;
  final bool editMode;
  final VoidCallback onOpen;
  final VoidCallback onRename;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summaryAsync = ref.watch(planCardSummaryProvider(plan.id));
    return CupertinoButton(
      padding: EdgeInsets.zero,
      onPressed: onOpen,
      pressedOpacity: 0.92,
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: AppColors.textMuted.withOpacity(0.2),
          ),
        ),
        child: Stack(
          children: [
            Positioned.fill(
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(18),
                  gradient: LinearGradient(
                    colors: [
                      AppColors.accent.withOpacity(0.14),
                      AppColors.surface.withOpacity(0.0),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          plan.name,
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w800,
                            fontSize: 20,
                          ),
                        ),
                      ),
                      if (editMode) ...[
                        CupertinoButton(
                          padding: EdgeInsets.zero,
                          onPressed: onRename,
                          child: const Icon(
                            CupertinoIcons.pencil,
                            size: 18,
                            color: AppColors.textMuted,
                          ),
                        ),
                        CupertinoButton(
                          padding: EdgeInsets.zero,
                          onPressed: onDelete,
                          child: const Icon(
                            CupertinoIcons.delete_simple,
                            size: 18,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 6),
                  summaryAsync.when(
                    data: (summary) => Text(
                      '${summary.dayCount} nap • ${summary.exerciseCount} gyakorlat',
                      style: const TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                    loading: () => const Text(
                      '...',
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                    error: (_, __) => const Text(
                      '...',
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  summaryAsync.when(
                    data: (summary) => Text(
                      _lastWorkoutLabel(summary.lastSessionDate),
                      style: const TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                    loading: () => const Text(
                      'Utoljára: -',
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                    error: (_, __) => const Text(
                      'Utoljára: -',
                      style: TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ExerciseList extends StatelessWidget {
  const _ExerciseList({
    required this.day,
    required this.exerciseNames,
    required this.onEditParams,
    required this.onReorder,
    required this.onDelete,
    required this.onReplace,
  });

  final PlanDay day;
  final Map<int, String> exerciseNames;
  final Future<void> Function(PlanExercise ex) onEditParams;
  final void Function(
    PlanDay day,
    List<PlanExercise> exercises,
    int oldIndex,
    int newIndex,
  ) onReorder;
  final Future<void> Function(int planExerciseId) onDelete;
  final Future<void> Function(PlanExercise ex) onReplace;

  @override
  Widget build(BuildContext context) {
    final exercises = [...day.exercises]
      ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));

    return ReorderableListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      buildDefaultDragHandles: false,
      itemCount: exercises.length,
      onReorder: (oldIndex, newIndex) => onReorder(
        day,
        exercises,
        oldIndex,
        newIndex,
      ),
      itemBuilder: (context, index) {
        final ex = exercises[index];
        return ReorderableDelayedDragStartListener(
          key: ValueKey('reorder-ex-${ex.id}'),
          index: index,
          child: Dismissible(
            key: ValueKey('ex-${ex.id}'),
            direction: DismissDirection.endToStart,
            background: Container(
              alignment: Alignment.centerRight,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              color: CupertinoColors.systemRed.withOpacity(0.9),
              child: const Icon(
                CupertinoIcons.delete_simple,
                color: CupertinoColors.white,
              ),
            ),
            onDismissed: (_) => onDelete(ex.id),
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      exerciseNames[ex.exerciseId] ??
                          'Ismeretlen gyakorlat',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  CupertinoButton(
                    padding: EdgeInsets.zero,
                    child: const Icon(
                      CupertinoIcons.slider_horizontal_3,
                      size: 18,
                      color: AppColors.textMuted,
                    ),
                    onPressed: () => onEditParams(ex),
                  ),
                  CupertinoButton(
                    padding: EdgeInsets.zero,
                    child: const Icon(
                      CupertinoIcons.arrow_2_squarepath,
                      size: 18,
                      color: AppColors.textMuted,
                    ),
                    onPressed: () => onReplace(ex),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _ExercisePreviewList extends StatelessWidget {
  const _ExercisePreviewList({
    required this.day,
    required this.exerciseNames,
    required this.lastPerformanceByExerciseId,
  });

  final PlanDay day;
  final Map<int, String> exerciseNames;
  final Map<int, TargetLastPerformance> lastPerformanceByExerciseId;

  @override
  Widget build(BuildContext context) {
    final exercises = [...day.exercises]
      ..sort((a, b) => a.orderIndex.compareTo(b.orderIndex));

    return Column(
      children: [
        for (final ex in exercises)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        exerciseNames[ex.exerciseId] ??
                            'Ismeretlen gyakorlat',
                        style: const TextStyle(
                          color: AppColors.textPrimary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        _lastPerformanceLabel(
                          lastPerformanceByExerciseId[ex.exerciseId],
                        ),
                        style: const TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  _targetLabel(ex),
                  style: const TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _DayTabs extends StatelessWidget {
  const _DayTabs({
    required this.days,
    required this.selectedIndex,
    required this.onSelect,
    required this.onReorder,
  });

  final List<PlanDay> days;
  final int selectedIndex;
  final ValueChanged<int> onSelect;
  final void Function(int oldIndex, int newIndex) onReorder;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final tabWidth =
            days.isEmpty ? constraints.maxWidth : constraints.maxWidth / days.length;
        return SizedBox(
          height: 46,
          child: ReorderableListView.builder(
            scrollDirection: Axis.horizontal,
            buildDefaultDragHandles: false,
            physics: const NeverScrollableScrollPhysics(),
            onReorder: onReorder,
            itemCount: days.length,
            itemBuilder: (context, index) {
              final day = days[index];
              return SizedBox(
                key: ValueKey('tab-${day.id}'),
                width: tabWidth,
                child: ReorderableDragStartListener(
                  index: index,
                  child: _DayTab(
                    label: day.name,
                    selected: index == selectedIndex,
                    onTap: () => onSelect(index),
                  ),
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class _DayTab extends StatelessWidget {
  const _DayTab({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final background = selected ? AppColors.accent : AppColors.surface;
    final textColor =
        selected ? AppColors.textPrimary : AppColors.textMuted;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: CupertinoButton(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        onPressed: onTap,
        color: background,
        borderRadius: BorderRadius.circular(16),
        child: Center(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              label,
              maxLines: 1,
              style: TextStyle(
                color: textColor,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String _targetLabel(PlanExercise ex) {
  final sets = ex.targetSets?.toString() ?? '-';
  final reps = ex.targetReps?.toString() ?? '-';
  final rir = ex.targetRir?.toString() ?? '-';
  return '$sets x $reps • RIR $rir';
}

String _lastPerformanceLabel(TargetLastPerformance? last) {
  if (last == null) return 'Legutóbb: -';
  final parts = <String>[];
  if (last.weight != null) parts.add('${last.weight} kg');
  if (last.reps != null) parts.add('${last.reps} ism');
  if (last.rir != null) parts.add('RIR ${last.rir}');
  if (parts.isEmpty) return 'Legutóbb: naplózva';
  return 'Legutóbb: ${parts.join(" × ")}';
}

class _ExercisePickerSheet extends StatefulWidget {
  const _ExercisePickerSheet({
    required this.exercises,
    required this.onSelected,
  });

  final List<Exercise> exercises;
  final void Function(Exercise exercise) onSelected;

  @override
  State<_ExercisePickerSheet> createState() => _ExercisePickerSheetState();
}

class _ExercisePickerSheetState extends State<_ExercisePickerSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final filtered = widget.exercises.where((exercise) {
      if (_query.trim().isEmpty) return true;
      return exercise.name.toLowerCase().contains(_query.toLowerCase());
    }).toList();

    final viewInsets = MediaQuery.of(context).viewInsets;
    return AnimatedPadding(
      padding: EdgeInsets.only(bottom: viewInsets.bottom),
      duration: const Duration(milliseconds: 200),
      curve: Curves.easeOut,
      child: SafeArea(
        top: true,
        child: Container(
          color: AppColors.background,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => FocusScope.of(context).unfocus(),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Gyakorlat választása',
                          style: TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                          ),
                        ),
                      ),
                      CupertinoButton(
                        padding: EdgeInsets.zero,
                        onPressed: () => Navigator.of(context).pop(),
                        child: const Icon(
                          CupertinoIcons.xmark_circle_fill,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  CupertinoTextField(
                    onChanged: (value) => setState(() => _query = value),
                    padding: const EdgeInsets.all(14),
                    placeholder: 'Keresés...',
                    placeholderStyle:
                        const TextStyle(color: AppColors.textMuted),
                    style: const TextStyle(color: AppColors.textPrimary),
                    prefix: const Padding(
                      padding: EdgeInsets.only(left: 12),
                      child: Icon(
                        CupertinoIcons.search,
                        color: AppColors.textMuted,
                        size: 18,
                      ),
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Flexible(
                    child: ListView.separated(
                      shrinkWrap: true,
                      itemCount: filtered.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final exercise = filtered[index];
                        return CupertinoButton(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
                          ),
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(14),
                          onPressed: () => widget.onSelected(exercise),
                          child: Row(
                            children: [
                              const Icon(
                                CupertinoIcons.add_circled,
                                color: AppColors.accent,
                                size: 18,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  exercise.name,
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DayPreviewChips extends StatelessWidget {
  const _DayPreviewChips({required this.dayNames});

  final List<String> dayNames;

  @override
  Widget build(BuildContext context) {
    if (dayNames.isEmpty) {
      return _Chip(label: 'Nincs nap');
    }

    final visible = dayNames.take(3).toList();
    final remaining = dayNames.length - visible.length;
    return Wrap(
      spacing: 8,
      runSpacing: 6,
      children: [
        for (final name in visible) _Chip(label: name),
        if (remaining > 0) _Chip(label: '+$remaining'),
      ],
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.background.withOpacity(0.6),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppColors.textMuted.withOpacity(0.2),
        ),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: AppColors.textPrimary,
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

String _lastWorkoutLabel(DateTime? date) {
  if (date == null) return 'Utoljára: -';
  final localDate = date.toLocal();
  final today = DateTime.now();
  final todayStart = DateTime(today.year, today.month, today.day);
  final dateStart =
      DateTime(localDate.year, localDate.month, localDate.day);
  final diff = todayStart.difference(dateStart).inDays;
  if (diff == 0) return 'Utoljára: Ma';
  if (diff == 1) return 'Utoljára: Tegnap';
  return 'Utoljára: $diff napja';
}
