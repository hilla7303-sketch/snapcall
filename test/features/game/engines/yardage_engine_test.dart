import 'package:flutter_test/flutter_test.dart';
import 'package:snapcall/features/game/engines/yardage_engine.dart';

void main() {
  group('YardageEngine.compute', () {
    test('calculates gains in LTR', () {
      expect(
        YardageEngine.compute(
          startYard: 20,
          endYard: 27,
          direction: 'LTR',
        ),
        7,
      );
    });

    test('calculates gains in RTL', () {
      expect(
        YardageEngine.compute(
          startYard: 80,
          endYard: 73,
          direction: 'RTL',
        ),
        7,
      );
    });

    test('clamps positive values at 99', () {
      expect(
        YardageEngine.compute(
          startYard: 0,
          endYard: 100,
          direction: 'LTR',
        ),
        99,
      );
    });

    test('clamps negative values at -99', () {
      expect(
        YardageEngine.compute(
          startYard: 100,
          endYard: 0,
          direction: 'LTR',
        ),
        -99,
      );
    });
  });

  group('YardageEngine.snapToYard', () {
    test('rounds to the nearest whole yard', () {
      expect(
        YardageEngine.snapToYard(
          tapX: 24.6,
          fieldWidth: 100,
        ),
        25,
      );
    });

    test('clamps below zero', () {
      expect(
        YardageEngine.snapToYard(
          tapX: -50,
          fieldWidth: 100,
        ),
        0,
      );
    });

    test('clamps above one hundred', () {
      expect(
        YardageEngine.snapToYard(
          tapX: 160,
          fieldWidth: 100,
        ),
        100,
      );
    });

    test('returns zero if field width is invalid', () {
      expect(
        YardageEngine.snapToYard(
          tapX: 10,
          fieldWidth: 0,
        ),
        0,
      );
    });
  });
}
