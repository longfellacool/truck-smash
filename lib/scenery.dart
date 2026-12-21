import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Sunny sky, hills and a dirt track. [scroll] moves things sideways for the
/// driving game (far things move slower).
class SceneryPainter extends CustomPainter {
  SceneryPainter({this.scroll = 0, this.time = 0, this.groundFrac = 0.2});

  final double scroll;
  final double time;
  final double groundFrac;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final groundTop = h * (1 - groundFrac);

    final sky = Rect.fromLTWH(0, 0, w, groundTop + 2);
    canvas.drawRect(
      sky,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF29B6F6), Color(0xFFB3E5FC)],
        ).createShader(sky),
    );

    final sun = Offset(w * 0.86, h * 0.17);
    canvas.drawCircle(sun, h * 0.14, Paint()..color = const Color(0x33FFF59D));
    canvas.drawCircle(sun, h * 0.085, Paint()..color = const Color(0xFFFFEE58));

    final span = w + 300;
    for (var i = 0; i < 4; i++) {
      var x = (i * span / 4 + time * 12 - scroll * 0.08) % span;
      if (x < 0) x += span;
      _cloud(canvas, Offset(x - 150, h * (0.11 + 0.1 * (i % 2))), h * 0.05);
    }

    _hills(canvas, size, groundTop, scroll * 0.2, h * 0.17,
        const Color(0xFFA5D6A7), 0.0045);
    _hills(canvas, size, groundTop, scroll * 0.45, h * 0.09,
        const Color(0xFF66BB6A), 0.008);

    canvas.drawRect(Rect.fromLTWH(0, groundTop, w, h - groundTop),
        Paint()..color = const Color(0xFF8D6E63));
    canvas.drawRect(Rect.fromLTWH(0, groundTop, w, h * 0.022),
        Paint()..color = const Color(0xFF6D4C41));

    final pebble = Paint()..color = const Color(0xFF795548);
    const spacing = 46.0;
    final first = (scroll / spacing).floor() - 1;
    final count = (w / spacing).ceil() + 3;
    for (var i = first; i < first + count; i++) {
      final r = _hash(i);
      final x = i * spacing - scroll + r * 20;
      final y = groundTop + h * 0.045 + r * (h - groundTop - h * 0.07);
      canvas.drawOval(
        Rect.fromCenter(center: Offset(x, y), width: 9 + r * 9, height: 5 + r * 3),
        pebble,
      );
    }
  }

  static double _hash(int i) {
    final v = math.sin(i * 127.1 + 311.7) * 43758.5453;
    return v - v.floorToDouble();
  }

  void _cloud(Canvas c, Offset o, double r) {
    final p = Paint()..color = Colors.white.withOpacity(0.92);
    c.drawCircle(o, r, p);
    c.drawCircle(o + Offset(r * 1.1, r * 0.25), r * 0.8, p);
    c.drawCircle(o + Offset(-r * 1.05, r * 0.3), r * 0.7, p);
    c.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTRB(o.dx - r * 1.7, o.dy + r * 0.1, o.dx + r * 1.8, o.dy + r * 0.9),
        Radius.circular(r * 0.4),
      ),
      p,
    );
  }

  void _hills(Canvas c, Size s, double base, double off, double amp,
      Color color, double freq) {
    final p = Path()..moveTo(0, base + 2);
    for (double x = 0; x <= s.width + 10; x += 10) {
      final wx = x + off;
      final y = base -
          amp * (0.6 + 0.4 * math.sin(wx * freq) * math.cos(wx * freq * 0.37 + 1.3));
      p.lineTo(x, y);
    }
    p
      ..lineTo(s.width + 10, base + 2)
      ..close();
    c.drawPath(p, Paint()..color = color);
  }

  @override
  bool shouldRepaint(covariant SceneryPainter old) =>
      old.scroll != scroll || old.time != time || old.groundFrac != groundFrac;
}
