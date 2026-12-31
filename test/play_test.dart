import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:truck_smash/game_screen.dart';
import 'package:truck_smash/garage_screen.dart';
import 'package:truck_smash/home_screen.dart';
import 'package:truck_smash/my_truck.dart';
import 'package:truck_smash/progress.dart';
import 'package:truck_smash/puzzle_screen.dart';
import 'package:truck_smash/sfx.dart';
import 'package:truck_smash/smash_screen.dart';
import 'package:truck_smash/stadium_screen.dart';
import 'package:truck_smash/voice.dart';
import 'package:truck_smash/wash_screen.dart';
import 'package:truck_smash/world_screen.dart';

/// Plays the game like a child would. Set SHOTS=<folder> to save pictures.
final String? shots = Platform.environment['SHOTS'];
final _root = GlobalKey();

Future<void> open(WidgetTester t, Widget w, Size size) async {
  t.view.devicePixelRatio = 1;
  t.view.physicalSize = size;
  addTearDown(t.view.reset);
  await t.pumpWidget(RepaintBoundary(
    key: _root,
    child: MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: ThemeData(fontFamily: 'Fredoka'),
      home: w,
    ),
  ));
  await t.pump();
}

Future<void> run(WidgetTester t, double seconds) async {
  for (var i = 0; i < seconds * 30; i++) {
    await t.pump(const Duration(milliseconds: 33));
  }
}

Future<void> shot(WidgetTester t, String name) async {
  final dir = shots;
  if (dir == null) return;
  await t.runAsync(() async {
    final b = _root.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final img = await b.toImage();
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    File('$dir/$name.png')
      ..createSync(recursive: true)
      ..writeAsBytesSync(data!.buffer.asUint8List());
  });
}

Future<void> close(WidgetTester t) async {
  await run(t, 3);
  await t.pumpWidget(const SizedBox());
  await t.pump(const Duration(seconds: 3));
}

/// Rubs a finger back and forth over the whole screen.
Future<void> rub(WidgetTester t, Size s) async {
  final g = await t.startGesture(Offset(s.width * 0.2, s.height * 0.35));
  for (var row = 0; row < 7; row++) {
    for (var i = 0; i <= 14; i++) {
      final k = (row.isEven ? i : 14 - i) / 14;
      await g.moveTo(Offset(s.width * (0.18 + 0.64 * k), s.height * (0.25 + row * 0.11)));
      await t.pump(const Duration(milliseconds: 33));
    }
  }
  await g.up();
}

void main() {
  setUpAll(() async {
    Sfx.muted = true;
    Voice.muted = true;
    SharedPreferences.setMockInitialValues({});
    await Progress.init();
    for (final (family, file) in [
      ('Fredoka', 'assets/fonts/Fredoka.ttf'),
      ('MaterialIcons', 'fonts/MaterialIcons-Regular.otf'),
    ]) {
      await (FontLoader(family)..addFont(rootBundle.load(file))).load();
    }
  });

  const phone = Size(800, 360);
  const sizes = {
    'phone': phone,
    'big': Size(915, 412),
    'tablet': Size(1280, 800),
    'small': Size(640, 340),
  };

  for (final e in sizes.entries) {
    testWidgets('screens fit on ${e.key}', (t) async {
      await open(t, const HomeScreen(), e.value);
      await run(t, 0.5);
      await shot(t, '${e.key}-home');
      await t.pumpWidget(const SizedBox());
      await open(t, const GarageScreen(), e.value);
      await run(t, 0.5);
      for (var i = 0; i < 5; i++) {
        await t.tap(find.byKey(Key('tab-$i')));
        await run(t, 0.3);
        await shot(t, '${e.key}-garage-$i');
      }
      await t.pumpWidget(const SizedBox());
      await open(t, StadiumScreen(truck: MyTruck.starter(0)), e.value);
      await run(t, 2);
      await shot(t, '${e.key}-stadium');
      await close(t);
    });
  }

  testWidgets('the three starter trucks and toppers', (t) async {
    for (var i = 0; i < 3; i++) {
      final k = MyTruck.starter(i);
      if (i == 0) {
        k
          ..top = TruckTop.rocket
          ..pattern = TruckPattern.stripes
          ..wheels = TruckWheels.pizza;
      }
      await open(
          t,
          Container(
              color: const Color(0xFFB3E5FC),
              child: CustomPaint(painter: MyTruckPainter(k, time: 0.3))),
          const Size(640, 440));
      await shot(t, 'truck-$i');
    }
  });

  testWidgets('design a truck and take it to the show', (t) async {
    await open(t, const GarageScreen(), phone);
    for (var i = 0; i < 5; i++) {
      await t.tap(find.byKey(Key('tab-$i')));
      await run(t, 0.1);
      await t.tap(find.byKey(const Key('option-2')));
      await run(t, 0.1);
    }
    await t.tap(find.text(firstNames[0]));
    await run(t, 0.1);
    expect(find.text(firstNames[1]), findsOneWidget);
    final saved = MyTruck.load(0);
    expect(saved.pattern, TruckPattern.lava);
    expect(saved.top, TruckTop.spikes);
    expect(saved.first, 1);
    await t.tap(find.byKey(const Key('show')));
    await run(t, 1);
    expect(find.byType(StadiumScreen), findsOneWidget);
    await close(t);
  });

  testWidgets('smash toys until the truck goes mega', (t) async {
    await open(t, StadiumScreen(truck: MyTruck.starter(1)), phone);
    await run(t, 1);
    for (var round = 0; round < 9; round++) {
      for (final toy in Toy.values) {
        await t.tap(find.byKey(Key('toy-${toy.name}')));
        await run(t, 0.12);
      }
      if (round == 0) {
        await run(t, 0.5);
        await shot(t, 'play-toys');
      }
      await t.tapAt(const Offset(740, 262));
      await run(t, 1.2);
      if (round == 0) await shot(t, 'play-smash');
      await t.tapAt(const Offset(60, 262));
      await run(t, 1.2);
      if (round < 3) await shot(t, 'play-round-$round');
    }
    await t.tapAt(const Offset(230, 60));
    await run(t, 0.4);
    await shot(t, 'play-firework');
    await t.tapAt(const Offset(90, 235));
    await run(t, 0.3);
    await shot(t, 'play-flip');
    await t.tap(find.byKey(const Key('wash')));
    await run(t, 1);
    expect(find.byType(WashScreen), findsOneWidget);
    await close(t);
  });

  testWidgets('wash the truck until it is shiny', (t) async {
    await open(t, WashScreen(truck: MyTruck.starter(2).paint), phone);
    await run(t, 1.6);
    await shot(t, 'wash-1-mud');
    for (var i = 0; i < 8; i++) {
      if (find.byKey(const Key('wash-next')).evaluate().isNotEmpty) break;
      await rub(t, phone);
      if (i < 3) await shot(t, 'wash-2-rub-$i');
      await run(t, 1.4);
    }
    await shot(t, 'wash-3-clean');
    expect(find.byKey(const Key('wash-next')), findsOneWidget);
    await close(t);
  });

  testWidgets('drive a whole muddy smash run, then wash', (t) async {
    await open(t, const SmashScreen(levelIndex: 0, colors: {}), phone);
    await run(t, 0.3);
    final g = await t.startGesture(t.getCenter(find.text('GO')));
    await run(t, 1.9);
    await shot(t, 'smash-1');
    await run(t, 3);
    await shot(t, 'smash-2');
    await run(t, 6);
    await shot(t, 'smash-3');
    await run(t, 8);
    await g.up();
    await run(t, 1);
    await shot(t, 'smash-4-end');
    await t.tap(find.byKey(const Key('to-wash')));
    await run(t, 1);
    expect(find.byType(WashScreen), findsOneWidget);
    await close(t);
  });

  testWidgets('build and puzzle screens open', (t) async {
    await open(t, const GameScreen(levelIndex: 5), phone);
    await run(t, 0.6);
    await shot(t, 'build-6');
    await close(t);
    for (var i = 0; i < puzzleLevels.length; i++) {
      await open(t, PuzzleScreen(puzzleIndex: i), phone);
      await run(t, 0.6);
      await shot(t, 'puzzle-$i');
      await open(t, RawImage(image: puzzleImage(i)), const Size(900, 600));
      await shot(t, 'puzzle-$i-picture');
    }
    await close(t);
  });

  test('the 3D game is packed and gets his truck', () async {
    final page = await rootBundle.loadString('assets/space/index.html');
    expect(page, contains('startGame'));
    expect(page.contains('src="http'), isFalse);
    MyTruck.starter(2).save(0);
    final s = WorldScreen.setup(World.build, 3);
    expect(s['mode'], 'build');
    expect((s['truck']! as List).take(5), [5, 1, 2, 3, 1]);
    expect((s['args']! as Map)['level'], 3);
    expect((s['names']! as List).length, 2);
  });

  test('a damaged saved truck never crashes the game', () {
    expect(MyTruck.decode('nonsense'), isNull);
    expect(MyTruck.decode('[1,99,0,0,0,0,0,""]'), isNull);
    final t = MyTruck.starter(2)..customName = 'Zoomy';
    expect(MyTruck.decode(t.encode())!.name, 'Zoomy');
  });
}
