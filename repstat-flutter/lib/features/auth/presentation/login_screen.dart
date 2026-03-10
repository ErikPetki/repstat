import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_config.dart';
import '../../../core/presentation/widgets/repstat_logo.dart';
import '../../../core/theme/app_colors.dart';
import '../application/auth_controller.dart';
import '../domain/auth_state.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();

  String? _localError;
  bool _devLoading = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  void _setLocalError(String? message) {
    setState(() {
      _localError = message;
    });
  }

  Future<void> _handleDevLogin() async {
    setState(() {
      _devLoading = true;
    });
    _setLocalError(null);

    await ref.read(authControllerProvider.notifier).login(
          email: AppConfig.devLoginEmail,
          password: AppConfig.devLoginPassword,
        );

    if (mounted) {
      setState(() {
        _devLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final isLoading = authState.status == AuthStatus.loading || _devLoading;

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text('Bejelentkezés'),
        backgroundColor: AppColors.surface,
        border: null,
      ),
      child: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Center(
                    child: RepstatLogo(size: 36),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Jelentkezz be, vagy hozz létre új fiókot.',
                    style: TextStyle(
                      color: AppColors.textMuted,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  _AuthField(
                    controller: _emailController,
                    placeholder: 'Email',
                    textInputAction: TextInputAction.next,
                  ),
                  const SizedBox(height: 12),
                  _AuthField(
                    controller: _passwordController,
                    placeholder: 'Jelszó',
                    obscureText: true,
                  ),
                  const SizedBox(height: 12),
                  _AuthField(
                    controller: _confirmController,
                    placeholder: 'Jelszó megerősítése (regisztráció)',
                    obscureText: true,
                  ),
                  const SizedBox(height: 20),
                  CupertinoButton(
                    onPressed: isLoading
                        ? null
                        : () {
                            _setLocalError(null);
                            ref.read(authControllerProvider.notifier).login(
                                  email: _emailController.text
                                      .trim()
                                      .toLowerCase(),
                                  password: _passwordController.text,
                                );
                          },
                    color: AppColors.accent,
                    borderRadius: BorderRadius.circular(14),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    child: isLoading
                        ? const CupertinoActivityIndicator(
                            color: AppColors.textPrimary,
                          )
                        : const Text(
                            'Bejelentkezés',
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                  ),
                  const SizedBox(height: 12),
                  CupertinoButton(
                    onPressed: isLoading ? null : () => context.go('/register'),
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: const Text(
                      'Regisztráció',
                      style: TextStyle(
                        color: AppColors.accent,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (AppConfig.showDevLogin) ...[
                    const SizedBox(height: 16),
                    CupertinoButton(
                      onPressed: isLoading ? null : _handleDevLogin,
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(14),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(
                            CupertinoIcons.bolt,
                            size: 18,
                            color: AppColors.accent,
                          ),
                          const SizedBox(width: 8),
                          Text(
                            _devLoading
                                ? 'Dev login...'
                                : 'Dev login (1 kattintás)',
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  if (_localError != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _localError!,
                      style: const TextStyle(
                        color: CupertinoColors.systemRed,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                  if (authState.errorMessage != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      authState.errorMessage!,
                      style: const TextStyle(
                        color: CupertinoColors.systemRed,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _AuthField extends StatelessWidget {
  const _AuthField({
    required this.controller,
    required this.placeholder,
    this.obscureText = false,
    this.textInputAction,
  });

  final TextEditingController controller;
  final String placeholder;
  final bool obscureText;
  final TextInputAction? textInputAction;

  @override
  Widget build(BuildContext context) {
    return CupertinoTextField(
      controller: controller,
      placeholder: placeholder,
      obscureText: obscureText,
      textInputAction: textInputAction,
      padding: const EdgeInsets.all(14),
      style: const TextStyle(color: AppColors.textPrimary),
      placeholderStyle: const TextStyle(color: AppColors.textMuted),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
      ),
    );
  }
}
