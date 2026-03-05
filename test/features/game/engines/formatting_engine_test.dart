import 'package:flutter_test/flutter_test.dart';
import 'package:snapcall/features/game/engines/formatting_engine.dart';

void main() {
  group('FormattingEngine.format', () {
    test('formats a run gain', () {
      expect(
        FormattingEngine.format(
          playType: 'run',
          offenseNumber: '44',
          offenseName: 'Jack Jones',
          yards: 7,
        ),
        'Run by #44 Jack Jones for a gain of 7 yards.',
      );
    });

    test('formats a run loss', () {
      expect(
        FormattingEngine.format(
          playType: 'run',
          offenseNumber: '44',
          offenseName: 'Jack Jones',
          yards: -3,
        ),
        'Run by #44 Jack Jones for a loss of 3 yards.',
      );
    });

    test('formats a completed pass', () {
      expect(
        FormattingEngine.format(
          playType: 'pass_complete',
          offenseNumber: '11',
          offenseName: 'Tyler Reed',
          yards: 12,
        ),
        'Pass complete to #11 Tyler Reed for 12 yards.',
      );
    });

    test('formats an incomplete pass', () {
      expect(
        FormattingEngine.format(
          playType: 'incomplete',
          offenseNumber: '11',
          offenseName: 'Tyler Reed',
        ),
        'Pass intended for #11 Tyler Reed is incomplete.',
      );
    });

    test('formats a tackle', () {
      expect(
        FormattingEngine.format(
          playType: 'tackle',
          offenseNumber: '4',
          offenseName: 'David Allen',
          defenseNumber: '55',
          defenseName: 'John Smith',
        ),
        'Tackle made by #55 John Smith.',
      );
    });

    test('formats a sack', () {
      expect(
        FormattingEngine.format(
          playType: 'sack',
          offenseNumber: '12',
          offenseName: 'Quarterback',
          defenseNumber: '55',
          defenseName: 'John Smith',
          yards: -6,
        ),
        'Sack by #55 John Smith for a loss of 6 yards.',
      );
    });

    test('formats an interception', () {
      expect(
        FormattingEngine.format(
          playType: 'int',
          offenseNumber: '11',
          offenseName: 'Tyler Reed',
          defenseNumber: '24',
          defenseName: 'Marcus Lee',
        ),
        'Intercepted by #24 Marcus Lee.',
      );
    });

    test('formats a touchdown', () {
      expect(
        FormattingEngine.format(
          playType: 'td',
          offenseNumber: '4',
          offenseName: 'David Allen',
        ),
        'Touchdown run by #4 David Allen.',
      );
    });
  });
}
