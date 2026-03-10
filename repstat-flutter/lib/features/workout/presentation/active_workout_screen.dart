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
        ..orderBy([(t) => OrderingTerm(expression: t.setIndex)]))
      .watch();
});

final exercisesProvider = StreamProvider<List<Exercise>>((ref) {
  final db = ref.read(appDatabaseProvider);
  return (db.select(db.exercises)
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
  Timer? _restTimer;
  Duration _restRemaining = Duration.zero;

  @override
  void dispose() {
    _restTimer?.cancel();
    super.dispose();
  }

  void _startRestTimer(Duration duration) {
    _restTimer?.cancel();
    setState(() {
      _restRemaining = duration;
    });

    _restTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_restRemaining.inSeconds <= 1) {
        timer.cancel();
        setState(() {
          _restRemaining = Duration.zero;
        });
        return;
      }
      setState(() {
        _restRemaining = Duration(seconds: _restRemaining.inSeconds - 1);
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final sessionId = widget.sessionId;
    final sessionAsync = ref.watch(activeSessionProvider(sessionId));
    final setsAsync = ref.watch(activeSetsProvider(sessionId));
    final exercisesAsync = ref.watch(exercisesProvider);

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: const Text(
          'Aktív edzés',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        backgroundColor: const Color(0x00000000),
        border: null,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => _startRestTimer(const Duration(seconds: 90)),
              child: const Icon(
                CupertinoIcons.timer,
                color: AppColors.textPrimary,
                size: 20,
              ),
            ),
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
        child: Container(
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

              final grouped = <int, List<WorkoutSet>>{};
              for (final set in sets) {
                grouped.putIfAbsent(set.exerciseId, () => []).add(set);
              }

              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_restRemaining.inSeconds > 0)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _RestBanner(remaining: _restRemaining),
                    ),
                  for (final entry in grouped.entries) ...[
                    _ExerciseCard(
                      exerciseId: entry.key,
                      exerciseName:
                          exerciseMap[entry.key]?.name ?? 'Gyakorlat',
                      sets: entry.value,
                      supersetGroupId: _resolveSupersetId(entry.value),
                      onAddSet: () async {
                        final maxIndex = entry.value
                            .map((s) => s.setIndex)
                            .fold<int>(0, (a, b) => a > b ? a : b);
                        await ref.read(workoutRepositoryProvider).addSet(
                              sessionLocalId: sessionId,
                              exerciseId: entry.key,
                              setIndex: maxIndex + 1,
                            );
                      },
                      onEditSet: (set) async {
                        await _showEditDialog(context, set);
                      },
                      onDeleteSet: (set) async {
                        await ref
                            .read(workoutControllerProvider.notifier)
                            .deleteSet(set.localId);
                      },
                      onUndoDelete: () {
                        ref
                            .read(workoutControllerProvider.notifier)
                            .undoDelete();
                      },
                    ),
                    const SizedBox(height: 12),
                  ],
                  const SizedBox(height: 8),
                  CupertinoButton(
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
    _startRestTimer(const Duration(seconds: 90));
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

class _RestBanner extends StatelessWidget {
  const _RestBanner({required this.remaining});

  final Duration remaining;

  @override
  Widget build(BuildContext context) {
    final minutes = remaining.inMinutes;
    final seconds = remaining.inSeconds % 60;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          const Icon(CupertinoIcons.timer, color: AppColors.textPrimary),
          const SizedBox(width: 8),
          Text(
            'Piheno: ${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}',
            style: const TextStyle(color: AppColors.textPrimary),
          ),
        ],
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
      left: 16,
      right: 16,
      bottom: 24,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.surface.withOpacity(0.95),
          borderRadius: BorderRadius.circular(14),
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
              CupertinoButton(
                padding: EdgeInsets.zero,
                onPressed: () {
                  onAction();
                  entry.remove();
                },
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
  );

  overlay.insert(entry);
  Future.delayed(const Duration(seconds: 2)).then((_) {
    if (entry.mounted) entry.remove();
  });
}
