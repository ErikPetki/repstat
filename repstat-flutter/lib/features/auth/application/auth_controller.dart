import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/sync/sync_service.dart';
import '../data/auth_repository.dart';
import '../domain/auth_state.dart';

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    _loadFromSession();
    return const AuthState.unknown();
  }

  bool _canBypassDev(String email, String password) {
    if (!AppConfig.showDevLogin) return false;
    return email.trim().toLowerCase() ==
            AppConfig.devLoginEmail.trim().toLowerCase() &&
        password == AppConfig.devLoginPassword;
  }

  Future<void> _loadFromSession() async {
    try {
      await ref.read(authRepositoryProvider).checkSession();
      state = const AuthState.authenticated();
      await ref.read(syncServiceProvider).syncInitialData();
      await ref.read(syncServiceProvider).processQueue();
    } on DioException {
      state = const AuthState.unauthenticated();
    } catch (_) {
      state = const AuthState.unauthenticated();
    }
  }

  Future<void> login({required String email, required String password}) async {
    state = const AuthState.loading();
    try {
      await ref.read(authRepositoryProvider).login(
            email: email,
            password: password,
          );
      await ref.read(syncServiceProvider).syncInitialData();
      await ref.read(syncServiceProvider).processQueue();
      state = const AuthState.authenticated();
    } on DioException catch (error) {
      if (_canBypassDev(email, password)) {
        state = const AuthState.authenticated();
        return;
      }
      state = AuthState.unauthenticated(
        errorMessage: error.message ?? 'Login failed',
      );
    } catch (error) {
      if (_canBypassDev(email, password)) {
        state = const AuthState.authenticated();
        return;
      }
      state = AuthState.unauthenticated(
        errorMessage: error.toString(),
      );
    }
  }

  Future<void> register({
    required String email,
    required String password,
  }) async {
    state = const AuthState.loading();
    try {
      await ref.read(authRepositoryProvider).register(
            email: email,
            password: password,
          );
      await ref.read(authRepositoryProvider).login(
            email: email,
            password: password,
          );
      await ref.read(syncServiceProvider).syncInitialData();
      await ref.read(syncServiceProvider).processQueue();
      state = const AuthState.authenticated();
    } on DioException catch (error) {
      state = AuthState.unauthenticated(
        errorMessage: error.message ?? 'Registration failed',
      );
    } catch (error) {
      state = AuthState.unauthenticated(
        errorMessage: error.toString(),
      );
    }
  }

  Future<void> logout() async {
    try {
      await ref.read(authRepositoryProvider).logout();
    } finally {
      state = const AuthState.unauthenticated();
    }
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
