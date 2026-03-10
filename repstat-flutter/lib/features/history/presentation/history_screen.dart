import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/history_repository.dart';

final historySessionsProvider = FutureProvider<List<WorkoutSessionSummary>>((ref) async {
  return ref.read(historyRepositoryProvider).fetchSessions();
});

class HistoryScreen extends ConsumerStatefulWidget {
  const HistoryScreen({super.key});

  @override
  ConsumerState<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends ConsumerState<HistoryScreen> {
  String _query = '';
  List<WorkoutSessionSummary> _localSessions = const [];
  String _sourceSignature = '';

  @override
  Widget build(BuildContext context) {
    final sessions = ref.watch(historySessionsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Edzestortenet'),
      ),
      body: sessions.when(
        data: (items) {
          final signature = items.map((session) => session.id).join(',');
          if (signature != _sourceSignature) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (!mounted) return;
              setState(() {
                _localSessions = items;
                _sourceSignature = signature;
              });
            });
          }

          final source = _localSessions.isNotEmpty ? _localSessions : items;
          final filtered = source.where((session) {
            final term = _query.trim().toLowerCase();
            if (term.isEmpty) return true;
            final name = session.planName != null
                ? '${session.planName}${session.dayName != null ? ' - ${session.dayName}' : ''}'
                : 'Szabad edzes';
            return name.toLowerCase().contains(term) ||
                _formatDate(session.sessionDate).toLowerCase().contains(term);
          }).toList();

          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                child: TextField(
                  decoration: const InputDecoration(
                    hintText: 'Kereses...',
                    prefixIcon: Icon(Icons.search),
                  ),
                  onChanged: (value) {
                    setState(() {
                      _query = value;
                    });
                  },
                ),
              ),
              Expanded(
                child: filtered.isEmpty
                    ? const Center(child: Text('Nincs talalat.'))
                    : ListView.separated(
                        itemCount: filtered.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final session = filtered[index];
                          final title = session.planName != null
                              ? '${session.planName}${session.dayName != null ? ' - ${session.dayName}' : ''}'
                              : 'Szabad edzes';
                          return Dismissible(
                            key: ValueKey(session.id),
                            direction: DismissDirection.endToStart,
                            background: Container(
                              alignment: Alignment.centerRight,
                              padding: const EdgeInsets.symmetric(horizontal: 16),
                              color: Colors.redAccent,
                              child: const Icon(Icons.delete, color: Colors.white),
                            ),
                            confirmDismiss: (_) async {
                              return await showDialog<bool>(
                                context: context,
                                builder: (dialogContext) => AlertDialog(
                                  title: const Text('Edzes torlese'),
                                  content: const Text('Biztosan torlod ezt az edzest?'),
                                  actions: [
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.of(dialogContext).pop(false),
                                      child: const Text('Megse'),
                                    ),
                                    FilledButton(
                                      onPressed: () =>
                                          Navigator.of(dialogContext).pop(true),
                                      child: const Text('Torles'),
                                    ),
                                  ],
                                ),
                              );
                            },
                            onDismissed: (_) async {
                              setState(() {
                                _localSessions = _localSessions
                                    .where((s) => s.id != session.id)
                                    .toList();
                              });
                              try {
                                await ref
                                    .read(historyRepositoryProvider)
                                    .deleteSession(session.id);
                                ref.invalidate(historySessionsProvider);
                              } catch (_) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Nem sikerult torolni.'),
                                  ),
                                );
                              }
                            },
                            child: ListTile(
                              title: Text(title),
                              subtitle: Text(_formatDate(session.sessionDate)),
                              onTap: () {
                                context.push('/history/${session.id}');
                              },
                            ),
                          );
                        },
                      ),
              ),
            ],
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => const Center(child: Text('Nem sikerult betolteni.')),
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
