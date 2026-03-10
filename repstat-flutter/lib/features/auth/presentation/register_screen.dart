import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../application/auth_controller.dart';
import '../domain/auth_state.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    if (email.isEmpty || password.isEmpty) return;
    final regex = RegExp(r'^[^@\\s]+@[^@\\s]+\\.[^@\\s]+\$');
    if (!regex.hasMatch(email)) return;
    if (password.length < 6) return;

    await ref.read(authControllerProvider.notifier).register(
          email: email.toLowerCase(),
          password: _passwordController.text,
        );
    if (!mounted) return;
    final state = ref.read(authControllerProvider);
    if (state.status == AuthStatus.unauthenticated &&
        state.errorMessage == null) {
      context.go('/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final isLoading = authState.status == AuthStatus.loading;

    final email = _emailController.text.trim();
    final password = _passwordController.text;
    final regex = RegExp(r'^[^@\\s]+@[^@\\s]+\\.[^@\\s]+\$');
    final emailValid = email.isEmpty ? true : regex.hasMatch(email);
    final passwordValid = password.isEmpty ? true : password.length >= 6;

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text('Regisztráció'),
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
                  _AuthField(
                    controller: _emailController,
                    placeholder: 'Email',
                    textInputAction: TextInputAction.next,
                    hasError: !emailValid,
                  ),
                  if (!emailValid)
                    const Padding(
                      padding: EdgeInsets.only(top: 6),
                      child: Text(
                        'Hibás email formátum.',
                        style: TextStyle(
                          color: CupertinoColors.systemRed,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  _AuthField(
                    controller: _passwordController,
                    placeholder: 'Jelszó',
                    obscureText: true,
                    textInputAction: TextInputAction.done,
                    hasError: !passwordValid,
                  ),
                  if (!passwordValid)
                    const Padding(
                      padding: EdgeInsets.only(top: 6),
                      child: Text(
                        'Minimum 6 karakter.',
                        style: TextStyle(
                          color: CupertinoColors.systemRed,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  const SizedBox(height: 20),
                  CupertinoButton(
                    onPressed: isLoading ? null : _submit,
                    color: AppColors.accent,
                    borderRadius: BorderRadius.circular(14),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    child: isLoading
                        ? const CupertinoActivityIndicator(
                            color: AppColors.textPrimary,
                          )
                        : const Text(
                            'Regisztráció',
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                  ),
                  const SizedBox(height: 12),
                  CupertinoButton(
                    onPressed: () => context.go('/login'),
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: const Text(
                      'Vissza a bejelentkezéshez',
                      style: TextStyle(
                        color: AppColors.accent,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (authState.errorMessage != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      authState.errorMessage!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: CupertinoColors.systemRed,
                      ),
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
    this.hasError = false,
  });

  final TextEditingController controller;
  final String placeholder;
  final bool obscureText;
  final TextInputAction? textInputAction;
  final bool hasError;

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
        border: hasError
            ? Border.all(color: CupertinoColors.systemRed, width: 0.8)
            : null,
      ),
    );
  }
}
