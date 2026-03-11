class DeletedSetSnapshot {
  DeletedSetSnapshot({
    required this.localId,
    required this.serverId,
    required this.sessionLocalId,
    required this.exerciseId,
    required this.setIndex,
    required this.weight,
    required this.reps,
    required this.rir,
    required this.supersetGroupId,
    required this.notes,
  });

  final int localId;
  final int? serverId;
  final int sessionLocalId;
  final int exerciseId;
  final int setIndex;
  final double? weight;
  final int? reps;
  final int? rir;
  final int? supersetGroupId;
  final String? notes;
}
