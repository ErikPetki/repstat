import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/stats_repository.dart';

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

class _StatisticsScreenState extends ConsumerState<StatisticsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  int? _selectedExerciseId;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final exercisesAsync = ref.watch(exercisesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Statisztika'),
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(text: 'Attekintes'),
            Tab(text: 'Ero'),
            Tab(text: 'Volumen'),
          ],
        ),
      ),
      body: exercisesAsync.when(
        data: (exercises) {
          if (exercises.isNotEmpty && _selectedExerciseId == null) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) {
                setState(() => _selectedExerciseId = exercises.first.id);
              }
            });
          }

          return TabBarView(
            controller: _tabController,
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
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => Center(
          child: Text('Nem sikerult betolteni.\n$error'),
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
        DropdownButton<int>(
          value: selectedId,
          items: [
            for (final exercise in exercises)
              DropdownMenuItem(
                value: exercise.id,
                child: Text(exercise.name),
              ),
          ],
          onChanged: (value) {
            if (value != null) onSelect(value);
          },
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
        _SectionTitle('Top set tortenet'),
        topSetAsync.when(
          data: (items) => _TopSetList(items: items),
          loading: () => const _LoadingCard(),
          error: (error, __) => _ErrorCard(error: error.toString()),
        ),
      ],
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
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          Text(
            '${session!.volume.toStringAsFixed(0)} kg',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 4),
          Text('${session!.setCount} szett'),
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
              color: Theme.of(context).colorScheme.secondary,
              dotData: const FlDotData(show: false),
              belowBarData: BarAreaData(
                show: true,
                color: Theme.of(context).colorScheme.secondary.withOpacity(0.15),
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
              color: Theme.of(context).colorScheme.primary,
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
              color: Theme.of(context).colorScheme.primary,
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
            ListTile(
              dense: true,
              title: Text(topItems[i].exerciseName ?? 'Gyakorlat'),
              subtitle: Text(
                'Legjobb 1RM: ${topItems[i].bestEstimatedOneRm?.toStringAsFixed(1) ?? '-'}',
              ),
              trailing: Text(
                '${topItems[i].heaviestWeight?.toStringAsFixed(1) ?? '-'} kg',
              ),
            ),
            if (i != topItems.length - 1) const Divider(height: 1),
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
            ListTile(
              dense: true,
              title: Text('${sorted[i].reps} ism'),
              trailing: Text('${sorted[i].weight.toStringAsFixed(1)} kg'),
            ),
            if (i != sorted.length - 1) const Divider(height: 1),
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
            ListTile(
              dense: true,
              title: Text(_formatDate(items[i].date)),
              subtitle: Text('RIR ${items[i].rir ?? '-'}'),
              trailing: Text(
                '${items[i].weight.toStringAsFixed(1)} kg x ${items[i].reps}',
              ),
            ),
            if (i != items.length - 1) const Divider(height: 1),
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
            ListTile(
              dense: true,
              title: Text(items[i].muscleGroup),
              subtitle: Text(
                'Strength ${items[i].strengthSetCount} • Isolation ${items[i].isolationSetCount}',
              ),
              trailing: Text('${items[i].setCount} szett'),
            ),
            if (i != items.length - 1) const Divider(height: 1),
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
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(
        title,
        style: Theme.of(context).textTheme.titleMedium,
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
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: Theme.of(context).colorScheme.outline.withOpacity(0.2),
        ),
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
      child: Center(child: CircularProgressIndicator()),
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
          style: const TextStyle(color: Colors.redAccent),
        ),
      ),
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
              style: const TextStyle(fontSize: 10),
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
