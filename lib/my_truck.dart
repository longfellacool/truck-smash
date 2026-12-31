import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'progress.dart';
import 'trucks.dart';
import 'ui.dart';

/// Draws any truck in truck coordinates (built-in or home-made).
typedef TruckPaint = void Function(Canvas c,
    {double wheelAngle, double bounce, double time});

const List<Color> myTruckColors = [
  Color(0xFFE53935),
  Color(0xFFFF9800),
  Color(0xFFFFEB3B),
  Color(0xFF43A047),
  Color(0xFF00BCD4),
  Color(0xFF1E88E5),
  Color(0xFF8E24AA),
  Color(0xFFEC407A),
  Color(0xFF37474F),
  Color(0xFFF5F5F5),
];

/// Same order as the skins in space3d/src/pbr.js.
enum TruckPattern {
  plain, rainbow, lava, stripes, spots, stars, //
  carbon, camo, flames, scales, rust, galaxy, chrome, gold,
}

enum TruckFace { none, shark, googly, oneEye }

enum TruckTop { none, fin, spikes, crown, rocket }

enum TruckWheels { plain, donut, melon, pizza }

const int kMyTruckSlots = 3;
const List<String> firstNames = [
  'Mega', 'Turbo', 'Super', 'Stinky', 'Crazy', 'Giant', 'Captain', 'Wiggly',
];
const List<String> lastNames = [
  'Chomper', 'Banana', 'Smasher', 'Pickle', 'Stomper', 'Noodle', 'Taco', 'Waffle',
];

/// A truck he designed and named himself.
class MyTruck {
  MyTruck({
    this.color = 6,
    this.pattern = TruckPattern.plain,
    this.face = TruckFace.shark,
    this.top = TruckTop.fin,
    this.wheels = TruckWheels.plain,
    this.first = 0,
    this.last = 0,
    this.customName = '',
  });

  int color;
  TruckPattern pattern;
  TruckFace face;
  TruckTop top;
  TruckWheels wheels;
  int first;
  int last;
  String customName;

  String get name => customName.isNotEmpty
      ? customName
      : '${firstNames[first]} ${lastNames[last]}';

  Color get paintColor => myTruckColors[color];

  MyTruck copy() => MyTruck.decode(encode())!;

  static MyTruck starter(int slot) => switch (slot) {
        0 => MyTruck(),
        1 => MyTruck(
            color: 8,
            pattern: TruckPattern.lava,
            face: TruckFace.oneEye,
            top: TruckTop.spikes,
            first: 1,
            last: 4),
        _ => MyTruck(
            color: 5,
            pattern: TruckPattern.rainbow,
            face: TruckFace.googly,
            top: TruckTop.crown,
            wheels: TruckWheels.donut,
            first: 3,
            last: 7),
      };

  static MyTruck load(int slot) =>
      decode(Progress.myTruckData(slot)) ?? starter(slot);

  void save(int slot) => Progress.saveMyTruck(slot, encode());

  void shuffle(math.Random r) {
    color = r.nextInt(myTruckColors.length);
    pattern = TruckPattern.values[r.nextInt(TruckPattern.values.length)];
    face = TruckFace.values[1 + r.nextInt(TruckFace.values.length - 1)];
    top = TruckTop.values[1 + r.nextInt(TruckTop.values.length - 1)];
    wheels = TruckWheels.values[r.nextInt(TruckWheels.values.length)];
  }

  String encode() => jsonEncode([
        color, pattern.index, face.index, top.index, wheels.index, first, last,
        customName,
      ]);

  static MyTruck? decode(String? s) {
    if (s == null) return null;
    try {
      final l = jsonDecode(s) as List;
      return MyTruck(
        color: (l[0] as int).clamp(0, myTruckColors.length - 1),
        pattern: TruckPattern.values[l[1] as int],
        face: TruckFace.values[l[2] as int],
        top: TruckTop.values[l[3] as int],
        wheels: TruckWheels.values[l[4] as int],
        first: (l[5] as int).clamp(0, firstNames.length - 1),
        last: (l[6] as int).clamp(0, lastNames.length - 1),
        customName: l[7] as String,
      );
    } catch (_) {
      return null;
    }
  }

  void paint(Canvas c,
      {double wheelAngle = 0, double bounce = 0, double time = 0}) {
    final col = paintColor;
    final accent = color == 2 ? const Color(0xFF1E88E5) : const Color(0xFFFFC107);
    c.save();
    c.translate(0, bounce);
    paintPart(c, Parts.chassis, accent);
    c.restore();
    for (final w in [Parts.wheelBack, Parts.wheelFront]) {
      paintPart(c, w, const Color(0xFFCFD8DC), wheelAngle: wheelAngle);
      _snackWheel(c, w.center, wheels, wheelAngle);
    }
    c.save();
    c.translate(0, bounce);
    if (top == TruckTop.rocket) _rocket(c, time);
    if (top == TruckTop.spikes) _spikes(c, accent);
    if (top == TruckTop.fin) _fin(c, col);
    paintPart(c, Parts.cab, col);
    paintPart(c, Parts.body, col);
    if (pattern != TruckPattern.plain) {
      _paintPattern(c, pattern, col);
      paintTruckTrim(c, col);
    }
    if (top == TruckTop.crown) _crown(c);
    _paintFace(c, face, time);
    c.restore();
  }
}

Paint _f(Color c) => Paint()..color = c;
Paint _s(Color c, double w) => Paint()
  ..color = c
  ..style = PaintingStyle.stroke
  ..strokeWidth = w
  ..strokeJoin = StrokeJoin.round
  ..strokeCap = StrokeCap.round;

Path _poly(List<Offset> pts) => Path()..addPolygon(pts, true);

void _paintPattern(Canvas c, TruckPattern p, Color col) {
  final contrast = col.computeLuminance() > 0.45
      ? const Color(0xFF263238)
      : const Color(0xFFFFFFFF);
  c.save();
  c.clipPath(truckPaintArea());
  switch (p) {
    case TruckPattern.plain:
      break;
    case TruckPattern.rainbow:
      const cols = [
        Color(0xFFF44336), Color(0xFFFF9800), Color(0xFFFFEB3B),
        Color(0xFF4CAF50), Color(0xFF2196F3), Color(0xFF9C27B0),
      ];
      for (var i = 0; i < 14; i++) {
        final x = i * 36.0 - 40;
        c.drawPath(
          _poly([
            Offset(x + 40, 30), Offset(x + 77, 30),
            Offset(x + 7, 170), Offset(x - 30, 170),
          ]),
          _f(cols[i % cols.length]),
        );
      }
    case TruckPattern.lava:
      c.drawRect(const Rect.fromLTRB(0, 30, 420, 170), _f(const Color(0xFF3E2723)));
      final crack = Path()
        ..moveTo(20, 128)
        ..lineTo(62, 116)
        ..lineTo(92, 134)
        ..lineTo(132, 112)
        ..lineTo(176, 140)
        ..lineTo(214, 116)
        ..lineTo(262, 128)
        ..lineTo(300, 112)
        ..lineTo(350, 126)
        ..lineTo(400, 116)
        ..moveTo(92, 134)
        ..lineTo(82, 165)
        ..moveTo(132, 112)
        ..lineTo(146, 98)
        ..moveTo(176, 140)
        ..lineTo(196, 165)
        ..moveTo(214, 116)
        ..lineTo(202, 40)
        ..moveTo(262, 128)
        ..lineTo(292, 88)
        ..lineTo(270, 40)
        ..moveTo(350, 126)
        ..lineTo(384, 150);
      c.drawPath(crack, _s(const Color(0xFFFF3D00), 11));
      c.drawPath(crack, _s(const Color(0xFFFF9100), 7));
      c.drawPath(crack, _s(const Color(0xFFFFEA00), 3));
    case TruckPattern.stripes:
      for (var i = 0; i < 12; i++) {
        final x = i * 38.0 + 10;
        c.drawPath(
          _poly([Offset(x, 30), Offset(x + 16, 30), Offset(x - 8, 128)]),
          _f(contrast),
        );
        c.drawPath(
          _poly([Offset(x + 6, 170), Offset(x + 22, 170), Offset(x + 20, 128)]),
          _f(contrast),
        );
      }
    case TruckPattern.spots:
      final r = math.Random(5);
      for (var i = 0; i < 44; i++) {
        c.drawCircle(
          Offset((i % 11) * 39.0 + r.nextDouble() * 18,
              42 + (i ~/ 11) * 36.0 + r.nextDouble() * 14),
          7 + r.nextDouble() * 5,
          _f(contrast),
        );
      }
    // The flat backup version only hints at the newer 3D skins.
    case TruckPattern.carbon:
    case TruckPattern.camo:
    case TruckPattern.flames:
    case TruckPattern.scales:
    case TruckPattern.rust:
    case TruckPattern.galaxy:
    case TruckPattern.chrome:
    case TruckPattern.gold:
      final (base, dots) = switch (p) {
        TruckPattern.carbon => (const Color(0xFF263238), const Color(0xFF37474F)),
        TruckPattern.camo => (const Color(0xFF7D8B4E), const Color(0xFF3E4A24)),
        TruckPattern.flames => (col, const Color(0xFFFF9100)),
        TruckPattern.scales => (col, shade(col, -0.14)),
        TruckPattern.rust => (col, const Color(0xFF8D4A24)),
        TruckPattern.galaxy => (const Color(0xFF1A124A), const Color(0xFFD252B2)),
        TruckPattern.chrome => (const Color(0xFFCFD8DC), const Color(0xFFFFFFFF)),
        _ => (const Color(0xFFFFB300), const Color(0xFFFFE082)),
      };
      c.drawRect(const Rect.fromLTRB(0, 30, 420, 170), _f(base));
      final r = math.Random(p.index);
      for (var i = 0; i < 60; i++) {
        c.drawCircle(
            Offset(r.nextDouble() * 420, 34 + r.nextDouble() * 130),
            5 + r.nextDouble() * 11,
            _f(dots));
      }
    case TruckPattern.stars:
      final r = math.Random(3);
      for (var i = 0; i < 36; i++) {
        c.drawPath(
          starPath(
              Offset((i % 9) * 48.0 + r.nextDouble() * 20,
                  46 + (i ~/ 9) * 34.0 + r.nextDouble() * 12),
              11),
          _f(contrast == Colors.white ? const Color(0xFFFFEB3B) : contrast),
        );
      }
  }
  c.restore();
}

void _eye(Canvas c, Offset o, double r, Color iris, double time) {
  c.drawCircle(o, r, _f(Colors.white));
  c.drawCircle(o, r, _s(const Color(0xFF212121), 3));
  final look = Offset(math.cos(time * 2.3), math.sin(time * 3.1)) * (r * 0.28);
  c.drawCircle(o + look, r * 0.55, _f(iris));
  c.drawCircle(o + look, r * 0.34, _f(Colors.black));
  c.drawCircle(o + look - Offset(r * 0.14, r * 0.16), r * 0.12, _f(Colors.white));
}

void _paintFace(Canvas c, TruckFace face, double time) {
  switch (face) {
    case TruckFace.none:
      return;
    case TruckFace.shark:
      final mouth = Path()
        ..moveTo(336, 130)
        ..quadraticBezierTo(370, 118, 397, 121)
        ..lineTo(397, 152)
        ..quadraticBezierTo(366, 148, 336, 130)
        ..close();
      c.drawPath(mouth, _f(const Color(0xFFB71C1C)));
      c.save();
      c.clipPath(mouth);
      for (var i = 0; i < 6; i++) {
        final x = 343.0 + i * 10;
        c.drawPath(
          _poly([Offset(x, 114), Offset(x + 10, 114), Offset(x + 5, 135)]),
          _f(Colors.white),
        );
        c.drawPath(
          _poly([Offset(x, 158), Offset(x + 10, 158), Offset(x + 5, 139)]),
          _f(Colors.white),
        );
      }
      c.restore();
      c.drawPath(mouth, _s(const Color(0xFF212121), 3));
      _eye(c, const Offset(324, 108), 13, const Color(0xFFFF6F00), time);
      c.drawLine(const Offset(308, 92), const Offset(341, 101),
          _s(const Color(0xFF212121), 6));
    case TruckFace.googly:
      _eye(c, const Offset(316, 95), 18, const Color(0xFF29B6F6), time);
      _eye(c, const Offset(351, 99), 18, const Color(0xFF29B6F6), time + 1);
      final smile = Path()
        ..moveTo(352, 127)
        ..quadraticBezierTo(372, 154, 394, 127)
        ..close();
      c.drawPath(smile, _f(const Color(0xFFB71C1C)));
      c.drawPath(smile, _s(const Color(0xFF212121), 3));
    case TruckFace.oneEye:
      _eye(c, const Offset(332, 93), 25, const Color(0xFF7CB342), time);
      c.drawLine(const Offset(350, 134), const Offset(395, 134),
          _s(const Color(0xFF212121), 4));
      for (final x in [358.0, 382.0]) {
        final fang =
            _poly([Offset(x - 6, 134), Offset(x + 6, 134), Offset(x, 118)]);
        c.drawPath(fang, _f(Colors.white));
        c.drawPath(fang, _s(const Color(0xFF212121), 2));
      }
  }
}

void _fin(Canvas c, Color col) {
  final p = Path()
    ..moveTo(204, 40)
    ..quadraticBezierTo(206, 6, 192, -12)
    ..quadraticBezierTo(244, -8, 262, 40)
    ..close();
  c.drawPath(p, _f(shade(col, -0.1)));
  c.drawPath(p, _s(shade(col, -0.3), 3));
}

void _spikes(Canvas c, Color accent) {
  void spike(double x, double y, double h) {
    final p = _poly([Offset(x, y), Offset(x + 24, y), Offset(x + 8, y - h)]);
    c.drawPath(p, _f(accent));
    c.drawPath(p, _s(shade(accent, -0.25), 3));
  }

  for (var i = 0; i < 7; i++) {
    spike(28 + i * 24.0, 103, 26);
  }
  for (var i = 0; i < 3; i++) {
    spike(200 + i * 22.0, 40, 30);
  }
}

void _crown(Canvas c) {
  final p = _poly(const [
    Offset(200, 38), Offset(194, -4), Offset(214, 14), Offset(232, -14),
    Offset(250, 14), Offset(270, -4), Offset(264, 38),
  ]);
  c.drawPath(p, _f(const Color(0xFFFFD54F)));
  c.drawPath(p, _s(const Color(0xFFE08E00), 3));
  const gems = [Color(0xFFE53935), Color(0xFF1E88E5), Color(0xFF43A047)];
  for (var i = 0; i < 3; i++) {
    c.drawCircle(Offset(214 + i * 18.0, 27), 5, _f(gems[i]));
  }
}

void _rocket(Canvas c, double time) {
  final k = 0.8 + 0.2 * math.sin(time * 40);
  c.drawPath(
    _poly([const Offset(46, 62), Offset(46 - 46 * k, 77), const Offset(46, 92)]),
    _f(const Color(0xFFFF6D00)),
  );
  c.drawPath(
    _poly([const Offset(46, 68), Offset(46 - 26 * k, 77), const Offset(46, 86)]),
    _f(const Color(0xFFFFEB3B)),
  );
  final body = Path()
    ..moveTo(46, 60)
    ..lineTo(140, 60)
    ..quadraticBezierTo(178, 64, 188, 77)
    ..quadraticBezierTo(178, 90, 140, 94)
    ..lineTo(46, 94)
    ..close();
  c.drawPath(body, _f(const Color(0xFFECEFF1)));
  c.drawPath(
      _poly(const [Offset(46, 60), Offset(80, 60), Offset(38, 38)]),
      _f(const Color(0xFFE53935)));
  c.drawCircle(const Offset(122, 77), 10, _f(const Color(0xFF29B6F6)));
  c.drawCircle(const Offset(122, 77), 10, _s(const Color(0xFF546E7A), 3));
  c.drawPath(body, _s(const Color(0xFF546E7A), 3));
  c.drawRect(const Rect.fromLTRB(70, 92, 78, 104), _f(const Color(0xFF455A64)));
  c.drawRect(const Rect.fromLTRB(140, 92, 148, 104), _f(const Color(0xFF455A64)));
}

/// Silly food in the middle of the tyre.
void _snackWheel(Canvas c, Offset o, TruckWheels w, double angle) {
  if (w == TruckWheels.plain) return;
  c.save();
  c.translate(o.dx, o.dy);
  c.rotate(angle);
  const r = 45.0;
  switch (w) {
    case TruckWheels.plain:
      break;
    case TruckWheels.donut:
      paintDonut(c, Offset.zero, r);
    case TruckWheels.melon:
      c.drawCircle(Offset.zero, r, _f(const Color(0xFF2E7D32)));
      c.drawCircle(Offset.zero, r - 5, _f(const Color(0xFFDCEDC8)));
      c.drawCircle(Offset.zero, r - 9, _f(const Color(0xFFEF5350)));
      for (var i = 0; i < 8; i++) {
        final a = i * math.pi / 4;
        c.drawOval(
          Rect.fromCenter(
              center: Offset(math.cos(a), math.sin(a)) * 22, width: 6, height: 8),
          _f(const Color(0xFF212121)),
        );
      }
    case TruckWheels.pizza:
      c.drawCircle(Offset.zero, r, _f(const Color(0xFFD08A3E)));
      c.drawCircle(Offset.zero, r - 7, _f(const Color(0xFFFFD54F)));
      for (var i = 0; i < 6; i++) {
        final a = i * math.pi / 3 + 0.3;
        c.drawCircle(Offset(math.cos(a), math.sin(a)) * 23, 7.5,
            _f(const Color(0xFFD32F2F)));
        final b = i * math.pi / 3;
        c.drawLine(Offset.zero, Offset(math.cos(b), math.sin(b)) * r,
            _s(const Color(0xFFD08A3E), 2));
      }
  }
  c.restore();
}

void paintDonut(Canvas c, Offset o, double r) {
  c.drawCircle(o, r, _f(const Color(0xFFD9A05B)));
  c.drawCircle(o, r * 0.88, _f(const Color(0xFFF48FB1)));
  for (var i = 0; i < 14; i++) {
    final a = i * math.pi * 2 / 14;
    final q = o + Offset(math.cos(a), math.sin(a)) * (r * (i.isEven ? 0.72 : 0.52));
    c.drawLine(q, q + Offset(math.cos(a * 3), math.sin(a * 3)) * (r * 0.13),
        _s(confettiColors[i % confettiColors.length], r * 0.08));
  }
  c.drawCircle(o, r * 0.3, _f(const Color(0xFFB9783A)));
  c.drawCircle(o, r * 0.22, _f(const Color(0xFF5D4037)));
}

/// Fits a whole truck (with room for toppers) into [size].
class MyTruckPainter extends CustomPainter {
  MyTruckPainter(this.truck,
      {this.hop = 0, this.time = 0, this.shadow = true, this.focus});

  final MyTruck truck;
  final double hop;
  final double time;
  final bool shadow;

  /// Zooms in on one part of the truck.
  final Rect? focus;

  @override
  void paint(Canvas canvas, Size size) {
    final z = focus;
    if (z != null) {
      final k = math.min(size.width / z.width, size.height / z.height);
      canvas.clipRRect(RRect.fromRectAndRadius(
          Offset.zero & size, const Radius.circular(10)));
      canvas.translate(size.width / 2, size.height / 2);
      canvas.scale(k);
      canvas.translate(-z.center.dx, -z.center.dy);
      truck.paint(canvas, time: time);
      return;
    }
    final s = math.min(size.width / kTruckW, size.height / 296);
    canvas.translate((size.width - kTruckW * s) / 2, (size.height - 296 * s) / 2);
    canvas.scale(s);
    canvas.translate(0, 18);
    if (shadow) {
      canvas.drawOval(
        Rect.fromCenter(center: const Offset(210, 270), width: 360, height: 16),
        _f(Colors.black.withOpacity(0.15)),
      );
    }
    canvas.translate(0, -hop / s);
    truck.paint(canvas, time: time);
  }

  @override
  bool shouldRepaint(covariant MyTruckPainter old) => true;
}
