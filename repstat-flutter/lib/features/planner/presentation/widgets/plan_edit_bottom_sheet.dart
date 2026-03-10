import 'package:flutter/cupertino.dart';

import '../../../../core/theme/app_colors.dart';

class PlanEditBottomSheet extends StatefulWidget {
  const PlanEditBottomSheet({
    super.key,
    required this.title,
    required this.confirmLabel,
    this.initialName,
    this.hintText,
  });

  final String title;
  final String confirmLabel;
  final String? initialName;
  final String? hintText;

  @override
  State<PlanEditBottomSheet> createState() => _PlanEditBottomSheetState();
}

class _PlanEditBottomSheetState extends State<PlanEditBottomSheet> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialName ?? '');
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    final value = _controller.text.trim();
    if (value.isEmpty) return;
    Navigator.of(context).pop(value);
  }

  @override
  Widget build(BuildContext context) {
    final viewInsets = MediaQuery.of(context).viewInsets;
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
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.title,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w600,
                    fontSize: 18,
                  ),
                ),
                const SizedBox(height: 12),
                CupertinoTextField(
                  controller: _controller,
                  autofocus: true,
                  textInputAction: TextInputAction.done,
                  onSubmitted: (_) => _submit(),
                  padding: const EdgeInsets.all(14),
                  placeholder: widget.hintText ?? 'Terv neve',
                  placeholderStyle:
                      const TextStyle(color: AppColors.textMuted),
                  style: const TextStyle(color: AppColors.textPrimary),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: CupertinoButton(
                        onPressed: _submit,
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(16),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        child: Text(
                          widget.confirmLabel,
                          style: const TextStyle(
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
