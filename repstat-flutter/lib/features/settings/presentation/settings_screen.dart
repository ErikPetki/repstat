import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart' show ThemeMode;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_config.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/theme_controller.dart';
import '../../auth/application/auth_controller.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
  }

  @override
  Widget build(BuildContext context) {
    final themeMode = ref.watch(themeControllerProvider);

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text(
          'Beállítások',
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
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: CupertinoSlidingSegmentedControl<int>(
                groupValue: _tabIndex,
                backgroundColor: AppColors.surface,
                thumbColor: AppColors.accent,
                children: const {
                  0: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Text('Fiók'),
                  ),
                  1: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Text('Megjelenés'),
                  ),
                  2: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Text('Edzés'),
                  ),
                  3: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Text('Info'),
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
                  ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const _SectionTitle(title: 'Fiók'),
                      _CardShell(
                        child: Column(
                          children: [
                            _SettingsRow(
                              icon: CupertinoIcons.mail,
                              title: 'Bejelentkezés módja',
                              subtitle: AppConfig.showDevLogin
                                  ? 'Dev login aktív'
                                  : 'Normál login',
                            ),
                            const _DividerLine(),
                            _SettingsRow(
                              icon: CupertinoIcons.square_arrow_right,
                              title: 'Kijelentkezés',
                              subtitle: 'Biztonságos kilépés az alkalmazásból',
                              onTap: () => _confirmLogout(context, ref),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const _SectionTitle(title: 'Téma'),
                      _CardShell(
                        child: CupertinoSlidingSegmentedControl<ThemeMode>(
                          groupValue: themeMode,
                          backgroundColor: AppColors.background,
                          thumbColor: AppColors.accent,
                          children: const {
                            ThemeMode.dark: Padding(
                              padding: EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 6),
                              child: Text('Sötét'),
                            ),
                            ThemeMode.light: Padding(
                              padding: EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 6),
                              child: Text('Világos'),
                            ),
                            ThemeMode.system: Padding(
                              padding: EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 6),
                              child: Text('Rendszer'),
                            ),
                          },
                          onValueChanged: (value) {
                            if (value != null) {
                              ref
                                  .read(themeControllerProvider.notifier)
                                  .setTheme(value);
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                  ListView(
                    padding: const EdgeInsets.all(16),
                    children: const [
                      _SectionTitle(title: 'Edzés beállítások'),
                      _CardShell(
                        child: _SettingsRow(
                          icon: CupertinoIcons.timer,
                          title: 'Alap pihenőidő',
                          subtitle: 'Jelenleg 90 mp fix.',
                        ),
                      ),
                    ],
                  ),
                  ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const _SectionTitle(title: 'Fejlesztői infó'),
                      _CardShell(
                        child: Column(
                          children: [
                            _SettingsRow(
                              icon: CupertinoIcons.info,
                              title: 'API base URL',
                              subtitle: ApiConfig.resolveBaseUrl(),
                            ),
                            if (AppConfig.showDevLogin) ...[
                              const _DividerLine(),
                              _SettingsRow(
                                icon: CupertinoIcons.bolt,
                                title: 'Dev login',
                                subtitle:
                                    '${AppConfig.devLoginEmail} / ${AppConfig.devLoginPassword}',
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
          ),
        ),
      ),
    );
  }

  Future<void> _confirmLogout(BuildContext context, WidgetRef ref) async {
    final result = await showCupertinoDialog<bool>(
      context: context,
      builder: (dialogContext) => CupertinoAlertDialog(
        title: const Text('Kijelentkezés'),
        content: const Text('Biztosan ki szeretnél jelentkezni?'),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Mégse'),
          ),
          CupertinoDialogAction(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            isDestructiveAction: true,
            child: const Text('Kijelentkezés'),
          ),
        ],
      ),
    );

    if (result == true) {
      await ref.read(authControllerProvider.notifier).logout();
    }
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        title,
        style: const TextStyle(
          color: AppColors.textMuted,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
      ),
      child: child,
    );
  }
}

class _SettingsRow extends StatelessWidget {
  const _SettingsRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          children: [
            Icon(icon, color: AppColors.accent, size: 18),
            const SizedBox(width: 12),
            Expanded(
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
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: const TextStyle(color: AppColors.textMuted),
                  ),
                ],
              ),
            ),
            if (onTap != null)
              const Icon(
                CupertinoIcons.chevron_right,
                size: 16,
                color: AppColors.textMuted,
              ),
          ],
        ),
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
      margin: const EdgeInsets.symmetric(vertical: 8),
      color: AppColors.textMuted.withOpacity(0.25),
    );
  }
}
