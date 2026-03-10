import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'sync_service.dart';

class SyncCoordinator {
  SyncCoordinator(this._syncService);

  final SyncService _syncService;
  StreamSubscription<List<ConnectivityResult>>? _subscription;

  void start() {
    _subscription?.cancel();
    _subscription = Connectivity()
        .onConnectivityChanged
        .listen((results) async {
      final hasConnection = results.any((result) => result != ConnectivityResult.none);
      if (!hasConnection) return;
      await _syncService.syncInitialData();
      await _syncService.processQueue();
    });
  }

  Future<void> dispose() async {
    await _subscription?.cancel();
    _subscription = null;
  }
}

final syncCoordinatorProvider = Provider<SyncCoordinator>((ref) {
  final coordinator = SyncCoordinator(ref.read(syncServiceProvider));
  ref.onDispose(coordinator.dispose);
  return coordinator;
});
