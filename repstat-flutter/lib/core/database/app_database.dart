import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

part 'app_database.g.dart';

class MuscleGroups extends Table {
  IntColumn get id => integer()();
  TextColumn get name => text()();

  @override
  Set<Column> get primaryKey => {id};
}

class Exercises extends Table {
  IntColumn get id => integer()();
  TextColumn get name => text()();
  IntColumn get muscleGroupId => integer()();
  BoolColumn get isStrengthExercise => boolean().withDefault(const Constant(false))();

  @override
  Set<Column> get primaryKey => {id};
}

class WorkoutBlocks extends Table {
  IntColumn get id => integer()();
  TextColumn get name => text()();
  TextColumn get description => text().nullable()();

  @override
  Set<Column> get primaryKey => {id};
}

class WorkoutBlockExercises extends Table {
  IntColumn get blockId => integer()();
  IntColumn get exerciseId => integer()();
  IntColumn get orderIndex => integer()();

  @override
  Set<Column> get primaryKey => {blockId, exerciseId};
}

class LocalWorkoutPlans extends Table {
  IntColumn get localId => integer().autoIncrement()();
  IntColumn get serverId => integer().nullable()();
  TextColumn get name => text()();
  TextColumn get description => text().nullable()();
  BoolColumn get isActive => boolean().withDefault(const Constant(true))();
  BoolColumn get pendingSync => boolean().withDefault(const Constant(false))();
  DateTimeColumn get updatedAt => dateTime()();
}

class LocalPlanDays extends Table {
  IntColumn get localId => integer().autoIncrement()();
  IntColumn get serverId => integer().nullable()();
  IntColumn get planLocalId => integer()();
  TextColumn get name => text()();
  IntColumn get orderIndex => integer().withDefault(const Constant(0))();
  BoolColumn get pendingSync => boolean().withDefault(const Constant(false))();
  DateTimeColumn get updatedAt => dateTime()();
}

class WorkoutSessions extends Table {
  IntColumn get localId => integer().autoIncrement()();
  IntColumn get serverId => integer().nullable()();
  DateTimeColumn get sessionDate => dateTime()();
  IntColumn get planId => integer().nullable()();
  IntColumn get dayId => integer().nullable()();
  TextColumn get planName => text().nullable()();
  TextColumn get dayName => text().nullable()();
  TextColumn get notes => text().nullable()();
  BoolColumn get pendingSync => boolean().withDefault(const Constant(false))();
  DateTimeColumn get updatedAt => dateTime()();
}

class WorkoutSets extends Table {
  IntColumn get localId => integer().autoIncrement()();
  IntColumn get serverId => integer().nullable()();
  IntColumn get sessionLocalId => integer()();
  IntColumn get exerciseId => integer()();
  IntColumn get setIndex => integer()();
  RealColumn get weight => real().nullable()();
  IntColumn get reps => integer().nullable()();
  IntColumn get rir => integer().nullable()();
  IntColumn get supersetGroupId => integer().nullable()();
  TextColumn get notes => text().nullable()();
  BoolColumn get pendingSync => boolean().withDefault(const Constant(false))();
  DateTimeColumn get updatedAt => dateTime()();
  DateTimeColumn get deletedAt => dateTime().nullable()();
}

class SyncQueue extends Table {
  IntColumn get id => integer().autoIncrement()();
  TextColumn get entityType => text()();
  IntColumn get entityLocalId => integer()();
  TextColumn get action => text()();
  TextColumn get payload => text()();
  DateTimeColumn get createdAt => dateTime()();
}

@DriftDatabase(
  tables: [
    MuscleGroups,
    Exercises,
    WorkoutBlocks,
    WorkoutBlockExercises,
    LocalWorkoutPlans,
    LocalPlanDays,
    WorkoutSessions,
    WorkoutSets,
    SyncQueue,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase() : super(driftDatabase(name: 'repstat'));

  @override
  int get schemaVersion => 4;

  @override
  MigrationStrategy get migration => MigrationStrategy(
        onCreate: (m) async {
          await m.createAll();
        },
        onUpgrade: (m, from, to) async {
          if (from < 2) {
            await m.addColumn(workoutSessions, workoutSessions.planId);
            await m.addColumn(workoutSessions, workoutSessions.dayId);
          }
          if (from < 3) {
            await m.createTable(localWorkoutPlans);
            await m.createTable(localPlanDays);
          }
          if (from < 4) {
            await m.addColumn(workoutSets, workoutSets.deletedAt);
          }
        },
      );
}
