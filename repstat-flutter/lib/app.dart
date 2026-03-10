import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/router/app_router.dart';
import 'core/sync/sync_coordinator.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_controller.dart';

class RepStatApp extends ConsumerStatefulWidget {
  const RepStatApp({super.key});

  @override
  ConsumerState<RepStatApp> createState() => _RepStatAppState();
}

class _RepStatAppState extends ConsumerState<RepStatApp> {
  @override
  void initState() {
    super.initState();
    ref.read(syncCoordinatorProvider).start();
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    final themeMode = ref.watch(themeControllerProvider);

    return MaterialApp.router(
      title: 'RepStat',
      routerConfig: router,
      theme: buildLightTheme(),
      darkTheme: buildDarkTheme(),
      themeMode: themeMode,
    );
  }
}
