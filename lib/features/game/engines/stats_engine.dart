class StatsEngine {
  const StatsEngine();

  Map<String, int> apply({
    required Map<String, int> current,
    required Map<String, int> delta,
  }) {
    final next = <String, int>{...current};
    for (final entry in delta.entries) {
      next.update(entry.key, (value) => value + entry.value,
          ifAbsent: () => entry.value);
    }
    return next;
  }

  Map<String, int> reverse({
    required Map<String, int> current,
    required Map<String, int> delta,
  }) {
    final next = <String, int>{...current};
    for (final entry in delta.entries) {
      next.update(entry.key, (value) => value - entry.value,
          ifAbsent: () => -entry.value);
    }
    return next;
  }
}
