import 'package:flutter/foundation.dart';

enum AuthStatus {
  unknown,
  loading,
  authenticated,
  unauthenticated,
}

@immutable
class AuthState {
  const AuthState({
    required this.status,
    this.errorMessage,
  });

  final AuthStatus status;
  final String? errorMessage;

  const AuthState.unknown() : this(status: AuthStatus.unknown);

  const AuthState.loading() : this(status: AuthStatus.loading);

  const AuthState.authenticated() : this(status: AuthStatus.authenticated);

  const AuthState.unauthenticated({String? errorMessage})
      : this(status: AuthStatus.unauthenticated, errorMessage: errorMessage);
}
