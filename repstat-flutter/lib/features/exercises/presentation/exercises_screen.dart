import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../data/exercises_repository.dart';

final selectedMuscleGroupProvider = StateProvider<int?>((ref) => null);
final searchQueryProvider = StateProvider<String>((ref) => '');

final filteredExercisesProvider = FutureProvider.autoDispose<List<Exercise>>((ref) async {
  final repo = ref.read(exercisesRepositoryProvider);
  final query = ref.watch(searchQueryProvider);
  final groupId = ref.watch(selectedMuscleGroupProvider);
  return repo.searchExercises(query: query, muscleGroupId: groupId);
});

final muscleGroupNameByIdProvider = StreamProvider<Map<int, String>>((ref) async* {
  final repo = ref.read(exercisesRepositoryProvider);
  await for (final groups in repo.watchMuscleGroups()) {
    yield {for (final g in groups) g.id: g.name};
  }
});

class ExercisesScreen extends ConsumerStatefulWidget {
  const ExercisesScreen({super.key});

  @override
  ConsumerState<ExercisesScreen> createState() => _ExercisesScreenState();
}

class _ExercisesScreenState extends ConsumerState<ExercisesScreen> {
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(exercisesRepositoryProvider).seedIfEmpty();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () {
      ref.read(searchQueryProvider.notifier).state = value;
    });
  }

  @override
  Widget build(BuildContext context) {
    final muscleGroups = ref.watch(
      exercisesRepositoryProvider.select((repo) => repo.watchMuscleGroups()),
    );

    return Scaffold(
      appBar: AppBar(
        title: const Text('Gyakorlatok'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: TextField(
              decoration: const InputDecoration(
                hintText: 'Kereses...',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: _onQueryChanged,
            ),
          ),
          SizedBox(
            height: 44,
            child: StreamBuilder<List<MuscleGroup>>(
              stream: muscleGroups,
              builder: (context, snapshot) {
                final groups = snapshot.data ?? [];
                final selectedId = ref.watch(selectedMuscleGroupProvider);
                return ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  children: [
                    ChoiceChip(
                      label: const Text('Mind'),
                      selected: selectedId == null,
                      onSelected: (_) {
                        ref.read(selectedMuscleGroupProvider.notifier).state = null;
                      },
                    ),
                    const SizedBox(width: 8),
                    for (final group in groups) ...[
                      ChoiceChip(
                        label: Text(group.name),
                        selected: selectedId == group.id,
                        onSelected: (_) {
                          ref.read(selectedMuscleGroupProvider.notifier).state = group.id;
                        },
                      ),
                      const SizedBox(width: 8),
                    ],
                  ],
                );
              },
            ),
          ),
          const SizedBox(height: 8),
          Expanded(
            child: Consumer(
              builder: (context, ref, _) {
                final result = ref.watch(filteredExercisesProvider);
                final muscleMap = ref.watch(muscleGroupNameByIdProvider).value ?? {};
                return result.when(
                  data: (items) {
                    if (items.isEmpty) {
                      return const Center(
                        child: Text('Nincs talalat.'),
                      );
                    }
                    return ListView.separated(
                      itemCount: items.length,
                      separatorBuilder: (_, __) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        final ex = items[index];
                        final groupName = muscleMap[ex.muscleGroupId] ?? 'Ismeretlen';
                        return ListTile(
                          title: Text(ex.name),
                          subtitle: Text(groupName),
                        );
                      },
                    );
                  },
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (_, __) => const Center(child: Text('Hiba a betoltes kozben.')),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
