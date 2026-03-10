import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/history_repository.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/theme/app_colors.dart';

final historyDetailProvider = FutureProvider.family<WorkoutSessionDetail, int>((ref, id) async {
  return ref.read(historyRepositoryProvider).fetchSessionDetail(id);
});

class HistoryDetailScreen extends ConsumerWidget {
  const HistoryDetailScreen({super.key, required this.sessionId});

  final int sessionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(historyDetailProvider(sessionId));

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text(
          'Edzés részletei',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        backgroundColor: Color(0x00000000),
        border: null,
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: detail.when(
          data: (data) {
            final grouped = <int, List<WorkoutSetDetail>>{};
            for (final set in data.sets) {
              grouped.putIfAbsent(set.exerciseId, () => []).add(set);
            }

            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _Header(session: data.session),
                const SizedBox(height: 16),
                for (final entry in grouped.entries) ...[
                  _ExerciseBlock(
                    title: entry.value.first.exerciseName ?? 'Gyakorlat',
                    sets: entry.value,
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            );
          },
          loading: () =>
              const Center(child: CupertinoActivityIndicator()),
          error: (_, __) =>
              const Center(
                child: EmptyState(
                  icon: CupertinoIcons.exclamationmark_triangle,
                  title: 'Nem sikerült betölteni',
                  subtitle: 'Próbáld újra később.',
                ),
              ),
        ),
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.session});

  final WorkoutSessionSummary session;

  @override
  Widget build(BuildContext context) {
    final title = session.planName != null
        ? '${session.planName}${session.dayName != null ? ' - ${session.dayName}' : ''}'
        : 'Szabad edzes';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          _formatDate(session.sessionDate),
          style: const TextStyle(color: AppColors.textMuted),
        ),
      ],
    );
  }
}

class _ExerciseBlock extends StatelessWidget {
  const _ExerciseBlock({required this.title, required this.sets});

  final String title;
  final List<WorkoutSetDetail> sets;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          for (final set in sets)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                children: [
                  Text(
                    '#${set.setIndex}',
                    style: const TextStyle(color: AppColors.textMuted),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      '${set.weight?.toStringAsFixed(1) ?? '-'} kg',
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
                    style: const TextStyle(color: AppColors.textMuted),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

String _formatDate(DateTime date) {
  final y = date.year.toString();
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y.$m.$d';
}
