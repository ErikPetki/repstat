import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/statistics_info_texts.dart';
import '../../../core/theme/app_colors.dart';
import '../data/stats_repository.dart';
import 'widgets/info_modal_sheet.dart';

final exercisesProvider = FutureProvider<List<ExerciseSummary>>((ref) async {
  return ref.read(statsRepositoryProvider).fetchExercises();
});

final prProvider = FutureProvider<List<PRItem>>((ref) async {
  return ref.read(statsRepositoryProvider).fetchPr(days: 36500);
});

final weeklyVolumeProvider = FutureProvider<WeeklyVolumeResponse>((ref) async {
  return ref.read(statsRepositoryProvider).fetchWeeklyVolume(days: 30);
});

final trendProvider = FutureProvider<TrendResponse>((ref) async {
  return ref.read(statsRepositoryProvider).fetchTrend(
        days: 90,
        downsample: 'auto',
        pointsLimit: 24,
        limit: 1,
      );
});

final oneRmProvider =
    FutureProvider.family<OneRmResponse, int>((ref, exerciseId) async {
  return ref.read(statsRepositoryProvider).fetchOneRm(
        exerciseId: exerciseId,
        days: 90,
        downsample: 'auto',
        pointsLimit: 24,
      );
});

final repMaxProvider =
    FutureProvider.family<List<RepMaxItem>, int>((ref, exerciseId) async {
  return ref.read(statsRepositoryProvider).fetchRepMaxes(exerciseId: exerciseId);
});

final topSetHistoryProvider = FutureProvider.family<List<TopSetHistoryItem>, int>(
  (ref, exerciseId) async {
    return ref
        .read(statsRepositoryProvider)
        .fetchTopSetHistory(exerciseId: exerciseId, days: 30);
  },
);

final setsPerMuscleGroupProvider =
    FutureProvider<List<SetsPerMuscleGroupItem>>((ref) async {
  return ref.read(statsRepositoryProvider).fetchSetsPerMuscleGroup(days: 30);
});

final highestVolumeProvider = FutureProvider<HighestVolumeSession?>((ref) async {
  return ref.read(statsRepositoryProvider).fetchHighestVolumeSession();
});

class StatisticsScreen extends ConsumerStatefulWidget {
  const StatisticsScreen({super.key});

  @override
  ConsumerState<StatisticsScreen> createState() => _StatisticsScreenState();
}

class _StatisticsScreenState extends ConsumerState<StatisticsScreen> {
  int _tabIndex = 0;
  int? _selectedExerciseId;

  @override
  void initState() {
    super.initState();
  }

  @override
  void dispose() {
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final exercisesAsync = ref.watch(exercisesProvider);

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text(
          'Statisztika',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        backgroundColor: Color(0x00000000),
        border: null,
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: exercisesAsync.when(
        data: (exercises) {
          if (exercises.isNotEmpty && _selectedExerciseId == null) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) {
                setState(() => _selectedExerciseId = exercises.first.id);
              }
            });
          }

          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: CupertinoSlidingSegmentedControl<int>(
                  groupValue: _tabIndex,
                  backgroundColor: AppColors.surface,
                  thumbColor: AppColors.accent,
                  children: const {
                    0: Padding(
                      padding:
                          EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                      child: Text('Áttekintés'),
                    ),
                    1: Padding(
                      padding:
                          EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                      child: Text('Erő'),
                    ),
                    2: Padding(
                      padding:
                          EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                      child: Text('Volumen'),
                    ),
                  },
                  onValueChanged: (value) {
                    if (value == null) return;
                    setState(() => _tabIndex = value);
                  },
                ),
              ),
              Expanded(
                child: IndexedStack(
                  index: _tabIndex,
                  children: [
                    _OverviewTab(),
                    _StrengthTab(
                      exercises: exercises,
                      selectedExerciseId: _selectedExerciseId,
                      onSelect: (value) =>
                          setState(() => _selectedExerciseId = value),
                    ),
                    _VolumeTab(),
                  ],
                ),
              ),
            ],
          );
        },
        loading: () =>
            const Center(child: CupertinoActivityIndicator()),
        error: (error, __) => Center(
          child: Text('Nem sikerult betolteni.\n$error'),
        ),
      ),
      ),
      ),
    );
  }
}

class _OverviewTab extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final prAsync = ref.watch(prProvider);
    final trendAsync = ref.watch(trendProvider);
    final highestAsync = ref.watch(highestVolumeProvider);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _SectionTitle('Legnagyobb volumen'),
        highestAsync.when(
          data: (session) => _HighestVolumeCard(session: session),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
        const SizedBox(height: 20),
        _SectionTitle('Trend (1RM becsles)'),
        trendAsync.when(
          data: (trend) => _TrendChart(series: trend.items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
        const SizedBox(height: 20),
        _SectionTitle('PR lista'),
        prAsync.when(
          data: (items) => _PrList(items: items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
      ],
    );
  }
}

class _StrengthTab extends ConsumerWidget {
  const _StrengthTab({
    required this.exercises,
    required this.selectedExerciseId,
    required this.onSelect,
  });

  final List<ExerciseSummary> exercises;
  final int? selectedExerciseId;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (exercises.isEmpty) {
      return const Center(child: Text('Nincsenek gyakorlatok.'));
    }
    final selectedId = selectedExerciseId ?? exercises.first.id;

    final oneRmAsync = ref.watch(oneRmProvider(selectedId));
    final repMaxAsync = ref.watch(repMaxProvider(selectedId));
    final topSetAsync = ref.watch(topSetHistoryProvider(selectedId));

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        CupertinoButton(
          onPressed: () async {
            final picked = await _showExercisePicker(context, exercises, selectedId);
            if (picked != null) onSelect(picked);
          },
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(14),
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  exercises.firstWhere((e) => e.id == selectedId).name,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w600,
                  ),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const Icon(
                CupertinoIcons.chevron_down,
                color: AppColors.textMuted,
                size: 16,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        _SectionTitle('1RM trend'),
        oneRmAsync.when(
          data: (data) => _OneRmChart(series: data.items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
        const SizedBox(height: 20),
        _SectionTitle('Rep max profil'),
        repMaxAsync.when(
          data: (items) => _RepMaxList(items: items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
        const SizedBox(height: 20),
        _SectionTitle('Top set történet'),
        topSetAsync.when(
          data: (items) => _TopSetList(items: items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
      ],
    );
  }

  Future<int?> _showExercisePicker(
    BuildContext context,
    List<ExerciseSummary> exercises,
    int selectedId,
  ) async {
    return showCupertinoModalPopup<int>(
      context: context,
      builder: (context) => CupertinoActionSheet(
        title: const Text('Válassz gyakorlatot'),
        actions: [
          for (final exercise in exercises)
            CupertinoActionSheetAction(
              onPressed: () => Navigator.of(context).pop(exercise.id),
              isDefaultAction: exercise.id == selectedId,
              child: Text(exercise.name),
            ),
        ],
        cancelButton: CupertinoActionSheetAction(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Mégse'),
        ),
      ),
    );
  }
}

class _VolumeTab extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final weeklyVolumeAsync = ref.watch(weeklyVolumeProvider);
    final setsPerMuscleAsync = ref.watch(setsPerMuscleGroupProvider);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _SectionTitle('Heti volumen'),
        weeklyVolumeAsync.when(
          data: (data) => _WeeklyVolumeChart(items: data.weeklyVolumePerExercise),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
        const SizedBox(height: 20),
        _SectionTitle('Szettek izomcsoportonkent'),
        setsPerMuscleAsync.when(
          data: (items) => _SetsPerMuscleList(items: items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
      ],
    );
  }
}

class _HighestVolumeCard extends StatelessWidget {
  const _HighestVolumeCard({required this.session});

  final HighestVolumeSession? session;

  @override
  Widget build(BuildContext context) {
    if (session == null) {
      return const _EmptyCard(message: 'Nincs eleg adat.');
    }

    return _ChartCard(
      height: 220,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            _formatDate(session!.date),
            style: const TextStyle(
              color: AppColors.textMuted,
              fontWeight: FontWeight.w600,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '${session!.volume.toStringAsFixed(0)} kg',
            style: const TextStyle(
              color: AppColors.accent,
              fontSize: 28,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '${session!.setCount} szett',
            style: const TextStyle(
              color: AppColors.textMuted,
              fontSize: 12,
            ),
          ),
        ],
      ),
    );
  }
}

class _TrendChart extends StatelessWidget {
  const _TrendChart({required this.series});

  final List<TrendSeries> series;

  @override
  Widget build(BuildContext context) {
    if (series.isEmpty || series.first.points.isEmpty) {
      return const _EmptyCard(message: 'Nincs trend adat.');
    }

    final points = series.first.points;
    final spots = <FlSpot>[];
    double maxY = 0;
    for (var i = 0; i < points.length; i++) {
      final value = points[i].estimatedOneRm ?? 0;
      if (value > maxY) maxY = value;
      spots.add(FlSpot(i.toDouble(), value));
    }

    return _ChartCard(
      height: 220,
      child: LineChart(
        LineChartData(
          minY: 0,
          maxY: maxY == 0 ? 1 : maxY * 1.2,
          gridData: const FlGridData(show: false),
          borderData: FlBorderData(show: false),
          titlesData: _chartTitles(points.map((p) => p.timestamp).toList()),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              barWidth: 3,
              color: AppColors.accentGreen,
              dotData: const FlDotData(show: false),
              belowBarData: BarAreaData(
                show: true,
                color: AppColors.accentGreen.withOpacity(0.15),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OneRmChart extends StatelessWidget {
  const _OneRmChart({required this.series});

  final List<TrendSeries> series;

  @override
  Widget build(BuildContext context) {
    if (series.isEmpty || series.first.points.isEmpty) {
      return const _EmptyCard(message: 'Nincs 1RM adat.');
    }

    final points = series.first.points;
    final spots = <FlSpot>[];
    double maxY = 0;
    for (var i = 0; i < points.length; i++) {
      final value = points[i].estimatedOneRm ?? 0;
      if (value > maxY) maxY = value;
      spots.add(FlSpot(i.toDouble(), value));
    }

    return _ChartCard(
      height: 220,
      child: LineChart(
        LineChartData(
          minY: 0,
          maxY: maxY == 0 ? 1 : maxY * 1.2,
          gridData: const FlGridData(show: false),
          borderData: FlBorderData(show: false),
          titlesData: _chartTitles(points.map((p) => p.timestamp).toList()),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              barWidth: 3,
              color: AppColors.accent,
              dotData: const FlDotData(show: false),
            ),
          ],
        ),
      ),
    );
  }
}

class _WeeklyVolumeChart extends StatelessWidget {
  const _WeeklyVolumeChart({required this.items});

  final List<WeeklyVolumeExerciseItem> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const _EmptyCard(message: 'Nincs volumen adat.');
    }

    final byWeek = <String, double>{};
    for (final item in items) {
      final key = '${item.weekStart.year}-${item.weekStart.month}-${item.weekStart.day}';
      byWeek.update(key, (value) => value + item.volume, ifAbsent: () => item.volume);
    }

    final entries = byWeek.entries.toList()
      ..sort((a, b) => a.key.compareTo(b.key));

    final bars = <BarChartGroupData>[];
    double maxY = 0;
    for (var i = 0; i < entries.length; i++) {
      final volume = entries[i].value;
      if (volume > maxY) maxY = volume;
      bars.add(
        BarChartGroupData(
          x: i,
          barRods: [
            BarChartRodData(
              toY: volume,
              width: 14,
              borderRadius: BorderRadius.circular(6),
              color: AppColors.accent,
            ),
          ],
        ),
      );
    }

    return _ChartCard(
      height: 220,
      child: BarChart(
        BarChartData(
          minY: 0,
          maxY: maxY == 0 ? 1 : maxY * 1.2,
          barTouchData: BarTouchData(enabled: false),
          gridData: const FlGridData(show: false),
          borderData: FlBorderData(show: false),
          titlesData: FlTitlesData(
            leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 28,
                getTitlesWidget: (value, meta) {
                  final index = value.toInt();
                  if (index < 0 || index >= entries.length) {
                    return const SizedBox.shrink();
                  }
                  final parts = entries[index].key.split('-');
                  if (parts.length < 3) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(
                      '${parts[1]}/${parts[2]}',
                      style: const TextStyle(fontSize: 10),
                    ),
                  );
                },
              ),
            ),
          ),
          barGroups: bars,
        ),
      ),
    );
  }
}

class _PrList extends StatelessWidget {
  const _PrList({required this.items});

  final List<PRItem> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const _EmptyCard(message: 'Nincs PR adat.');
    }

    final topItems = items.take(5).toList();
    return _ChartCard(
      child: Column(
        children: [
          for (var i = 0; i < topItems.length; i++) ...[
            _ListRow(
              title: topItems[i].exerciseName ?? 'Gyakorlat',
              subtitle:
                  'Legjobb 1RM: ${topItems[i].bestEstimatedOneRm?.toStringAsFixed(1) ?? '-'}',
              trailing:
                  '${topItems[i].heaviestWeight?.toStringAsFixed(1) ?? '-'} kg',
            ),
            if (i != topItems.length - 1) const _DividerLine(),
          ],
        ],
      ),
    );
  }
}

class _RepMaxList extends StatelessWidget {
  const _RepMaxList({required this.items});

  final List<RepMaxItem> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const _EmptyCard(message: 'Nincs rep max adat.');
    }

    final sorted = [...items]..sort((a, b) => a.reps.compareTo(b.reps));
    return _ChartCard(
      child: Column(
        children: [
          for (var i = 0; i < sorted.length; i++) ...[
            _ListRow(
              title: '${sorted[i].reps} ism',
              trailing: '${sorted[i].weight.toStringAsFixed(1)} kg',
            ),
            if (i != sorted.length - 1) const _DividerLine(),
          ],
        ],
      ),
    );
  }
}

class _TopSetList extends StatelessWidget {
  const _TopSetList({required this.items});

  final List<TopSetHistoryItem> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const _EmptyCard(message: 'Nincs top set adat.');
    }

    return _ChartCard(
      child: Column(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            _ListRow(
              title: _formatDate(items[i].date),
              subtitle: 'RIR ${items[i].rir ?? '-'}',
              trailing:
                  '${items[i].weight.toStringAsFixed(1)} kg x ${items[i].reps}',
            ),
            if (i != items.length - 1) const _DividerLine(),
          ],
        ],
      ),
    );
  }
}

class _SetsPerMuscleList extends StatelessWidget {
  const _SetsPerMuscleList({required this.items});

  final List<SetsPerMuscleGroupItem> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const _EmptyCard(message: 'Nincs adat.');
    }

    return _ChartCard(
      child: Column(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            _ListRow(
              title: items[i].muscleGroup,
              subtitle:
                  'Strength ${items[i].strengthSetCount} • Isolation ${items[i].isolationSetCount}',
              trailing: '${items[i].setCount} szett',
            ),
            if (i != items.length - 1) const _DividerLine(),
          ],
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.title);

  final String title;

  @override
  Widget build(BuildContext context) {
    final description = statisticsInfoTexts[title];
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Expanded(
            child: Text(
              title,
              style: const TextStyle(
                color: AppColors.textMuted,
                fontWeight: FontWeight.w600,
                fontSize: 13,
                letterSpacing: 0.2,
              ),
            ),
          ),
          if (description != null)
            CupertinoButton(
              padding: EdgeInsets.zero,
              child: const Icon(
                CupertinoIcons.info,
                color: AppColors.textMuted,
                size: 18,
              ),
              onPressed: () => InfoModalSheet.show(
                context,
                title: title,
                description: description,
              ),
            ),
        ],
      ),
    );
  }
}

class _ChartCard extends StatelessWidget {
  const _ChartCard({required this.child, this.height});

  final Widget child;
  final double? height;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
      ),
      child: child,
    );
  }
}

class _LoadingCard extends StatelessWidget {
  const _LoadingCard();

  @override
  Widget build(BuildContext context) {
    return const _ChartCard(
      height: 220,
      child: Center(child: CupertinoActivityIndicator()),
    );
  }
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return _ChartCard(
      height: 180,
      child: Center(
        child: Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: AppColors.textMuted,
            fontSize: 12,
          ),
        ),
      ),
    );
  }
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({required this.error});

  final String error;

  @override
  Widget build(BuildContext context) {
    return _ChartCard(
      height: 180,
      child: Center(
        child: Text(
          error,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: CupertinoColors.systemRed,
            fontSize: 12,
          ),
        ),
      ),
    );
  }
}

class _ListRow extends StatelessWidget {
  const _ListRow({
    required this.title,
    this.subtitle,
    this.trailing,
  });

  final String title;
  final String? subtitle;
  final String? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle!,
                    style: const TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 12,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (trailing != null)
            Text(
              trailing!,
              style: const TextStyle(
                color: AppColors.accent,
                fontWeight: FontWeight.w700,
                fontSize: 14,
              ),
            ),
        ],
      ),
    );
  }
}

class _DividerLine extends StatelessWidget {
  const _DividerLine();

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 0.5,
      color: AppColors.textMuted.withOpacity(0.25),
    );
  }
}

FlTitlesData _chartTitles(List<DateTime> dates) {
  return FlTitlesData(
    leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
    rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
    topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
    bottomTitles: AxisTitles(
      sideTitles: SideTitles(
        showTitles: true,
        reservedSize: 28,
        getTitlesWidget: (value, meta) {
          final index = value.toInt();
          if (index < 0 || index >= dates.length) {
            return const SizedBox.shrink();
          }
          final date = dates[index];
          return Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '${date.month}/${date.day}',
              style: const TextStyle(
                fontSize: 10,
                color: AppColors.textMuted,
              ),
            ),
          );
        },
      ),
    ),
  );
}

String _formatDate(DateTime date) {
  final y = date.year.toString();
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y.$m.$d';
}
