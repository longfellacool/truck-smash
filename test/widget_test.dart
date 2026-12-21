import 'package:flutter_test/flutter_test.dart';
import 'package:truck_smash/puzzle_screen.dart';
import 'package:truck_smash/trucks.dart';

void main() {
  test('every truck has two wheels and a body', () {
    for (final level in truckLevels) {
      expect(level.parts.where((p) => p.kind == PartKind.wheel).length, 2);
      expect(
        level.parts.any(
            (p) => p.kind == PartKind.body || p.kind == PartKind.bodyFull),
        isTrue,
      );
    }
  });

  test('trucks get harder one part at a time', () {
    for (var i = 1; i < truckLevels.length; i++) {
      expect(truckLevels[i].parts.length,
          greaterThanOrEqualTo(truckLevels[i - 1].parts.length));
    }
  });

  test('part ids are unique within a truck', () {
    for (final level in truckLevels) {
      final ids = level.parts.map((p) => p.id).toSet();
      expect(ids.length, level.parts.length);
    }
  });

  test('puzzles get more pieces each time', () {
    for (var i = 1; i < puzzleLevels.length; i++) {
      expect(puzzleLevels[i].pieces, greaterThan(puzzleLevels[i - 1].pieces));
    }
  });
}
