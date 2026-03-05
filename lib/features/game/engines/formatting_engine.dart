class FormattingEngine {
  static String format({
    required String playType,
    required String offenseNumber,
    required String offenseName,
    String? defenseNumber,
    String? defenseName,
    int? yards,
  }) {
    final normalizedType = playType.toLowerCase();
    switch (normalizedType) {
      case 'run':
        if ((yards ?? 0) < 0) {
          return 'Run by #$offenseNumber $offenseName for a loss of ${yards!.abs()} yards.';
        }
        return 'Run by #$offenseNumber $offenseName for a gain of ${yards ?? 0} yards.';
      case 'pass_complete':
        return 'Pass complete to #$offenseNumber $offenseName for ${yards ?? 0} yards.';
      case 'incomplete':
        return 'Pass intended for #$offenseNumber $offenseName is incomplete.';
      case 'tackle':
        return 'Tackle made by #${defenseNumber ?? offenseNumber} ${defenseName ?? offenseName}.';
      case 'sack':
        return 'Sack by #${defenseNumber ?? offenseNumber} ${defenseName ?? offenseName} for a loss of ${(yards ?? 0).abs()} yards.';
      case 'int':
        return 'Intercepted by #${defenseNumber ?? offenseNumber} ${defenseName ?? offenseName}.';
      case 'td':
        return 'Touchdown run by #$offenseNumber $offenseName.';
      default:
        return 'Play by #$offenseNumber $offenseName.';
    }
  }
}
