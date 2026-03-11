import 'dart:async';

import 'package:drift/drift.dart' show OrderingTerm;
import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/presentation/widgets/numpad_drawer.dart';
import '../../../core/sync/sync_service.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/rir_color_helper.dart';
import '../application/workout_controller.dart';
import '../data/workout_repository.dart';
import 'widgets/exercise_history_context.dart';

final activeSessionProvider = StreamProvider.family<WorkoutSession?, int>((ref, id) {
  final db = ref.read(appDatabaseProvider);
  return (db.select(db.workoutSessions)..where((tbl) => tbl.localId.equals(id)))
      .watchSingleOrNull();
});

final activeSetsProvider = StreamProvider.family<List<WorkoutSet>, int>((ref, id) {
  final db = ref.read(appDatabaseProvider);
  return (db.select(db.workoutSets)
        ..where((tbl) => tbl.sessionLocalId.equals(id))
        ..where((tbl) => tbl.deletedAt.isNull())
        ..orderBy([(t) => OrderingTerm(expression: t.setIndex)]))
      .watch();
});

final exercisesProvider = StreamProvider<List<Exercise>>((ref) {
  final db = ref.read(appDatabaseProvider);
  return (db.select(db.exercises)
        ..orderBy([(t) => OrderingTerm(expression: t.name)]))
      .watch();
});

final muscleGroupsProvider = StreamProvider<List<MuscleGroup>>((ref) {
  final db = ref.read(appDatabaseProvider);
  return (db.select(db.muscleGroups)
        ..orderBy([(t) => OrderingTerm(expression: t.name)]))
      .watch();
});

class ActiveWorkoutScreen extends ConsumerStatefulWidget {
  const ActiveWorkoutScreen({super.key, required this.sessionId});

  final int sessionId;

  @override
  ConsumerState<ActiveWorkoutScreen> createState() =>
      _ActiveWorkoutScreenState();
}

class _ActiveWorkoutScreenState extends ConsumerState<ActiveWorkoutScreen> {
  late final PageController _groupController;
  int _groupIndex = 0;
  double _pageOffset = 0;
  bool _autoPickerShown = false;
  bool _isPickerOpen = false;
  int? _lastCreatedSetId;
  bool _showSaveRipple = false;

  @override
  void dispose() {
    _groupController.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _groupController = PageController();
    _groupController.addListener(() {
      if (!_groupController.hasClients) return;
      setState(() {
        _pageOffset = _groupController.page ?? _groupIndex.toDouble();
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final sessionId = widget.sessionId;
    final sessionAsync = ref.watch(activeSessionProvider(sessionId));
    final setsAsync = ref.watch(activeSetsProvider(sessionId));
    final exercisesAsync = ref.watch(exercisesProvider);
    final dayStatsText = setsAsync.asData != null
        ? _compactStatsText(setsAsync.asData!.value)
        : '';

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: SizedBox(
          height: 48,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                sessionAsync.asData?.value?.dayName ?? 'Aktív edzés',
                style: const TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w700,
                  color: AppColors.accent,
                ),
              ),
              if (dayStatsText.isNotEmpty)
                Text(
                  dayStatsText,
                  style: const TextStyle(
                    color: AppColors.accent,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
            ],
          ),
        ),
        backgroundColor: const Color(0x00000000),
        border: null,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => _finishWorkout(context),
              child: const Icon(
                CupertinoIcons.check_mark_circled,
                color: AppColors.accent,
                size: 20,
              ),
            ),
          ],
        ),
      ),
      child: SafeArea(
        child: Stack(
          children: [
            Container(
              color: AppColors.background,
              child: sessionAsync.when(
        data: (session) {
          if (session == null) {
            return const Center(
              child: EmptyState(
                icon: CupertinoIcons.exclamationmark_triangle,
                title: 'Nincs ilyen edzés',
                subtitle: 'Próbáld újra a plannerből indítani.',
              ),
            );
          }

          return setsAsync.when(
            data: (sets) {
              if (sets.isEmpty) {
                return const Center(
                  child: EmptyState(
                    icon: CupertinoIcons.add_circled,
                    title: 'Nincs gyakorlat',
                    subtitle: 'Adj hozzá gyakorlatot a folytatáshoz.',
                  ),
                );
              }

              final exerciseMap = <int, Exercise>{};
              final exercises = exercisesAsync.asData?.value ?? const [];
              for (final ex in exercises) {
                exerciseMap[ex.id] = ex;
              }
              final groupedByExercise = <int, List<WorkoutSet>>{};
              final exerciseOrder = <int, int>{};
              for (final set in sets) {
                groupedByExercise.putIfAbsent(set.exerciseId, () => []).add(set);
                final current = exerciseOrder[set.exerciseId];
                if (current == null || set.localId < current) {
                  exerciseOrder[set.exerciseId] = set.localId;
                }
              }

              final buckets = <_ExerciseBucket>[];
              for (final entry in groupedByExercise.entries) {
                final exercise = exerciseMap[entry.key];
                final name = exercise?.name ?? 'Gyakorlat';
                buckets.add(
                  _ExerciseBucket(
                    exerciseId: entry.key,
                    name: name,
                    sets: entry.value,
                  ),
                );
              }

              buckets.sort((a, b) {
                final orderA = exerciseOrder[a.exerciseId] ?? 0;
                final orderB = exerciseOrder[b.exerciseId] ?? 0;
                if (orderA != orderB) return orderA.compareTo(orderB);
                return a.name.compareTo(b.name);
              });
              if (_groupIndex >= buckets.length) {
                _groupIndex = buckets.isEmpty ? 0 : buckets.length - 1;
              }

              if (!_autoPickerShown && buckets.isNotEmpty) {
                final firstExercise = buckets.first;
                final recorded = firstExercise.sets
                    .where((s) => s.weight != null || s.reps != null)
                    .toList();
                if (recorded.isEmpty) {
                  _autoPickerShown = true;
                  WidgetsBinding.instance.addPostFrameCallback((_) {
                    if (mounted) {
                      _showDraftSetPicker(
                        context,
                        sessionId: sessionId,
                        exerciseId: firstExercise.exerciseId,
                        startIndex: recorded.length + 1,
                      );
                    }
                  });
                }
              }

              return Column(
                children: [
                  if (buckets.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 2),
                      child: _ExerciseHeaderCarousel(
                        exercises: buckets,
                        pageOffset: _pageOffset,
                      ),
                    ),
                  Expanded(
                    child: buckets.isEmpty
                        ? const Center(
                            child: EmptyState(
                              icon: CupertinoIcons.add_circled,
                              title: 'Nincs gyakorlat',
                              subtitle: 'Adj hozzá gyakorlatot a folytatáshoz.',
                            ),
                          )
                        : PageView.builder(
                            controller: _groupController,
                            onPageChanged: (index) {
                              setState(() => _groupIndex = index);
                              if (_isPickerOpen) return;
                              final bucket = buckets[index];
                              final recorded = bucket.sets
                                  .where((s) =>
                                      s.weight != null || s.reps != null)
                                  .toList()
                                ..sort((a, b) =>
                                    a.setIndex.compareTo(b.setIndex));
                              final lastRecorded =
                                  recorded.isNotEmpty ? recorded.last : null;
                              WidgetsBinding.instance.addPostFrameCallback((_) {
                                if (!mounted) return;
                                _showDraftSetPicker(
                                  context,
                                  sessionId: sessionId,
                                  exerciseId: bucket.exerciseId,
                                  startIndex: recorded.length + 1,
                                  initialWeight: lastRecorded?.weight,
                                  initialReps: lastRecorded?.reps,
                                );
                              });
                            },
                            itemCount: buckets.length,
                            itemBuilder: (context, index) {
                              final bucket = buckets[index];
                              return _ExercisePage(
                                exercise: bucket,
                                isPickerOpen: _isPickerOpen,
                                highlightSetId: _lastCreatedSetId,
                                onAddSet: (currentSets) async {
                                  final recorded = currentSets
                                      .where((s) =>
                                          s.weight != null || s.reps != null)
                                      .toList()
                                    ..sort(
                                      (a, b) => a.setIndex.compareTo(b.setIndex),
                                    );
                                  final lastRecorded =
                                      recorded.isNotEmpty ? recorded.last : null;
                                  if (mounted) {
                                    await _showDraftSetPicker(
                                      context,
                                      sessionId: sessionId,
                                      exerciseId: bucket.exerciseId,
                                      startIndex: recorded.length + 1,
                                      initialWeight: lastRecorded?.weight,
                                      initialReps: lastRecorded?.reps,
                                    );
                                  }
                                },
                                onEditSet: (set) async {
                                  await _showSetPicker(context, set);
                                },
                                onDeleteSet: (set) async {
                                  await ref
                                      .read(workoutControllerProvider.notifier)
                                      .deleteSet(set.localId);
                                },
                                onUndoDelete: () {
                                  ref
                                      .read(workoutControllerProvider.notifier)
                                      .undoDelete()
                                      .then((_) {
                                    ref.invalidate(activeSetsProvider(sessionId));
                                  });
                                },
                              );
                            },
                          ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    child: CupertinoButton(
                      onPressed: () => _showAddExerciseSheet(
                        context,
                        exercises,
                        sessionId,
                      ),
                      color: AppColors.accent,
                      borderRadius: BorderRadius.circular(14),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: const [
                          Icon(
                            CupertinoIcons.add,
                            color: AppColors.textPrimary,
                            size: 18,
                          ),
                          SizedBox(width: 8),
                          Text(
                            'Új gyakorlat',
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
            loading: () =>
                const Center(child: CupertinoActivityIndicator()),
            error: (_, __) =>
                const Center(
                  child: EmptyState(
                    icon: CupertinoIcons.exclamationmark_triangle,
                    title: 'Hiba a betöltés közben',
                    subtitle: 'Próbáld újra később.',
                  ),
                ),
          );
        },
        loading: () => const Center(child: CupertinoActivityIndicator()),
        error: (_, __) =>
            const Center(
              child: EmptyState(
                icon: CupertinoIcons.exclamationmark_triangle,
                title: 'Hiba a betöltés közben',
                subtitle: 'Próbáld újra később.',
              ),
            ),
      ),
            ),
            _SaveRippleOverlay(visible: _showSaveRipple),
          ],
        ),
      ),
    );
  }

  Future<void> _showEditDialog(BuildContext context, WorkoutSet set) async {
    final weightController =
        TextEditingController(text: set.weight?.toString() ?? '');
    final repsController =
        TextEditingController(text: set.reps?.toString() ?? '');
    final rirController =
        TextEditingController(text: set.rir?.toString() ?? '');

    final result = await showCupertinoDialog<bool>(
      context: context,
      builder: (dialogContext) => CupertinoAlertDialog(
        title: Text('Set ${set.setIndex} szerkesztése'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 8),
            CupertinoTextField(
              controller: weightController,
              readOnly: true,
              placeholder: 'Súly (kg)',
              padding: const EdgeInsets.all(12),
              style: const TextStyle(color: AppColors.textPrimary),
              placeholderStyle: const TextStyle(color: AppColors.textMuted),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(12),
              ),
              onTap: () => _openNumpad(
                dialogContext,
                weightController,
                allowDecimal: true,
              ),
            ),
            const SizedBox(height: 8),
            CupertinoTextField(
              controller: repsController,
              readOnly: true,
              placeholder: 'Ismétlés',
              padding: const EdgeInsets.all(12),
              style: const TextStyle(color: AppColors.textPrimary),
              placeholderStyle: const TextStyle(color: AppColors.textMuted),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(12),
              ),
              onTap: () => _openNumpad(
                dialogContext,
                repsController,
                allowDecimal: false,
              ),
            ),
            const SizedBox(height: 8),
            CupertinoTextField(
              controller: rirController,
              readOnly: true,
              placeholder: 'RIR',
              padding: const EdgeInsets.all(12),
              style: const TextStyle(color: AppColors.textPrimary),
              placeholderStyle: const TextStyle(color: AppColors.textMuted),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(12),
              ),
              onTap: () => _openNumpad(
                dialogContext,
                rirController,
                allowDecimal: false,
              ),
            ),
          ],
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Mégse'),
          ),
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Mentés'),
          ),
        ],
      ),
    );

    if (result != true) return;

    final weight = double.tryParse(weightController.text.trim());
    final reps = int.tryParse(repsController.text.trim());
    final rir = int.tryParse(rirController.text.trim());

    await ref.read(workoutRepositoryProvider).updateSet(
          localId: set.localId,
          weight: weight,
          reps: reps,
          rir: rir,
        );
  }

  Future<void> _showSetPicker(BuildContext context, WorkoutSet set) async {
    setState(() => _isPickerOpen = true);
    var currentSet = set;
    final weights = <int>[for (var i = 0; i <= 200; i++) i];
    final reps = <int?>[null, for (var i = 1; i <= 50; i++) i];

    var useHalfStep =
        currentSet.weight != null && currentSet.weight!.abs() % 1 == 0.5;
    var selectedWeightIndex = weights.indexWhere(
      (v) => v.toDouble() == (currentSet.weight?.floorToDouble() ?? 0),
    );
    if (selectedWeightIndex == -1) selectedWeightIndex = 0;
    var selectedRepsIndex = reps.indexWhere((v) => v == currentSet.reps);
    if (selectedRepsIndex == -1) selectedRepsIndex = 0;

    await showCupertinoModalPopup<void>(
      context: context,
      barrierColor: const Color(0x00000000),
      builder: (sheetContext) {
        return StatefulBuilder(
          builder: (context, setState) {
            return Container(
              color: AppColors.background,
              height: 320,
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                    child: Row(
                      children: [
                        Text(
                          '${currentSet.setIndex}. szett',
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                          ),
                        ),
                        const Spacer(),
                        CupertinoSlidingSegmentedControl<bool>(
                          groupValue: useHalfStep,
                          children: const {
                            false: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 8),
                              child: Text('0'),
                            ),
                            true: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 8),
                              child: Text('0.5'),
                            ),
                          },
                          onValueChanged: (value) {
                            if (value == null) return;
                            setState(() => useHalfStep = value);
                          },
                        ),
                        const SizedBox(width: 8),
                      ],
                    ),
                  ),
                  Container(height: 1, color: const Color(0xFF1C1C1E)),
                  Expanded(
                    child: Row(
                      children: [
                        Expanded(
                          child: CupertinoPicker(
                            scrollController: FixedExtentScrollController(
                              initialItem: selectedWeightIndex,
                            ),
                            itemExtent: 36,
                            onSelectedItemChanged: (value) =>
                                setState(() => selectedWeightIndex = value),
                            children: [
                              for (final w in weights)
                                Text(
                                  useHalfStep ? '${w + 0.5} kg' : '$w kg',
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: CupertinoPicker(
                            scrollController: FixedExtentScrollController(
                              initialItem: selectedRepsIndex,
                            ),
                            itemExtent: 36,
                            onSelectedItemChanged: (value) =>
                                setState(() => selectedRepsIndex = value),
                            children: [
                              for (final r in reps)
                                Text(
                                  r == null ? '— ism' : '$r ism',
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    child: SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        onPressed: (reps[selectedRepsIndex] == null)
                            ? null
                            : () async {
                          final selectedWeight =
                              weights[selectedWeightIndex].toDouble() +
                                  (useHalfStep ? 0.5 : 0.0);
                          final selectedReps = reps[selectedRepsIndex];
                              await ref
                                  .read(workoutRepositoryProvider)
                                  .updateSet(
                                    localId: currentSet.localId,
                                    weight: selectedWeight,
                                    reps: selectedReps,
                                    rir: currentSet.rir,
                                  );
                              _triggerSaveRipple();
                          setState(
                            () => _lastCreatedSetId =
                                currentSet.localId,
                          );
                          WidgetsBinding.instance.addPostFrameCallback(
                            (_) {
                              if (!mounted) return;
                              Future.delayed(
                                      const Duration(milliseconds: 600))
                                  .then((_) {
                                if (mounted &&
                                    _lastCreatedSetId ==
                                        currentSet.localId) {
                                  setState(() =>
                                      _lastCreatedSetId = null);
                                }
                              });
                            },
                          );
                          if (!context.mounted) return;
                          _autoPickerShown = true;
                          setState(() => _isPickerOpen = true);
                        },
                        color: AppColors.accent,
                        borderRadius: BorderRadius.circular(14),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: const [
                            Icon(
                              CupertinoIcons.arrow_up,
                              size: 18,
                              color: AppColors.textPrimary,
                            ),
                            SizedBox(width: 8),
                            Text(
                              'Mentés',
                              style: TextStyle(
                                color: AppColors.textPrimary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (mounted) {
      setState(() => _isPickerOpen = false);
    }
  }

  Future<void> _showDraftSetPicker(
    BuildContext context, {
    required int sessionId,
    required int exerciseId,
    required int startIndex,
    double? initialWeight,
    int? initialReps,
  }) async {
    setState(() => _isPickerOpen = true);
    var currentIndex = startIndex;
    final weights = <int>[for (var i = 0; i <= 200; i++) i];
    final reps = <int?>[null, for (var i = 1; i <= 50; i++) i];

    var useHalfStep =
        initialWeight != null && initialWeight.abs() % 1 == 0.5;
    var selectedWeightIndex = weights.indexWhere(
      (v) => v.toDouble() == (initialWeight?.floorToDouble() ?? 0),
    );
    if (selectedWeightIndex == -1) selectedWeightIndex = 0;
    var selectedRepsIndex = reps.indexWhere((v) => v == initialReps);
    if (selectedRepsIndex == -1) selectedRepsIndex = 0;

    await showCupertinoModalPopup<void>(
      context: context,
      barrierColor: const Color(0x00000000),
      builder: (sheetContext) {
        return StatefulBuilder(
          builder: (context, setState) {
            return Container(
              color: AppColors.background,
              height: 320,
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                    child: Row(
                      children: [
                        Text(
                          '$currentIndex. szett',
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                          ),
                        ),
                        const Spacer(),
                        CupertinoSlidingSegmentedControl<bool>(
                          groupValue: useHalfStep,
                          children: const {
                            false: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 8),
                              child: Text('0'),
                            ),
                            true: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 8),
                              child: Text('0.5'),
                            ),
                          },
                          onValueChanged: (value) {
                            if (value == null) return;
                            setState(() => useHalfStep = value);
                          },
                        ),
                        const SizedBox(width: 8),
                      ],
                    ),
                  ),
                  Container(height: 1, color: const Color(0xFF1C1C1E)),
                  Expanded(
                    child: Row(
                      children: [
                        Expanded(
                          child: CupertinoPicker(
                            scrollController: FixedExtentScrollController(
                              initialItem: selectedWeightIndex,
                            ),
                            itemExtent: 36,
                            onSelectedItemChanged: (value) =>
                                setState(() => selectedWeightIndex = value),
                            children: [
                              for (final w in weights)
                                Text(
                                  useHalfStep ? '${w + 0.5} kg' : '$w kg',
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: CupertinoPicker(
                            scrollController: FixedExtentScrollController(
                              initialItem: selectedRepsIndex,
                            ),
                            itemExtent: 36,
                            onSelectedItemChanged: (value) =>
                                setState(() => selectedRepsIndex = value),
                            children: [
                              for (final r in reps)
                                Text(
                                  r == null ? '— ism' : '$r ism',
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    child: SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        onPressed: (reps[selectedRepsIndex] == null)
                            ? null
                            : () async {
                                final selectedWeight =
                                    weights[selectedWeightIndex].toDouble() +
                                        (useHalfStep ? 0.5 : 0.0);
                                final selectedReps =
                                    reps[selectedRepsIndex];
                                final newId = await ref
                                    .read(workoutRepositoryProvider)
                                    .addSet(
                                      sessionLocalId: sessionId,
                                      exerciseId: exerciseId,
                                      setIndex: currentIndex,
                                      weight: selectedWeight,
                                      reps: selectedReps,
                                    );
                                _triggerSaveRipple();
                                setState(() => _lastCreatedSetId = newId);
                                WidgetsBinding.instance.addPostFrameCallback(
                                  (_) {
                                    if (!mounted) return;
                                    Future.delayed(
                                            const Duration(milliseconds: 600))
                                        .then((_) {
                                      if (mounted &&
                                          _lastCreatedSetId == newId) {
                                        setState(() =>
                                            _lastCreatedSetId = null);
                                      }
                                    });
                                  },
                                );
                                setState(() => currentIndex += 1);
                                if (!context.mounted) return;
                                _autoPickerShown = true;
                                setState(() => _isPickerOpen = true);
                              },
                        color: AppColors.accent,
                        borderRadius: BorderRadius.circular(14),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: const [
                            Icon(
                              CupertinoIcons.arrow_up,
                              size: 18,
                              color: AppColors.textPrimary,
                            ),
                            SizedBox(width: 8),
                            Text(
                              'Mentés',
                              style: TextStyle(
                                color: AppColors.textPrimary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (mounted) {
      setState(() => _isPickerOpen = false);
    }
  }

  Future<List<WorkoutSet>> _loadSetsForExercise(
    int sessionLocalId,
    int exerciseId,
  ) async {
    final db = ref.read(appDatabaseProvider);
    return (db.select(db.workoutSets)
          ..where((tbl) => tbl.sessionLocalId.equals(sessionLocalId))
          ..where((tbl) => tbl.exerciseId.equals(exerciseId))
          ..where((tbl) => tbl.deletedAt.isNull())
          ..orderBy([(t) => OrderingTerm(expression: t.setIndex)]))
        .get();
  }

  void _triggerSaveRipple() {
    if (!mounted) return;
    setState(() => _showSaveRipple = true);
    Future.delayed(const Duration(milliseconds: 450)).then((_) {
      if (!mounted) return;
      setState(() => _showSaveRipple = false);
    });
  }


  Future<void> _openNumpad(
    BuildContext context,
    TextEditingController controller, {
    required bool allowDecimal,
  }) async {
    await showCupertinoModalPopup(
      context: context,
      builder: (sheetContext) => NumpadDrawer(
        initialValue: controller.text,
        allowDecimal: allowDecimal,
        onConfirm: (value) {
          controller.text = value;
        },
      ),
    );
  }

  void _showAddExerciseSheet(
    BuildContext context,
    List<Exercise> exercises,
    int sessionId,
  ) {
    showCupertinoModalPopup(
      context: context,
      builder: (sheetContext) {
        return _ExercisePicker(
          exercises: exercises,
          onSelected: (exercise) async {
            await ref.read(workoutRepositoryProvider).addSet(
                  sessionLocalId: sessionId,
                  exerciseId: exercise.id,
                  setIndex: 1,
                );
            if (mounted) {
              Navigator.of(sheetContext).pop();
            }
          },
        );
      },
    );
  }

  Future<void> _finishWorkout(BuildContext context) async {
    final sets = await ref.read(activeSetsProvider(widget.sessionId).future);
    final summary = _buildSummary(sets);

    final confirmed = await showCupertinoDialog<bool>(
      context: context,
      builder: (dialogContext) => CupertinoAlertDialog(
        title: const Text('Edzés befejezése'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Biztosan befejezed az edzést?'),
            const SizedBox(height: 12),
            Text('Szett: ${summary.setCount}'),
            Text('Gyakorlat: ${summary.exerciseCount}'),
            Text('Volumen: ${summary.volume.toStringAsFixed(0)} kg'),
          ],
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Mégse'),
          ),
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            isDestructiveAction: true,
            child: const Text('Befejezés'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    await ref.read(syncServiceProvider).processQueue();
    if (!mounted) return;
    Navigator.of(context).pop();
  }

  _WorkoutSummary _buildSummary(List<WorkoutSet> sets) {
    double volume = 0;
    final exercises = <int>{};
    for (final set in sets) {
      exercises.add(set.exerciseId);
      volume += (set.weight ?? 0) * (set.reps ?? 0);
    }
    return _WorkoutSummary(
      setCount: sets.length,
      exerciseCount: exercises.length,
      volume: volume,
    );
  }

  int? _resolveSupersetId(List<WorkoutSet> sets) {
    for (final set in sets) {
      if (set.supersetGroupId != null) {
        return set.supersetGroupId;
      }
    }
    return null;
  }
}

class _WorkoutSummary {
  _WorkoutSummary({
    required this.setCount,
    required this.exerciseCount,
    required this.volume,
  });

  final int setCount;
  final int exerciseCount;
  final double volume;
}

class _ExerciseBucket {
  const _ExerciseBucket({
    required this.exerciseId,
    required this.name,
    required this.sets,
  });

  final int exerciseId;
  final String name;
  final List<WorkoutSet> sets;
}

class _ExerciseHeaderCarousel extends StatelessWidget {
  const _ExerciseHeaderCarousel({
    required this.exercises,
    required this.pageOffset,
  });

  final List<_ExerciseBucket> exercises;
  final double pageOffset;

  @override
  Widget build(BuildContext context) {
    final index = pageOffset.round().clamp(0, exercises.length - 1);
    final prevIndex = index > 0 ? index - 1 : null;
    final nextIndex = index < exercises.length - 1 ? index + 1 : null;

    final progress = (pageOffset - index).clamp(-1.0, 1.0);
    final absProgress = progress.abs();

    final currentScale = 1.0 - (0.12 * absProgress);
    final currentOpacity = 1.0 - (0.4 * absProgress);
    final sideScale = 0.85 + (0.1 * absProgress);
    final sideOpacity = 0.5 + (0.3 * absProgress);

    final statsText = _compactStatsText(exercises[index].sets);

    return SizedBox(
      height: 48,
      child: Stack(
        alignment: Alignment.center,
        children: [
          if (prevIndex != null)
            Align(
              alignment: Alignment.centerLeft,
              child: Transform.translate(
                offset: Offset(-12 * (1 - absProgress), 0),
                child: Opacity(
                  opacity: sideOpacity,
                  child: Transform.scale(
                    scale: sideScale,
                    child: Text(
                      exercises[prevIndex].name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.textMuted,
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          if (nextIndex != null)
            Align(
              alignment: Alignment.centerRight,
              child: Transform.translate(
                offset: Offset(12 * (1 - absProgress), 0),
                child: Opacity(
                  opacity: sideOpacity,
                  child: Transform.scale(
                    scale: sideScale,
                    child: Text(
                      exercises[nextIndex].name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.right,
                      style: const TextStyle(
                        color: AppColors.textMuted,
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Transform.scale(
                scale: currentScale,
                child: Opacity(
                  opacity: currentOpacity,
                  child: Text(
                    exercises[index].name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.w700,
                      fontSize: 19,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 1),
              Text(
                statsText,
                style: const TextStyle(
                  color: AppColors.textMuted,
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

String _compactStatsText(List<WorkoutSet> sets) {
  final recorded =
      sets.where((s) => s.weight != null || s.reps != null).toList();
  final setCount = recorded.length;
  double volume = 0;
  for (final set in recorded) {
    volume += (set.weight ?? 0) * (set.reps ?? 0);
  }
  final volumeTons = volume / 1000;
  final volumeLabel = volumeTons >= 1
      ? '${volumeTons.toStringAsFixed(1)}t'
      : '${volume.toStringAsFixed(0)}kg';
  return '$setCount szett   |   $volumeLabel';
}

class _ExercisePage extends StatelessWidget {
  const _ExercisePage({
    required this.exercise,
    required this.onAddSet,
    required this.onEditSet,
    required this.onDeleteSet,
    required this.onUndoDelete,
    required this.isPickerOpen,
    required this.highlightSetId,
  });

  final _ExerciseBucket exercise;
  final void Function(List<WorkoutSet> currentSets) onAddSet;
  final void Function(WorkoutSet set) onEditSet;
  final void Function(WorkoutSet set) onDeleteSet;
  final VoidCallback onUndoDelete;
  final bool isPickerOpen;
  final int? highlightSetId;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 16),
      children: [
        const SizedBox(height: 24),
        _SetTable(
          sets: exercise.sets,
          highlightSetId: highlightSetId,
          onTapSet: onEditSet,
          onDeleteSet: onDeleteSet,
          onUndoDelete: onUndoDelete,
        ),
        const SizedBox(height: 8),
        _TableAddRow(
          isPickerOpen: isPickerOpen,
          onAddSet: () => onAddSet(exercise.sets),
        ),
      ],
    );
  }
}

class _ExerciseHeader extends StatelessWidget {
  const _ExerciseHeader({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w700,
              fontSize: 18,
            ),
          ),
        ),
      ],
    );
  }
}

class _SetTable extends StatelessWidget {
  const _SetTable({
    required this.sets,
    required this.highlightSetId,
    required this.onTapSet,
    required this.onDeleteSet,
    required this.onUndoDelete,
  });

  final List<WorkoutSet> sets;
  final int? highlightSetId;
  final void Function(WorkoutSet set) onTapSet;
  final void Function(WorkoutSet set) onDeleteSet;
  final VoidCallback onUndoDelete;

  @override
  Widget build(BuildContext context) {
    final sorted = [...sets]
      ..sort((a, b) => a.setIndex.compareTo(b.setIndex));
    final visible = sorted
        .where((s) => s.weight != null || s.reps != null)
        .toList();
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface.withOpacity(0.4),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppColors.textMuted.withOpacity(0.15),
        ),
      ),
      child: Column(
        children: [
          for (var i = 0; i < visible.length; i++) ...[
            _TableRow(
              displayIndex: i + 1,
              set: visible[i],
              highlight: visible[i].localId == highlightSetId,
              onTap: () => onTapSet(visible[i]),
              onDelete: () {
                onDeleteSet(visible[i]);
                if (!context.mounted) return;
                _showToast(
                  context,
                  'Szett törölve',
                  actionLabel: 'Visszavonás',
                  onAction: onUndoDelete,
                );
              },
            ),
            if (i != visible.length - 1) _TableDivider(),
          ],
        ],
      ),
    );
  }
}

class _TableRow extends StatelessWidget {
  const _TableRow({
    required this.displayIndex,
    required this.set,
    required this.highlight,
    required this.onTap,
    required this.onDelete,
  });

  final int displayIndex;
  final WorkoutSet set;
  final bool highlight;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final weight = _formatWeight(set.weight);
    final reps = set.reps?.toString() ?? '-';
    return Dismissible(
      key: ValueKey(
        'table-set-${set.localId}-${set.updatedAt.millisecondsSinceEpoch}',
      ),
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
      onDismissed: (_) => onDelete(),
      child: TweenAnimationBuilder<double>(
        tween: Tween<double>(
          begin: highlight ? 1.0 : 0.0,
          end: highlight ? 0.0 : 0.0,
        ),
        duration: const Duration(milliseconds: 600),
        builder: (context, value, child) {
          final slide = 0.18 * value;
          final glow = 0.45 * value;
          return Transform.translate(
            offset: Offset(0, slide * 24),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              decoration: BoxDecoration(
                color: AppColors.accent.withOpacity(0.20 * value),
                borderRadius: BorderRadius.circular(10),
                boxShadow: glow > 0
                    ? [
                        BoxShadow(
                          color: AppColors.accent.withOpacity(glow),
                          blurRadius: 16,
                          offset: const Offset(0, 4),
                        ),
                      ]
                    : [],
              ),
              child: child,
            ),
          );
        },
        child: GestureDetector(
          onTap: onTap,
          child: Stack(
            alignment: Alignment.center,
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  '$displayIndex.',
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Center(
                child: RichText(
                  text: TextSpan(
                    style: const TextStyle(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.w600,
                      fontSize: 17,
                    ),
                    children: [
                      TextSpan(text: weight),
                      const TextSpan(
                        text: ' kg',
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      const TextSpan(text: '  x  '),
                      TextSpan(text: reps),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String _formatWeight(double? value) {
  if (value == null) return '-';
  if (value % 1 == 0) {
    return value.toStringAsFixed(0);
  }
  return value.toStringAsFixed(1);
}

class _TableDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      height: 1,
      margin: const EdgeInsets.symmetric(horizontal: 12),
      color: AppColors.textMuted.withOpacity(0.15),
    );
  }
}

class _CompactStatsRow extends StatelessWidget {
  const _CompactStatsRow({required this.sets});

  final List<WorkoutSet> sets;

  @override
  Widget build(BuildContext context) {
    final recordedSets = sets
        .where((set) => set.weight != null || set.reps != null)
        .toList();
    final setCount = recordedSets.length;
    double volume = 0;
    final exerciseIds = <int>{};
    for (final set in recordedSets) {
      exerciseIds.add(set.exerciseId);
      volume += (set.weight ?? 0) * (set.reps ?? 0);
    }
    final volumeTons = volume / 1000;
    final volumeLabel = volumeTons >= 1
        ? '${volumeTons.toStringAsFixed(1)}t'
        : '${volume.toStringAsFixed(0)}kg';
    return Center(
      child: Text(
        '$setCount szett   |   $volumeLabel',
        style: const TextStyle(
          color: AppColors.textMuted,
          fontSize: 13,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

// _StatChunk and _StatDivider removed: compact single-line display.

class _SaveRippleOverlay extends StatelessWidget {
  const _SaveRippleOverlay({required this.visible});

  final bool visible;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      ignoring: true,
      child: Center(
        child: AnimatedScale(
          scale: visible ? 1.0 : 0.8,
          duration: const Duration(milliseconds: 450),
          curve: Curves.easeOut,
          child: AnimatedOpacity(
            opacity: visible ? 1.0 : 0.0,
            duration: const Duration(milliseconds: 450),
            curve: Curves.easeOut,
            child: Stack(
              alignment: Alignment.center,
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 450),
                  curve: Curves.easeOut,
                  width: visible ? 140 : 40,
                  height: visible ? 140 : 40,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.accent.withOpacity(0.18),
                  ),
                ),
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.accent.withOpacity(0.85),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.accent.withOpacity(0.35),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: const Icon(
                    CupertinoIcons.check_mark,
                    color: AppColors.textPrimary,
                    size: 32,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TableAddRow extends StatelessWidget {
  const _TableAddRow({
    required this.isPickerOpen,
    required this.onAddSet,
  });

  final bool isPickerOpen;
  final VoidCallback onAddSet;

  @override
  Widget build(BuildContext context) {
    return AnimatedOpacity(
      opacity: isPickerOpen ? 0.0 : 1.0,
      duration: const Duration(milliseconds: 140),
      child: IgnorePointer(
        ignoring: isPickerOpen,
        child: GestureDetector(
          onTap: onAddSet,
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 10),
            decoration: BoxDecoration(
              color: AppColors.accent.withOpacity(0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppColors.accent.withOpacity(0.4),
              ),
            ),
            child: const Center(
              child: Icon(
                CupertinoIcons.add,
                size: 18,
                color: AppColors.accent,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ExerciseCard extends StatelessWidget {
  const _ExerciseCard({
    required this.exerciseId,
    required this.exerciseName,
    required this.sets,
    required this.supersetGroupId,
    required this.onAddSet,
    required this.onEditSet,
    required this.onDeleteSet,
    required this.onUndoDelete,
  });

  final int exerciseId;
  final String exerciseName;
  final List<WorkoutSet> sets;
  final int? supersetGroupId;
  final VoidCallback onAddSet;
  final void Function(WorkoutSet set) onEditSet;
  final void Function(WorkoutSet set) onDeleteSet;
  final VoidCallback onUndoDelete;

  @override
  Widget build(BuildContext context) {
    final sorted = [...sets]..sort((a, b) => a.setIndex.compareTo(b.setIndex));

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  exerciseName,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              if (supersetGroupId != null)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.accent.withOpacity(0.15),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    'Superset ${supersetGroupId!}',
                    style: const TextStyle(
                      color: AppColors.accent,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          for (final set in sorted)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Dismissible(
                key: ValueKey('set-${set.localId}'),
                direction: DismissDirection.endToStart,
                background: Container(
                  alignment: Alignment.centerRight,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  decoration: BoxDecoration(
                    color: CupertinoColors.systemRed,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(
                    CupertinoIcons.delete,
                    color: CupertinoColors.white,
                  ),
                ),
                onDismissed: (_) {
                  onDeleteSet(set);
                  if (!context.mounted) return;
                  _showToast(
                    context,
                    'Szett törölve',
                    actionLabel: 'Visszavonás',
                    onAction: onUndoDelete,
                  );
                },
                child: Row(
                  children: [
                    Text(
                      '#${set.setIndex}',
                      style: const TextStyle(color: AppColors.textMuted),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        '${set.weight ?? '-'} kg',
                        style: const TextStyle(color: AppColors.textPrimary),
                      ),
                    ),
                    Expanded(
                      child: Text(
                        '${set.reps ?? '-'} ism',
                        style: const TextStyle(color: AppColors.textPrimary),
                      ),
                    ),
                    Text(
                      'RIR ${set.rir ?? '-'}',
                      style: TextStyle(
                        color: getRirColor(
                          set.rir,
                          brightness: Brightness.dark,
                        ),
                      ),
                    ),
                    CupertinoButton(
                      padding: EdgeInsets.zero,
                      onPressed: () => onEditSet(set),
                      child: const Icon(
                        CupertinoIcons.pencil,
                        size: 18,
                        color: AppColors.textMuted,
                      ),
                    ),
                    CupertinoButton(
                      padding: EdgeInsets.zero,
                      onPressed: () => onDeleteSet(set),
                      child: const Icon(
                        CupertinoIcons.delete_simple,
                        size: 18,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ExerciseHistoryContext(exerciseId: exerciseId),
          Align(
            alignment: Alignment.centerLeft,
            child: CupertinoButton(
              padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 0),
              onPressed: onAddSet,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: const [
                  Icon(CupertinoIcons.add, size: 16, color: AppColors.accent),
                  SizedBox(width: 6),
                  Text(
                    'Új set',
                    style: TextStyle(
                      color: AppColors.accent,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ExercisePicker extends StatefulWidget {
  const _ExercisePicker({
    required this.exercises,
    required this.onSelected,
  });

  final List<Exercise> exercises;
  final void Function(Exercise exercise) onSelected;

  @override
  State<_ExercisePicker> createState() => _ExercisePickerState();
}

class _ExercisePickerState extends State<_ExercisePicker> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final filtered = widget.exercises.where((exercise) {
      if (_query.trim().isEmpty) return true;
      return exercise.name.toLowerCase().contains(_query.toLowerCase());
    }).toList();

    return SafeArea(
      child: Container(
        color: AppColors.background,
        child: Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: 16 + MediaQuery.of(context).viewInsets.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CupertinoTextField(
                placeholder: 'Keresés...',
                padding: const EdgeInsets.all(14),
                style: const TextStyle(color: AppColors.textPrimary),
                placeholderStyle: const TextStyle(color: AppColors.textMuted),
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
                onChanged: (value) => setState(() => _query = value),
              ),
              const SizedBox(height: 12),
              SizedBox(
                height: 360,
                child: ListView.separated(
                  itemCount: filtered.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final exercise = filtered[index];
                    return GestureDetector(
                      onTap: () => widget.onSelected(exercise),
                      child: Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Text(
                          exercise.name,
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

void _showToast(
  BuildContext context,
  String message, {
  String? actionLabel,
  VoidCallback? onAction,
}) {
  final overlay = Overlay.of(context);
  if (overlay == null) return;
  late final OverlayEntry entry;
  entry = OverlayEntry(
    builder: (context) => Positioned(
      left: 0,
      right: 0,
      bottom: 0,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: GestureDetector(
            onTap: actionLabel != null && onAction != null
                ? () {
                    onAction();
                    entry.remove();
                  }
                : null,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              decoration: BoxDecoration(
                color: AppColors.surface.withOpacity(0.98),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppColors.textMuted.withOpacity(0.2),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      message,
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (actionLabel != null && onAction != null)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.accent.withOpacity(0.18),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        actionLabel,
                        style: const TextStyle(
                          color: AppColors.accent,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );

  overlay.insert(entry);
  Future.delayed(const Duration(seconds: 2)).then((_) {
    if (entry.mounted) entry.remove();
  });
}
