import 'dart:async';

import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/database/app_database.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/theme/app_colors.dart';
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

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text(
          'Gyakorlatok',
          style: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w700,
          ),
        ),
        backgroundColor: Color(0x00000000),
        border: null,
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: Column(
            children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: CupertinoTextField(
                onChanged: _onQueryChanged,
                padding: const EdgeInsets.all(14),
                placeholder: 'Keresés...',
                placeholderStyle: const TextStyle(color: AppColors.textMuted),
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
            ),
            SizedBox(
              height: 46,
              child: StreamBuilder<List<MuscleGroup>>(
                stream: muscleGroups,
                builder: (context, snapshot) {
                  final groups = snapshot.data ?? [];
                  final selectedId = ref.watch(selectedMuscleGroupProvider);
                  return ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    children: [
                      _FilterChip(
                        label: 'Mind',
                        selected: selectedId == null,
                        onTap: () {
                          ref.read(selectedMuscleGroupProvider.notifier).state =
                              null;
                        },
                      ),
                      const SizedBox(width: 8),
                      for (final group in groups) ...[
                        _FilterChip(
                          label: group.name,
                          selected: selectedId == group.id,
                          onTap: () {
                            ref
                                .read(selectedMuscleGroupProvider.notifier)
                                .state = group.id;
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
                  final muscleMap =
                      ref.watch(muscleGroupNameByIdProvider).value ?? {};
                  return result.when(
                    data: (items) {
                      if (items.isEmpty) {
                        return const Center(
                          child: EmptyState(
                            icon: CupertinoIcons.search,
                            title: 'Nincs találat',
                            subtitle: 'Próbálj más keresést.',
                          ),
                        );
                      }
                      return ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                        itemCount: items.length,
                        separatorBuilder: (_, __) =>
                            const SizedBox(height: 10),
                        itemBuilder: (context, index) {
                          final ex = items[index];
                          final groupName =
                              muscleMap[ex.muscleGroupId] ?? 'Ismeretlen';
                          return Container(
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  ex.name,
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  groupName,
                                  style: const TextStyle(
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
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
              ),
            ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.accent : AppColors.surface,
          borderRadius: BorderRadius.circular(18),
        ),
        child: Text(
          label,
          style: TextStyle(
            color: selected ? AppColors.textPrimary : AppColors.textMuted,
            fontWeight: FontWeight.w600,
            fontSize: 12,
          ),
        ),
      ),
    );
  }
}
