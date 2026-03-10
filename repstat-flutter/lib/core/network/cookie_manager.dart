import 'cookie_manager_stub.dart'
    if (dart.library.io) 'cookie_manager_io.dart'
    if (dart.library.html) 'cookie_manager_web.dart' as cookie_manager;

import 'package:dio/dio.dart';

Interceptor? buildCookieManager() => cookie_manager.buildCookieManager();
