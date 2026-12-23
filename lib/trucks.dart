import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Every truck is drawn in this coordinate box, then scaled to the screen.
const double kTruckW = 420;
const double kTruckH = 280;

/// Point between the two tyres where they touch the ground.
const Offset kTruckGroundPoint = Offset(210, 270);

enum PartKind {
  chassis,
  wheel,
  body,
  bodyFull,
  cab,
  exhaust,
  lights,
  rollbar,
  spoiler,
  flames,
}

class PartSpec {
  const PartSpec(this.id, this.kind, this.rect, this.layer);

  final String id;
  final PartKind kind;
  final Rect rect;
  final int layer;

  Offset get center => rect.center;

  /// Long parts get a whole row in the parts tray.
  bool get isWide =>
      kind == PartKind.body ||
      kind == PartKind.bodyFull ||
      kind == PartKind.chassis;

  bool get paintable =>
      kind == PartKind.body ||
      kind == PartKind.bodyFull ||
      kind == PartKind.cab ||
      kind == PartKind.wheel ||
      kind == PartKind.rollbar ||
      kind == PartKind.spoiler ||
      kind == PartKind.chassis;

  /// Whether a tap at [p] (truck coordinates) lands on this part.
  bool hit(Offset p) {
    switch (kind) {
      case PartKind.wheel:
        return (p - rect.center).distance <= rect.width / 2 + 6;
      case PartKind.body:
        return Rect.fromLTRB(rect.left, 100, rect.right, rect.bottom + 4)
            .contains(p);
      default:
        return rect.inflate(8).contains(p);
    }
  }
}

class Parts {
  static const wheelBack =
      PartSpec('wheelBack', PartKind.wheel, Rect.fromLTRB(41, 142, 169, 270), 1);
  static const wheelFront = PartSpec(
      'wheelFront', PartKind.wheel, Rect.fromLTRB(251, 142, 379, 270), 1);
  static const chassis =
      PartSpec('chassis', PartKind.chassis, Rect.fromLTRB(70, 146, 350, 196), 0);
  static const body =
      PartSpec('body', PartKind.body, Rect.fromLTRB(16, 98, 404, 164), 4);
  static const bodyFull = PartSpec(
      'bodyFull', PartKind.bodyFull, Rect.fromLTRB(16, 34, 404, 164), 4);
  static const cab =
      PartSpec('cab', PartKind.cab, Rect.fromLTRB(196, 34, 302, 104), 3);
  static const exhaust =
      PartSpec('exhaust', PartKind.exhaust, Rect.fromLTRB(166, 8, 192, 102), 2);
  static const lights =
      PartSpec('lights', PartKind.lights, Rect.fromLTRB(206, 11, 290, 36), 5);
  static const rollbar =
      PartSpec('rollbar', PartKind.rollbar, Rect.fromLTRB(84, 42, 162, 104), 2);
  static const spoiler =
      PartSpec('spoiler', PartKind.spoiler, Rect.fromLTRB(16, 54, 80, 102), 5);
  static const flames =
      PartSpec('flames', PartKind.flames, Rect.fromLTRB(262, 104, 396, 154), 6);
}

class TruckLevel {
  const TruckLevel({
    required this.name,
    required this.color,
    required this.accent,
    required this.parts,
  });

  final String name;
  final Color color;
  final Color accent;
  final List<PartSpec> parts;
}

const List<TruckLevel> truckLevels = [
  TruckLevel(
    name: 'Red Rocket',
    color: Color(0xFFE53935),
    accent: Color(0xFFFFC107),
    parts: [Parts.bodyFull, Parts.wheelBack, Parts.wheelFront],
  ),
  TruckLevel(
    name: 'Blue Thunder',
    color: Color(0xFF1E88E5),
    accent: Color(0xFFFFEB3B),
    parts: [Parts.body, Parts.cab, Parts.wheelBack, Parts.wheelFront],
  ),
  TruckLevel(
    name: 'Green Gator',
    color: Color(0xFF43A047),
    accent: Color(0xFFFF7043),
    parts: [
      Parts.chassis,
      Parts.body,
      Parts.cab,
      Parts.wheelBack,
      Parts.wheelFront,
    ],
  ),
  TruckLevel(
    name: 'Yellow Bolt',
    color: Color(0xFFFDD835),
    accent: Color(0xFF3949AB),
    parts: [
      Parts.chassis,
      Parts.body,
      Parts.cab,
      Parts.wheelBack,
      Parts.wheelFront,
      Parts.lights,
    ],
  ),
  TruckLevel(
    name: 'Purple Crusher',
    color: Color(0xFF8E24AA),
    accent: Color(0xFF00E676),
    parts: [
      Parts.chassis,
      Parts.body,
      Parts.cab,
      Parts.wheelBack,
      Parts.wheelFront,
      Parts.exhaust,
      Parts.rollbar,
    ],
  ),
  TruckLevel(
    name: 'Midnight Blaze',
    color: Color(0xFF263238),
    accent: Color(0xFFFF6D00),
    parts: [
      Parts.chassis,
      Parts.body,
      Parts.cab,
      Parts.wheelBack,
      Parts.wheelFront,
      Parts.exhaust,
      Parts.spoiler,
      Parts.flames,
    ],
  ),
];

/// Two parts fit the same spot when they are the same kind (both tyres fit
/// either wheel spot).
bool partsCompatible(PartSpec piece, PartSpec target) => piece.kind == target.kind;

Color defaultPartColor(TruckLevel level, PartSpec p) {
  switch (p.kind) {
    case PartKind.body:
    case PartKind.bodyFull:
    case PartKind.cab:
      return level.color;
    case PartKind.wheel:
      return const Color(0xFFCFD8DC);
    case PartKind.chassis:
    case PartKind.rollbar:
    case PartKind.spoiler:
      return level.accent;
    default:
      return Colors.grey;
  }
}

/// Lighter (positive) or darker (negative) version of a colour.
Color shade(Color c, double amount) {
  final hsl = HSLColor.fromColor(c);
  return hsl.withLightness((hsl.lightness + amount).clamp(0.0, 1.0)).toColor();
}

Paint _fill(Color c) => Paint()
  ..color = c
  ..isAntiAlias = true;

Paint _stroke(Color c, double w) => Paint()
  ..color = c
  ..style = PaintingStyle.stroke
  ..strokeWidth = w
  ..strokeJoin = StrokeJoin.round
  ..strokeCap = StrokeCap.round
  ..isAntiAlias = true;

Color _outline(Color c) {
  final l = HSLColor.fromColor(c).lightness;
  return l < 0.25 ? Colors.black : shade(c, -0.28);
}

/// Draws one part in truck coordinates.
void paintPart(Canvas c, PartSpec p, Color color, {double wheelAngle = 0}) {
  switch (p.kind) {
    case PartKind.wheel:
      _wheel(c, p.rect.center, p.rect.width / 2, color, wheelAngle);
    case PartKind.chassis:
      _chassis(c, color);
    case PartKind.body:
      _body(c, color);
    case PartKind.bodyFull:
      _cab(c, color);
      _body(c, color);
    case PartKind.cab:
      _cab(c, color);
    case PartKind.exhaust:
      _exhaust(c);
    case PartKind.lights:
      _lights(c);
    case PartKind.rollbar:
      _rollbar(c, color);
    case PartKind.spoiler:
      _spoiler(c, color);
    case PartKind.flames:
      _flames(c);
  }
}

/// Draws a finished truck in truck coordinates.
void paintTruck(
  Canvas c,
  TruckLevel level,
  Map<String, Color> colors, {
  double wheelAngle = 0,
  double bounce = 0,
}) {
  final parts = [...level.parts]..sort((a, b) => a.layer.compareTo(b.layer));
  for (final p in parts) {
    final col = colors[p.id] ?? defaultPartColor(level, p);
    if (p.kind == PartKind.wheel) {
      paintPart(c, p, col, wheelAngle: wheelAngle);
    } else {
      c.save();
      c.translate(0, bounce);
      paintPart(c, p, col);
      c.restore();
    }
  }
}

void _wheel(Canvas c, Offset o, double r, Color rim, double angle) {
  c.save();
  c.translate(o.dx, o.dy);
  c.rotate(angle);
  final knob = _fill(const Color(0xFF1C1C1C));
  for (var i = 0; i < 16; i++) {
    c.save();
    c.rotate(i * math.pi * 2 / 16);
    c.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: Offset(0, -(r - 7)), width: 17, height: 14),
        const Radius.circular(4),
      ),
      knob,
    );
    c.restore();
  }
  c.drawCircle(Offset.zero, r - 6, _fill(const Color(0xFF2E2E2E)));
  c.drawCircle(Offset.zero, r - 15, _stroke(const Color(0xFF222222), 3));
  c.drawCircle(Offset.zero, r * 0.52, _fill(rim));
  c.drawCircle(Offset.zero, r * 0.52, _stroke(_outline(rim), 3));
  c.drawCircle(Offset.zero, r * 0.40, _fill(shade(rim, -0.18)));
  final spoke = _fill(shade(rim, 0.08));
  for (var i = 0; i < 5; i++) {
    c.save();
    c.rotate(i * math.pi * 2 / 5);
    c.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(-4.5, -r * 0.46, 9, r * 0.46),
        const Radius.circular(4),
      ),
      spoke,
    );
    c.restore();
  }
  c.drawCircle(Offset.zero, r * 0.15, _fill(const Color(0xFF455A64)));
  final lug = _fill(const Color(0xFFECEFF1));
  for (var i = 0; i < 5; i++) {
    final a = i * math.pi * 2 / 5 + math.pi / 5;
    c.drawCircle(Offset(math.cos(a), math.sin(a)) * (r * 0.25), 3, lug);
  }
  c.restore();
  // Shine stays still while the tyre turns.
  c.drawArc(
    Rect.fromCircle(center: o, radius: r - 11),
    math.pi * 1.1,
    math.pi * 0.45,
    false,
    _stroke(Colors.white.withOpacity(0.16), 5),
  );
}

void _chassis(Canvas c, Color accent) {
  for (final x in [105.0, 315.0]) {
    c.drawRRect(RRect.fromLTRBR(x - 9, 160, x + 9, 206, const Radius.circular(5)),
        _fill(const Color(0xFF546E7A)));
    final spring = Path()..moveTo(x - 14, 150);
    for (var i = 0; i < 6; i++) {
      spring.lineTo(i.isEven ? x + 14 : x - 14, 154 + i * 8.0);
    }
    c.drawPath(spring, _stroke(_outline(accent), 9));
    c.drawPath(spring, _stroke(accent, 6));
  }
  c.drawRRect(RRect.fromLTRBR(120, 178, 300, 187, const Radius.circular(4)),
      _fill(const Color(0xFF78909C)));
  final rail = RRect.fromLTRBR(72, 156, 348, 175, const Radius.circular(8));
  c.drawRRect(rail, _fill(const Color(0xFF37474F)));
  c.drawRRect(rail, _stroke(Colors.black.withOpacity(0.4), 2));
  for (var i = 0; i < 7; i++) {
    c.drawCircle(Offset(92 + i * 39.0, 165.5), 3, _fill(const Color(0xFF90A4AE)));
  }
}

Path _bodyPath() {
  return Path()
    ..moveTo(30, 100)
    ..lineTo(300, 100)
    ..quadraticBezierTo(300, 104, 306, 106)
    ..lineTo(378, 114)
    ..quadraticBezierTo(396, 118, 396, 134)
    ..lineTo(396, 152)
    ..quadraticBezierTo(396, 162, 386, 162)
    ..lineTo(372, 162)
    ..arcToPoint(const Offset(258, 162),
        radius: const Radius.circular(72), clockwise: false)
    ..lineTo(162, 162)
    ..arcToPoint(const Offset(48, 162),
        radius: const Radius.circular(72), clockwise: false)
    ..lineTo(34, 162)
    ..quadraticBezierTo(24, 162, 24, 152)
    ..lineTo(24, 106)
    ..quadraticBezierTo(24, 100, 30, 100)
    ..close();
}

/// Everything a pattern may cover: body and cab, but not the window.
Path truckPaintArea() {
  final window = Path()
    ..moveTo(210, 48)
    ..lineTo(263, 48)
    ..lineTo(281, 90)
    ..lineTo(210, 90)
    ..close();
  final cab = Path.combine(PathOperation.difference, _cabPath(), window);
  return Path.combine(PathOperation.union, _bodyPath(), cab);
}

/// Redraws lights, bumpers and outlines on top of a pattern.
void paintTruckTrim(Canvas c, Color color) {
  final dark = _outline(color);
  c.drawPath(_cabPath(), _stroke(dark, 3));
  _bodyTrim(c, dark);
}

void _body(Canvas c, Color color) {
  final path = _bodyPath();
  final dark = _outline(color);
  c.drawPath(path, _fill(color));
  c.save();
  c.clipPath(path);
  c.drawRect(const Rect.fromLTRB(0, 143, 420, 170), _fill(shade(color, -0.12)));
  c.drawRect(const Rect.fromLTRB(0, 113, 420, 120), _fill(shade(color, 0.18)));
  c.drawRect(const Rect.fromLTRB(0, 98, 420, 104),
      _fill(Colors.white.withOpacity(0.22)));
  c.restore();
  _bodyTrim(c, dark);
}

void _bodyTrim(Canvas c, Color dark) {
  c.drawLine(const Offset(36, 107), const Offset(186, 107), _stroke(dark, 2.5));
  c.drawLine(const Offset(206, 104), const Offset(206, 150),
      _stroke(dark.withOpacity(0.7), 2));
  c.drawRRect(RRect.fromLTRBR(214, 124, 234, 130, const Radius.circular(3)),
      _fill(dark));
  c.drawRRect(RRect.fromLTRBR(380, 121, 394, 133, const Radius.circular(4)),
      _fill(const Color(0xFFFFF59D)));
  c.drawRRect(RRect.fromLTRBR(25, 108, 33, 124, const Radius.circular(3)),
      _fill(const Color(0xFFE53935)));
  final chrome = _fill(const Color(0xFFB0BEC5));
  c.drawRRect(
      RRect.fromLTRBR(372, 150, 404, 163, const Radius.circular(5)), chrome);
  c.drawRRect(
      RRect.fromLTRBR(16, 150, 44, 163, const Radius.circular(5)), chrome);
  c.drawPath(_bodyPath(), _stroke(dark, 3));
}

Path _cabPath() => Path()
  ..moveTo(198, 104)
  ..lineTo(198, 50)
  ..quadraticBezierTo(198, 36, 212, 36)
  ..lineTo(262, 36)
  ..quadraticBezierTo(270, 36, 274, 44)
  ..lineTo(300, 104)
  ..close();

void _cab(Canvas c, Color color) {
  final path = _cabPath();
  final dark = _outline(color);
  c.drawPath(path, _fill(color));
  c.save();
  c.clipPath(path);
  c.drawRect(const Rect.fromLTRB(190, 36, 310, 42),
      _fill(Colors.white.withOpacity(0.22)));
  c.restore();
  final window = Path()
    ..moveTo(210, 48)
    ..lineTo(263, 48)
    ..lineTo(281, 90)
    ..lineTo(210, 90)
    ..close();
  c.drawPath(window, _fill(const Color(0xFF81D4FA)));
  c.save();
  c.clipPath(window);
  final shine = Path()
    ..moveTo(226, 48)
    ..lineTo(244, 48)
    ..lineTo(226, 90)
    ..lineTo(208, 90)
    ..close();
  c.drawPath(shine, _fill(Colors.white.withOpacity(0.5)));
  c.restore();
  c.drawPath(window, _stroke(dark, 3));
  c.drawPath(path, _stroke(dark, 3));
}

void _exhaust(Canvas c) {
  const pipe = Rect.fromLTRB(171, 22, 187, 102);
  c.drawRRect(
    RRect.fromRectAndRadius(pipe, const Radius.circular(5)),
    Paint()
      ..shader = const LinearGradient(colors: [
        Color(0xFF90A4AE),
        Color(0xFFF5F5F5),
        Color(0xFF78909C),
      ]).createShader(pipe),
  );
  for (final y in [52.0, 78.0]) {
    c.drawRect(Rect.fromLTRB(169, y, 189, y + 5), _fill(const Color(0xFF607D8B)));
  }
  c.drawRRect(RRect.fromLTRBR(166, 10, 192, 26, const Radius.circular(5)),
      _fill(const Color(0xFF546E7A)));
  c.drawOval(const Rect.fromLTRB(169, 8, 189, 16), _fill(const Color(0xFF263238)));
}

void _lights(Canvas c) {
  c.drawRRect(RRect.fromLTRBR(208, 26, 288, 36, const Radius.circular(4)),
      _fill(const Color(0xFF263238)));
  for (var i = 0; i < 4; i++) {
    final o = Offset(217 + i * 21.0, 20);
    c.drawCircle(o, 8.5, _fill(const Color(0xFF37474F)));
    c.drawCircle(o, 6.5, _fill(const Color(0xFFFFEB3B)));
    c.drawCircle(o + const Offset(-2, -2), 2.2, _fill(Colors.white.withOpacity(0.9)));
  }
}

void _rollbar(Canvas c, Color color) {
  final dark = _outline(color);
  final p = Path()
    ..moveTo(92, 104)
    ..lineTo(92, 66)
    ..quadraticBezierTo(92, 56, 102, 56)
    ..lineTo(144, 56)
    ..quadraticBezierTo(154, 56, 154, 66)
    ..lineTo(154, 104);
  c.drawPath(p, _stroke(dark, 12));
  c.drawPath(p, _stroke(color, 8));
  c.drawLine(const Offset(92, 80), const Offset(154, 80), _stroke(dark, 7));
  c.drawLine(const Offset(92, 80), const Offset(154, 80), _stroke(color, 4));
  for (final x in [108.0, 138.0]) {
    c.drawCircle(Offset(x, 50), 7, _fill(const Color(0xFF37474F)));
    c.drawCircle(Offset(x, 50), 5, _fill(const Color(0xFFFFF176)));
  }
}

void _spoiler(Canvas c, Color color) {
  for (final x in [36.0, 58.0]) {
    c.drawRRect(RRect.fromLTRBR(x, 66, x + 7, 102, const Radius.circular(3)),
        _fill(const Color(0xFF37474F)));
  }
  final wing = Path()
    ..moveTo(16, 62)
    ..quadraticBezierTo(48, 52, 80, 58)
    ..lineTo(80, 68)
    ..quadraticBezierTo(48, 64, 16, 72)
    ..close();
  c.drawPath(wing, _fill(color));
  c.drawPath(wing, _stroke(_outline(color), 2.5));
}

Path _flamePath() => Path()
  ..moveTo(396, 112)
  ..quadraticBezierTo(334, 102, 296, 110)
  ..quadraticBezierTo(330, 116, 340, 121)
  ..quadraticBezierTo(300, 118, 264, 128)
  ..quadraticBezierTo(318, 130, 336, 135)
  ..quadraticBezierTo(306, 139, 284, 151)
  ..quadraticBezierTo(340, 146, 396, 153)
  ..close();

void _flames(Canvas c) {
  final p = _flamePath();
  c.save();
  c.clipPath(_bodyPath());
  c.drawPath(p, _fill(const Color(0xFFFF6D00)));
  c.save();
  c.translate(396, 132);
  c.scale(0.62, 0.7);
  c.translate(-396, -132);
  c.drawPath(p, _fill(const Color(0xFFFFD600)));
  c.restore();
  c.drawPath(p, _stroke(const Color(0xFFBF360C), 2));
  c.restore();
}
