import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/application/auth_controller.dart';
import '../../features/auth/domain/auth_state.dart';
import '../../features/auth/presentation/login_screen.dart';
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
        builder: (context, state) => const HomeShell(initialIndex: 2),
      ),
      GoRoute(
        path: '/exercises',
        name: 'exercises',
        builder: (context, state) => const ExercisesScreen(),
      ),
      GoRoute(
        path: '/planner',
        name: 'planner',
        builder: (context, state) => const HomeShell(initialIndex: 3),
      ),
      GoRoute(
        path: '/history',
        name: 'history',
        builder: (context, state) => const HomeShell(initialIndex: 4),
      ),
      GoRoute(
        path: '/settings',
        name: 'settings',
        builder: (context, state) => const HomeShell(initialIndex: 0),
      ),
      GoRoute(
        path: '/statistics',
        name: 'statistics',
        builder: (context, state) => const HomeShell(initialIndex: 1),
      ),
      GoRoute(
        path: '/history/:id',
        name: 'history_detail',
        builder: (context, state) {
          final id = int.tryParse(state.pathParameters['id'] ?? '');
          if (id == null) {
            return const HomeShell(initialIndex: 4);
          }
          return HistoryDetailScreen(sessionId: id);
        },
      ),
      GoRoute(
        path: '/workout/:id',
        name: 'active_workout',
        builder: (context, state) {
          final id = int.tryParse(state.pathParameters['id'] ?? '');
          if (id == null) {
            return const HomeShell(initialIndex: 3);
          }
          return ActiveWorkoutScreen(sessionId: id);
        },
      ),
      GoRoute(
        path: '/login',
        name: 'login',
        builder: (context, state) => const LoginScreen(),
      ),
    ],
    redirect: (context, routerState) {
      final status = authState.status;
      final isOnLogin = routerState.matchedLocation == '/login';

      if (status == AuthStatus.unknown || status == AuthStatus.loading) {
        return null;
      }

      if (status == AuthStatus.unauthenticated && !isOnLogin) {
        return '/login';
      }

      if (status == AuthStatus.authenticated && isOnLogin) {
        return '/';
      }

      return null;
    },
  );
});
