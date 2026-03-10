import 'package:flutter/cupertino.dart';

import '../../theme/app_colors.dart';

class NumpadDrawer extends StatefulWidget {
  const NumpadDrawer({
    super.key,
    required this.onConfirm,
    this.initialValue = '',
    this.allowDecimal = true,
  });

  final String initialValue;
  final bool allowDecimal;
  final ValueChanged<String> onConfirm;

  @override
  State<NumpadDrawer> createState() => _NumpadDrawerState();
}

class _NumpadDrawerState extends State<NumpadDrawer> {
  late String _value;

  @override
  void initState() {
    super.initState();
    _value = widget.initialValue;
  }

  void _append(String char) {
    if (char == '.' && !widget.allowDecimal) return;
    if (char == '.' && _value.contains('.')) return;
    setState(() {
      _value = '$_value$char';
    });
  }

  void _backspace() {
    if (_value.isEmpty) return;
    setState(() {
      _value = _value.substring(0, _value.length - 1);
    });
  }

  void _confirm() {
    widget.onConfirm(_value);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                _value.isEmpty ? '0' : _value,
                textAlign: TextAlign.right,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 22,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(height: 8),
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              mainAxisSpacing: 4,
              crossAxisSpacing: 4,
              childAspectRatio: 2.6,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                for (final label in [
                  '1',
                  '2',
                  '3',
                  '4',
                  '5',
                  '6',
                  '7',
                  '8',
                  '9',
                  '.',
                  '0',
                ])
                  _NumpadButton(
                    label: label,
                    onTap: () => _append(label),
                  ),
                _NumpadButton(
                  icon: CupertinoIcons.delete_left,
                  onTap: _backspace,
                ),
              ],
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              height: 36,
              child: CupertinoButton(
                padding: EdgeInsets.zero,
                onPressed: _confirm,
                color: AppColors.accent,
                borderRadius: BorderRadius.circular(14),
                child: const Text(
                  'OK',
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _NumpadButton extends StatelessWidget {
  const _NumpadButton({this.label, this.icon, required this.onTap});

  final String? label;
  final IconData? icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 32,
      child: CupertinoButton(
        onPressed: onTap,
        padding: EdgeInsets.zero,
        minSize: 0,
        child: icon != null
            ? Icon(icon, size: 18, color: AppColors.textPrimary)
            : Text(
                label ?? '',
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
      ),
    );
  }
}
