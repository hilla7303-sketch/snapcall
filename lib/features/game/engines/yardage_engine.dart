class YardageEngine {
  static int compute({
    required int startYard,
    required int endYard,
    required String direction,
  }) {
    final raw = direction == 'RTL' ? startYard - endYard : endYard - startYard;
    if (raw > 99) {
      return 99;
    }
    if (raw < -99) {
      return -99;
    }
    return raw;
  }

  static int snapToYard({
    required double tapX,
    required double fieldWidth,
  }) {
    if (fieldWidth <= 0) {
      return 0;
    }
    final normalized = (tapX / fieldWidth) * 100;
    return normalized.round().clamp(0, 100);
  }
}
