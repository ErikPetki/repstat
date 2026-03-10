import 'package:flutter/cupertino.dart';

import '../../../../core/theme/app_colors.dart';

class TargetParams {
  const TargetParams({
    this.targetSets,
    this.targetReps,
    this.targetRir,
    this.targetRestSeconds,
  });

  final int? targetSets;
  final int? targetReps;
  final int? targetRir;
  final int? targetRestSeconds;
}

class TargetLastPerformance {
  const TargetLastPerformance({
    required this.sessionDate,
    this.weight,
    this.reps,
    this.rir,
  });

  final DateTime sessionDate;
  final double? weight;
  final int? reps;
  final int? rir;
}

class TargetParamsEditSheet extends StatefulWidget {
  const TargetParamsEditSheet({
    super.key,
    this.initialSets,
    this.initialReps,
    this.initialRir,
    this.initialRestSeconds,
    this.lastPerformance,
  });

  final int? initialSets;
  final int? initialReps;
  final int? initialRir;
  final int? initialRestSeconds;
  final TargetLastPerformance? lastPerformance;

  @override
  State<TargetParamsEditSheet> createState() => _TargetParamsEditSheetState();
}

class _TargetParamsEditSheetState extends State<TargetParamsEditSheet> {
  late final TextEditingController _setsController;
  late final TextEditingController _repsController;
  late final TextEditingController _rirController;
  late final TextEditingController _restController;

  @override
  void initState() {
    super.initState();
    _setsController =
        TextEditingController(text: widget.initialSets?.toString() ?? '');
    _repsController =
        TextEditingController(text: widget.initialReps?.toString() ?? '');
    _rirController =
        TextEditingController(text: widget.initialRir?.toString() ?? '');
    _restController = TextEditingController(
      text: widget.initialRestSeconds?.toString() ?? '',
    );
  }

  @override
  void dispose() {
    _setsController.dispose();
    _repsController.dispose();
    _rirController.dispose();
    _restController.dispose();
    super.dispose();
  }

  int? _parseInt(String value) {
    final trimmed = value.trim();
    if (trimmed.isEmpty) return null;
    return int.tryParse(trimmed);
  }

  void _applyPreset(TargetPreset preset) {
    _setsController.text = preset.targetSets.toString();
    _repsController.text = preset.targetReps.toString();
    _rirController.text = preset.targetRir?.toString() ?? '';
    _restController.text = preset.targetRestSeconds?.toString() ?? '';
  }

  TargetParams _currentDraft() {
    return TargetParams(
      targetSets: _parseInt(_setsController.text),
      targetReps: _parseInt(_repsController.text),
      targetRir: _parseInt(_rirController.text),
      targetRestSeconds: _parseInt(_restController.text),
    );
  }

  TargetSuggestion? _buildSuggestion() {
    final last = widget.lastPerformance;
    if (last == null || last.reps == null) return null;

    final draft = _currentDraft();
    int? nextSets = draft.targetSets;
    int? nextReps = draft.targetReps;
    int? nextRir = draft.targetRir;
    int? nextRest = draft.targetRestSeconds;
    final reasons = <String>[];

    if (nextReps == null) {
      nextReps = last.reps;
      nextSets ??= 3;
      nextRir ??= last.rir ?? 2;
      reasons.add('Nincs reps cél, ezért a legutóbbi teljesítményből indulok.');
    } else if (last.reps! >= nextReps) {
      nextReps = nextReps + 1;
      reasons.add('Elérted a célt, ezért +1 ismétlés javasolt.');
    } else if (last.reps! < nextReps && nextReps > 1) {
      nextReps = nextReps - 1;
      reasons.add('A cél alatt voltál, ezért -1 ismétlést javaslok.');
    }

    if (nextRir != null && last.rir != null) {
      if (last.rir! <= nextRir - 2) {
        nextRest = (nextRest ?? 90) + 15;
        reasons.add('A szett nehéz volt, ezért pihenő növelése javasolt.');
      } else if (last.rir! >= nextRir + 2) {
        nextRest = (nextRest ?? 90) - 15;
        if (nextRest < 30) nextRest = 30;
        reasons.add('A szett könnyű volt, ezért pihenő csökkentése javasolt.');
      }
    }

    if (reasons.isEmpty) return null;
    return TargetSuggestion(
      next: TargetParams(
        targetSets: nextSets,
        targetReps: nextReps,
        targetRir: nextRir,
        targetRestSeconds: nextRest,
      ),
      reason: reasons.join(' '),
    );
  }

  void _applySuggestion(TargetSuggestion suggestion) {
    _setsController.text =
        suggestion.next.targetSets?.toString() ?? _setsController.text;
    _repsController.text =
        suggestion.next.targetReps?.toString() ?? _repsController.text;
    _rirController.text =
        suggestion.next.targetRir?.toString() ?? _rirController.text;
    _restController.text =
        suggestion.next.targetRestSeconds?.toString() ?? _restController.text;
  }

  void _submit() {
    Navigator.of(context).pop(
      TargetParams(
        targetSets: _parseInt(_setsController.text),
        targetReps: _parseInt(_repsController.text),
        targetRir: _parseInt(_rirController.text),
        targetRestSeconds: _parseInt(_restController.text),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final viewInsets = MediaQuery.of(context).viewInsets;
    final suggestion = _buildSuggestion();
    return AnimatedPadding(
      padding: EdgeInsets.only(bottom: viewInsets.bottom),
      duration: const Duration(milliseconds: 200),
      curve: Curves.easeOut,
      child: SafeArea(
        top: false,
        child: Container(
          color: AppColors.background,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Célparaméterek',
                        style: const TextStyle(
                          color: AppColors.textPrimary,
                          fontWeight: FontWeight.w600,
                          fontSize: 18,
                        ),
                      ),
                    ),
                    CupertinoButton(
                      padding: EdgeInsets.zero,
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Icon(
                        CupertinoIcons.xmark_circle_fill,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _PresetsRow(onSelected: _applyPreset),
                if (widget.lastPerformance != null) ...[
                  const SizedBox(height: 12),
                  _LastPerformanceCard(last: widget.lastPerformance!),
                ],
                if (suggestion != null) ...[
                  const SizedBox(height: 12),
                  _SuggestionCard(
                    suggestion: suggestion,
                    onApply: () => setState(() => _applySuggestion(suggestion)),
                  ),
                ],
                const SizedBox(height: 12),
                _NumberField(
                  controller: _setsController,
                  label: 'Target Sets',
                ),
                const SizedBox(height: 10),
                _NumberField(
                  controller: _repsController,
                  label: 'Target Reps',
                ),
                const SizedBox(height: 10),
                _NumberField(
                  controller: _rirController,
                  label: 'Target RIR',
                ),
                const SizedBox(height: 10),
                _NumberField(
                  controller: _restController,
                  label: 'Rest (sec)',
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: CupertinoButton(
                        onPressed: _submit,
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(16),
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        child: const Text(
                          'Mentés',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    CupertinoButton(
                      padding: const EdgeInsets.all(12),
                      onPressed: _submit,
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(14),
                      child: const Icon(
                        CupertinoIcons.add,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _NumberField extends StatelessWidget {
  const _NumberField({
    required this.controller,
    required this.label,
  });

  final TextEditingController controller;
  final String label;

  @override
  Widget build(BuildContext context) {
    return CupertinoTextField(
      controller: controller,
      keyboardType: TextInputType.number,
      padding: const EdgeInsets.all(14),
      placeholder: label,
      placeholderStyle: const TextStyle(color: AppColors.textMuted),
      style: const TextStyle(color: AppColors.textPrimary),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
      ),
    );
  }
}

class TargetPreset {
  const TargetPreset({
    required this.label,
    required this.targetSets,
    required this.targetReps,
    this.targetRir,
    this.targetRestSeconds,
  });

  final String label;
  final int targetSets;
  final int targetReps;
  final int? targetRir;
  final int? targetRestSeconds;
}

class TargetSuggestion {
  const TargetSuggestion({
    required this.next,
    required this.reason,
  });

  final TargetParams next;
  final String reason;
}

class _PresetsRow extends StatelessWidget {
  const _PresetsRow({required this.onSelected});

  final void Function(TargetPreset preset) onSelected;

  static const _presets = [
    TargetPreset(
      label: '3x8-10 @2 RIR',
      targetSets: 3,
      targetReps: 9,
      targetRir: 2,
      targetRestSeconds: 90,
    ),
    TargetPreset(
      label: '4x6-8 @1-2 RIR',
      targetSets: 4,
      targetReps: 7,
      targetRir: 1,
      targetRestSeconds: 120,
    ),
    TargetPreset(
      label: '5x5',
      targetSets: 5,
      targetReps: 5,
      targetRir: 2,
      targetRestSeconds: 180,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final preset in _presets)
          CupertinoButton(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            onPressed: () => onSelected(preset),
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(14),
            child: Text(
              preset.label,
              style: const TextStyle(
                color: AppColors.textPrimary,
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
          ),
      ],
    );
  }
}

class _LastPerformanceCard extends StatelessWidget {
  const _LastPerformanceCard({required this.last});

  final TargetLastPerformance last;

  @override
  Widget build(BuildContext context) {
    final parts = <String>[];
    if (last.weight != null) parts.add('${last.weight} kg');
    if (last.reps != null) parts.add('${last.reps} ism');
    if (last.rir != null) parts.add('RIR ${last.rir}');
    final summary = parts.isEmpty ? 'Nincs adat' : parts.join(' × ');

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          const Icon(
            CupertinoIcons.clock,
            color: AppColors.textMuted,
            size: 18,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Legutóbb: $summary',
              style: const TextStyle(
                color: AppColors.textPrimary,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SuggestionCard extends StatelessWidget {
  const _SuggestionCard({
    required this.suggestion,
    required this.onApply,
  });

  final TargetSuggestion suggestion;
  final VoidCallback onApply;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: AppColors.accent.withOpacity(0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Javaslat',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w700,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            suggestion.reason,
            style: const TextStyle(
              color: AppColors.textMuted,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 8),
          CupertinoButton(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            onPressed: onApply,
            color: AppColors.accent,
            borderRadius: BorderRadius.circular(12),
            child: const Text(
              'Alkalmaz',
              style: TextStyle(
                color: AppColors.textPrimary,
                fontWeight: FontWeight.w700,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
