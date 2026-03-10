import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'api_config.dart';
import 'cookie_manager.dart';

final dioProvider = Provider<Dio>((ref) {
  final dio = Dio(
    BaseOptions(
      baseUrl: ApiConfig.resolveBaseUrl(),
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 12),
      responseType: ResponseType.json,
      contentType: Headers.jsonContentType,
    ),
  );

  if (kIsWeb) {
    dio.options.extra['withCredentials'] = true;
  }

  final cookieManager = buildCookieManager();
  if (cookieManager != null) {
    dio.interceptors.add(cookieManager);
  }

  dio.interceptors.add(
    InterceptorsWrapper(
      onError: (error, handler) async {
        final statusCode = error.response?.statusCode;
        final requestOptions = error.requestOptions;
        final isAuthRequest = requestOptions.path.startsWith('/auth');
        final alreadyRetried = requestOptions.extra['retry'] == true;

        if (statusCode == 401 && !alreadyRetried && !isAuthRequest) {
          try {
            await dio.post(
              '/auth/refresh',
              options: Options(extra: {'retry': true}),
            );

            final response = await dio.fetch(
              requestOptions.copyWith(
                extra: {
                  ...requestOptions.extra,
                  'retry': true,
                },
              ),
            );
            return handler.resolve(response);
          } catch (_) {
            return handler.next(error);
          }
        }

        return handler.next(error);
      },
    ),
  );

  return dio;
});
