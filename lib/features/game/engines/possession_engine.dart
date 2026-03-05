class PossessionState {
  const PossessionState({
    required this.possession,
    required this.direction,
  });

  final String possession;
  final String direction;
}

class PossessionEngine {
  static PossessionState flip(PossessionState current) {
    return PossessionState(
      possession: current.possession == 'home' ? 'away' : 'home',
      direction: current.direction == 'LTR' ? 'RTL' : 'LTR',
    );
  }
}
