import 'package:flutter/foundation.dart';

class AppConfig {
  static const devLoginEmail = String.fromEnvironment(
    'DEV_LOGIN_EMAIL',
    defaultValue: 'repstat-dev@example.com',
  );

  static const devLoginPassword = String.fromEnvironment(
    'DEV_LOGIN_PASSWORD',
    defaultValue: 'dev-only-change-me',
  );

  static bool get showDevLogin => kDebugMode;
}
