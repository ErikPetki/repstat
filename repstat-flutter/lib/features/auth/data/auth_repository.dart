import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

class AuthRepository {
  AuthRepository({required Dio dio}) : _dio = dio;

  final Dio _dio;

  Future<void> login({required String email, required String password}) async {
    await _dio.post(
      '/auth/login',
      data: {
        'username': email,
        'password': password,
      },
      options: Options(
        contentType: Headers.formUrlEncodedContentType,
      ),
    );
  }

  Future<void> register({
    required String email,
    required String password,
  }) async {
    await _dio.post(
      '/auth/register',
      data: {
        'email': email,
        'password': password,
      },
    );
  }

  Future<void> logout() async {
    try {
      await _dio.post('/auth/logout');
    } on DioException {
      // Ignore when offline.
    }
  }

  Future<void> checkSession() async {
    await _dio.get('/users/me');
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    dio: ref.read(dioProvider),
  );
});
