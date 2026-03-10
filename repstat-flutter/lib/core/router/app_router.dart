import 'package:flutter/cupertino.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/application/auth_controller.dart';
import '../../features/auth/domain/auth_state.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/exercises/presentation/exercises_screen.dart';
import '../../features/history/presentation/history_detail_screen.dart';
import '../../features/workout/presentation/active_workout_screen.dart';
import '../navigation/home_shell.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authControllerProvider);

  return GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(
        path: '/',
        name: 'home',
        pageBuilder: (context, state) => const CupertinoPage(
          child: HomeShell(initialIndex: 2),
        ),
      ),
      GoRoute(
        path: '/exercises',
        name: 'exercises',
        pageBuilder: (context, state) =>
            const CupertinoPage(child: ExercisesScreen()),
      ),
      GoRoute(
        path: '/planner',
        name: 'planner',
        pageBuilder: (context, state) => const CupertinoPage(
          child: HomeShell(initialIndex: 3),
        ),
      ),
      GoRoute(
        path: '/history',
        name: 'history',
        pageBuilder: (context, state) => const CupertinoPage(
          child: HomeShell(initialIndex: 4),
        ),
      ),
      GoRoute(
        path: '/settings',
        name: 'settings',
        pageBuilder: (context, state) => const CupertinoPage(
          child: HomeShell(initialIndex: 0),
        ),
      ),
      GoRoute(
        path: '/statistics',
        name: 'statistics',
        pageBuilder: (context, state) => const CupertinoPage(
          child: HomeShell(initialIndex: 1),
        ),
      ),
      GoRoute(
        path: '/history/:id',
        name: 'history_detail',
        pageBuilder: (context, state) {
          final id = int.tryParse(state.pathParameters['id'] ?? '');
          if (id == null) {
            return const CupertinoPage(child: HomeShell(initialIndex: 4));
          }
          return CupertinoPage(child: HistoryDetailScreen(sessionId: id));
        },
      ),
      GoRoute(
        path: '/workout/:id',
        name: 'active_workout',
        pageBuilder: (context, state) {
          final id = int.tryParse(state.pathParameters['id'] ?? '');
          if (id == null) {
            return const CupertinoPage(child: HomeShell(initialIndex: 3));
          }
          return CupertinoPage(child: ActiveWorkoutScreen(sessionId: id));
        },
      ),
      GoRoute(
        path: '/login',
        name: 'login',
        pageBuilder: (context, state) =>
            const CupertinoPage(child: LoginScreen()),
      ),
      GoRoute(
        path: '/register',
        name: 'register',
        pageBuilder: (context, state) =>
            const CupertinoPage(child: RegisterScreen()),
      ),
    ],
    redirect: (context, routerState) {
      final status = authState.status;
      final isOnLogin = routerState.matchedLocation == '/login';
      final isOnRegister = routerState.matchedLocation == '/register';

      if (status == AuthStatus.unknown || status == AuthStatus.loading) {
        return null;
      }

      if (status == AuthStatus.unauthenticated && !isOnLogin && !isOnRegister) {
        return '/login';
      }

      if (status == AuthStatus.authenticated && (isOnLogin || isOnRegister)) {
        return '/';
      }

      return null;
    },
  );
});
