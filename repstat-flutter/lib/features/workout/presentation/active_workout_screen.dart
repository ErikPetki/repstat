import 'dart:async';

import 'package:drift/drift.dart' show OrderingTerm;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/database_provider.dart';
import '../../../core/sync/sync_service.dart';
import '../data/workout_repository.dart';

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

    return Scaffold(
      appBar: AppBar(
        title: const Text('Aktiv edzes'),
        actions: [
          IconButton(
            icon: const Icon(Icons.timer_outlined),
            onPressed: () => _startRestTimer(const Duration(seconds: 90)),
            tooltip: 'Piheno (90s)',
          ),
          IconButton(
            icon: const Icon(Icons.check_circle_outline),
            onPressed: () => _finishWorkout(context),
            tooltip: 'Edzes befejezese',
          ),
        ],
      ),
      body: sessionAsync.when(
        data: (session) {
          if (session == null) {
            return const Center(child: Text('Nincs ilyen edzes.'));
          }

          return setsAsync.when(
            data: (sets) {
              if (sets.isEmpty) {
                return const Center(child: Text('Nincs gyakorlat a sessionben.'));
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
                            .read(workoutRepositoryProvider)
                            .deleteSet(set.localId);
                      },
                    ),
                    const SizedBox(height: 12),
                  ],
                  const SizedBox(height: 8),
                  FilledButton.icon(
                    onPressed: () => _showAddExerciseSheet(
                      context,
                      exercises,
                      sessionId,
                    ),
                    icon: const Icon(Icons.add),
                    label: const Text('Uj gyakorlat'),
                  ),
                ],
              );
            },
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, __) => const Center(child: Text('Hiba a betoltes kozben.')),
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => const Center(child: Text('Hiba a betoltes kozben.')),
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

    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Set ${set.setIndex} szerkesztese'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: weightController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Suly (kg)'),
            ),
            TextField(
              controller: repsController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Ismetles'),
            ),
            TextField(
              controller: rirController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'RIR'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Megse'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Mentes'),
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

  void _showAddExerciseSheet(
    BuildContext context,
    List<Exercise> exercises,
    int sessionId,
  ) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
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

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Edzes befejezese'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Biztosan befejezed az edzest?'),
            const SizedBox(height: 12),
            Text('Szett: ${summary.setCount}'),
            Text('Gyakorlat: ${summary.exerciseCount}'),
            Text('Volumen: ${summary.volume.toStringAsFixed(0)} kg'),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Megse'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Befejezes'),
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
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: Theme.of(context).colorScheme.outline.withOpacity(0.2),
        ),
      ),
      child: Row(
        children: [
          const Icon(Icons.timer_outlined),
          const SizedBox(width: 8),
          Text(
            'Piheno: ${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ],
      ),
    );
  }
}

class _ExerciseCard extends StatelessWidget {
  const _ExerciseCard({
    required this.exerciseName,
    required this.sets,
    required this.supersetGroupId,
    required this.onAddSet,
    required this.onEditSet,
    required this.onDeleteSet,
  });

  final String exerciseName;
  final List<WorkoutSet> sets;
  final int? supersetGroupId;
  final VoidCallback onAddSet;
  final void Function(WorkoutSet set) onEditSet;
  final void Function(WorkoutSet set) onDeleteSet;

  @override
  Widget build(BuildContext context) {
    final sorted = [...sets]..sort((a, b) => a.setIndex.compareTo(b.setIndex));

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    exerciseName,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                if (supersetGroupId != null)
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: Theme.of(context)
                          .colorScheme
                          .primary
                          .withOpacity(0.15),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'Superset ${supersetGroupId!}',
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            for (final set in sorted)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Text('#${set.setIndex}'),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text('${set.weight ?? '-'} kg'),
                    ),
                    Expanded(
                      child: Text('${set.reps ?? '-'} ism'),
                    ),
                    Text('RIR ${set.rir ?? '-'}'),
                    IconButton(
                      icon: const Icon(Icons.edit),
                      onPressed: () => onEditSet(set),
                    ),
                    IconButton(
                      icon: const Icon(Icons.delete_outline),
                      onPressed: () => onDeleteSet(set),
                    ),
                  ],
                ),
              ),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onAddSet,
                icon: const Icon(Icons.add),
                label: const Text('Uj set'),
              ),
            ),
          ],
        ),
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
            TextField(
              decoration: const InputDecoration(
                hintText: 'Kereses...',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (value) => setState(() => _query = value),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 360,
              child: ListView.separated(
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (context, index) {
                  final exercise = filtered[index];
                  return ListTile(
                    title: Text(exercise.name),
                    onTap: () => widget.onSelected(exercise),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
