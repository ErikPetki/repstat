import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/dashboard_repository.dart';
import '../../../../core/theme/app_colors.dart';

class LastWorkoutCard extends ConsumerWidget {
  const LastWorkoutCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lastWorkout = ref.watch(lastWorkoutProvider);

    return lastWorkout.when(
      data: (data) {
        if (data == null) {
          return _CardShell(
            child: const Text(
              'Még nincs rögzített edzésed.',
              style: TextStyle(color: AppColors.textMuted),
            ),
          );
        }

        return _CardShell(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Legutóbbi edzés',
                style: TextStyle(
                  color: AppColors.textMuted,
                  fontWeight: FontWeight.w600,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                data.title,
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                _relativeTimeLabel(data.sessionDate),
                style: const TextStyle(color: AppColors.textMuted),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 16,
                runSpacing: 8,
                children: [
                  _InfoChip(
                    icon: CupertinoIcons.chart_bar,
                    label: '${data.volume.toStringAsFixed(0)} kg',
                  ),
                  _InfoChip(
                    icon: CupertinoIcons.bolt,
                    label: '${data.exerciseCount} gyakorlat',
                  ),
                  if (data.prCount > 0)
                    _InfoChip(
                      icon: CupertinoIcons.rosette,
                      label: '${data.prCount} PR',
                    ),
                ],
              ),
            ],
          ),
        );
      },
      loading: () => const _CardShell(
        child: Center(child: CupertinoActivityIndicator()),
      ),
      error: (_, __) => const _CardShell(
        child: Text(
          'Nem sikerült betölteni.',
          style: TextStyle(color: AppColors.textMuted),
        ),
      ),
    );
  }
}

class _InfoChip extends StatelessWidget {
  const _InfoChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: AppColors.accent),
        const SizedBox(width: 6),
        Text(
          label,
          style: const TextStyle(
            color: AppColors.accent,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
      ),
      child: child,
    );
  }
}

class LastWorkoutData {
  LastWorkoutData({
    required this.sessionDate,
    required this.title,
    required this.volume,
    required this.exerciseCount,
    required this.prCount,
  });

  final DateTime sessionDate;
  final String title;
  final double volume;
  final int exerciseCount;
  final int prCount;
}

final lastWorkoutProvider = FutureProvider<LastWorkoutData?>((ref) async {
  final repo = ref.read(dashboardRepositoryProvider);
  final summary = await repo.fetchLastWorkoutSummary();
  if (summary == null) return null;

  final title = summary.dayName?.isNotEmpty == true
      ? summary.dayName!
      : summary.planName ?? 'Szabad edzes';

  return LastWorkoutData(
    sessionDate: summary.sessionDate,
    title: title,
    volume: summary.volume,
    exerciseCount: summary.exerciseCount,
    prCount: summary.prCount,
  );
});

String _relativeTimeLabel(DateTime date) {
  final localDate = date.toLocal();
  final today = DateTime.now();
  final todayStart = DateTime(today.year, today.month, today.day);
  final dateStart =
      DateTime(localDate.year, localDate.month, localDate.day);
  final diff = todayStart.difference(dateStart).inDays;
  if (diff == 0) return 'Ma';
  if (diff == 1) return 'Tegnap';
  return '$diff napja';
}
