import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../dashboard/presentation/widgets/last_workout_card.dart';
import '../../../core/presentation/widgets/empty_state.dart';
import '../../../core/theme/app_colors.dart';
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

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text(
          'Edzéstörténet',
          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        backgroundColor: Color(0x00000000),
        border: null,
      ),
      child: SafeArea(
        child: Container(
          color: AppColors.background,
          child: sessions.when(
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
                  : 'Szabad edzés';
              return name.toLowerCase().contains(term) ||
                  _formatDate(session.sessionDate).toLowerCase().contains(term);
            }).toList();

            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                  child: CupertinoTextField(
                    onChanged: (value) {
                      setState(() {
                        _query = value;
                      });
                    },
                    padding: const EdgeInsets.all(14),
                    placeholder: 'Keresés...',
                    placeholderStyle:
                        const TextStyle(color: AppColors.textMuted),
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
                Expanded(
                  child: filtered.isEmpty
                      ? const Center(
                          child: EmptyState(
                            icon: CupertinoIcons.search,
                            title: 'Nincs találat',
                            subtitle: 'Próbálj más keresést.',
                          ),
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                          itemCount: filtered.length,
                          separatorBuilder: (_, __) =>
                              const SizedBox(height: 10),
                          itemBuilder: (context, index) {
                            final session = filtered[index];
                            final title = session.planName != null
                                ? '${session.planName}${session.dayName != null ? ' - ${session.dayName}' : ''}'
                                : 'Szabad edzés';
                            return Dismissible(
                              key: ValueKey(session.id),
                              direction: DismissDirection.endToStart,
                              background: Container(
                                alignment: Alignment.centerRight,
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 16),
                                decoration: BoxDecoration(
                                  color: CupertinoColors.systemRed,
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: const Icon(
                                  CupertinoIcons.delete,
                                  color: CupertinoColors.white,
                                ),
                              ),
                              confirmDismiss: (_) async {
                                return await showCupertinoDialog<bool>(
                                  context: context,
                                  builder: (dialogContext) =>
                                      CupertinoAlertDialog(
                                    title: const Text('Edzés törlése'),
                                    content: const Text(
                                        'Biztosan törlöd ezt az edzést?'),
                                    actions: [
                                      CupertinoDialogAction(
                                        onPressed: () =>
                                            Navigator.of(dialogContext)
                                                .pop(false),
                                        child: const Text('Mégse'),
                                      ),
                                      CupertinoDialogAction(
                                        onPressed: () =>
                                            Navigator.of(dialogContext)
                                                .pop(true),
                                        isDestructiveAction: true,
                                        child: const Text('Törlés'),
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
                                      .deleteSession(
                                        session.id,
                                        sessionDate: session.sessionDate,
                                        planName: session.planName,
                                        dayName: session.dayName,
                                      );
                                  ref.invalidate(historySessionsProvider);
                                  ref.invalidate(lastWorkoutProvider);
                                } catch (_) {
                                  _showToast(context, 'Nem sikerült törölni.');
                                }
                              },
                              child: _HistoryTile(
                                title: title,
                                subtitle: _formatDate(session.sessionDate),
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

String _formatDate(DateTime date) {
  final y = date.year.toString();
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y.$m.$d';
}

class _HistoryTile extends StatelessWidget {
  const _HistoryTile({
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    title,
                    style: const TextStyle(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.w600,
                      fontSize: 15,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 12),
                Text(
                  subtitle,
                  style: const TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
          Container(
            height: 0.5,
            color: AppColors.textMuted.withOpacity(0.25),
          ),
        ],
      ),
    );
  }
}

void _showToast(BuildContext context, String message) {
  final overlay = Overlay.of(context);
  if (overlay == null) return;
  final entry = OverlayEntry(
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
        child: Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    ),
  );

  overlay.insert(entry);
  Future.delayed(const Duration(seconds: 2)).then((_) => entry.remove());
}
