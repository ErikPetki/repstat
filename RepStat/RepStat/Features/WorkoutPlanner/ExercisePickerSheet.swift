import SwiftUI
import SwiftData

struct ExercisePickerSheet: View {
    @Environment(\.dismiss) private var dismiss

    @Query(sort: [SortDescriptor(\MuscleGroup.name)]) private var muscleGroups: [MuscleGroup]
    @Query(sort: [SortDescriptor(\Exercise.name)]) private var exercises: [Exercise]

    @State private var selectedMuscle: String = "All"
    @State private var searchText = ""

    var onSelect: (Exercise) -> Void

    private let chipColumns = [
        GridItem(.adaptive(minimum: 100), spacing: 8)
    ]

    var body: some View {
        ZStack {
            RSColors.background.ignoresSafeArea()

            VStack(alignment: .leading, spacing: 16) {
                Text("Choose Exercise")
                    .font(RSTypography.title)
                    .foregroundStyle(RSColors.highlight)
                    .padding(.horizontal, 24)
                    .padding(.top, 16)

                SearchField(text: $searchText)
                    .padding(.horizontal, 24)

                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 16) {
                        LazyVGrid(columns: chipColumns, alignment: .leading, spacing: 8) {
                            ForEach(muscleChips, id: \.self) { chip in
                                Button {
                                    selectedMuscle = chip
                                } label: {
                                    Text(chip)
                                        .font(RSTypography.body)
                                        .foregroundStyle(selectedMuscle == chip ? RSColors.accent : RSColors.highlight)
                                        .padding(.vertical, 8)
                                        .padding(.horizontal, 12)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .background(RSColors.secondaryBackground)
                                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                }
                                .buttonStyle(.plain)
                            }
                        }

                        VStack(spacing: 12) {
                            ForEach(filteredExercises) { exercise in
                                Button {
                                    onSelect(exercise)
                                    dismiss()
                                } label: {
                                    HStack {
                                        VStack(alignment: .leading, spacing: 6) {
                                            Text(exercise.name)
                                                .font(RSTypography.body)
                                                .foregroundStyle(RSColors.highlight)

                                            Text(exercise.equipment)
                                                .font(RSTypography.body)
                                                .foregroundStyle(RSColors.secondaryText)
                                        }

                                        Spacer(minLength: 0)
                                    }
                                    .padding(12)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(RSColors.secondaryBackground)
                                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    .padding(.horizontal, 24)
                    .padding(.bottom, 32)
                }
            }
        }
    }

    private var muscleChips: [String] {
        let names = muscleGroups.map { $0.name }.sorted()
        return ["All"] + names
    }

    private var filteredExercises: [Exercise] {
        let trimmed = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        return exercises.filter { exercise in
            let matchesMuscle = selectedMuscle == "All" || exercise.muscleGroup.name == selectedMuscle
            let matchesSearch = trimmed.isEmpty || exercise.name.localizedCaseInsensitiveContains(trimmed)
            return matchesMuscle && matchesSearch
        }
    }
}

private struct SearchField: View {
    @Binding var text: String

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(RSColors.secondaryText)

            TextField("Search", text: $text)
                .textFieldStyle(.plain)
                .foregroundStyle(RSColors.highlight)
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .background(RSColors.secondaryBackground)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
