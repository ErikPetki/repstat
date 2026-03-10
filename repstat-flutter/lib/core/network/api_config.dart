import 'package:flutter/foundation.dart';

class ApiConfig {
  static String resolveBaseUrl() {
    const env = String.fromEnvironment('API_BASE_URL');
    if (env.isNotEmpty) {
      return env;
    }

    if (kIsWeb) {
      final host = Uri.base.host;
      final scheme = Uri.base.scheme;
      return '$scheme://$host:8000';
    }

    return 'http://127.0.0.1:8000';
  }
}
