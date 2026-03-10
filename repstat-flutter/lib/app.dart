import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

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
    ref.watch(themeControllerProvider);

    return CupertinoApp.router(
      title: 'RepStat',
      routerConfig: router,
      theme: buildCupertinoTheme(),
      localizationsDelegates: const [
        GlobalCupertinoLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ],
      supportedLocales: const [
        Locale('en'),
        Locale('hu'),
      ],
    );
  }
}
