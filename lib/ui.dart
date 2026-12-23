import 'dart:math' as math;
import 'dart:ui' show FontVariation;

import 'package:flutter/material.dart';

import 'trucks.dart';

TextStyle fredoka(
  double size, {
  Color color = Colors.white,
  double weight = 700,
  Paint? foreground,
  List<Shadow>? shadows,
}) {
  return TextStyle(
    fontFamily: 'Fredoka',
    fontSize: size,
    color: foreground == null ? color : null,
    foreground: foreground,
    fontVariations: [FontVariation('wght', weight)],
    height: 1.1,
    shadows: shadows,
  );
}

/// Chunky cartoon text with a dark outline.
class OutlinedText extends StatelessWidget {
  const OutlinedText(
    this.text, {
    super.key,
    required this.size,
    this.fill = Colors.white,
    this.stroke = const Color(0xFF3E2723),
  });

  final String text;
  final double size;
  final Color fill;
  final Color stroke;

  @override
  Widget build(BuildContext context) {
    final outline = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = size * 0.2
      ..strokeJoin = StrokeJoin.round
      ..color = stroke;
    return Stack(
      children: [
        Text(text,
            textAlign: TextAlign.center,
            style: fredoka(size, foreground: outline)),
        Text(text,
            textAlign: TextAlign.center, style: fredoka(size, color: fill)),
      ],
    );
  }
}

/// Big round button that squishes when pressed. [onDown]/[onUp] make it
/// work as a hold-down pedal.
class BigButton extends StatefulWidget {
  const BigButton({
    super.key,
    required this.size,
    required this.color,
    this.icon,
    this.label,
    this.onTap,
    this.onDown,
    this.onUp,
  });

  final double size;
  final Color color;
  final IconData? icon;
  final String? label;
  final VoidCallback? onTap;
  final VoidCallback? onDown;
  final VoidCallback? onUp;

  @override
  State<BigButton> createState() => _BigButtonState();
}

class _BigButtonState extends State<BigButton> {
  bool _down = false;

  void _set(bool down) {
    // The button can vanish while a finger is still holding it.
    if (mounted && _down != down) setState(() => _down = down);
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size;
    final c = widget.color;
    return Listener(
      onPointerDown: (_) {
        _set(true);
        widget.onDown?.call();
      },
      onPointerUp: (_) {
        _set(false);
        widget.onUp?.call();
        widget.onTap?.call();
      },
      onPointerCancel: (_) {
        _set(false);
        widget.onUp?.call();
      },
      child: AnimatedScale(
        scale: _down ? 0.88 : 1,
        duration: const Duration(milliseconds: 90),
        child: Container(
          width: s,
          height: s,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              center: const Alignment(-0.3, -0.4),
              colors: [shade(c, 0.15), c, shade(c, -0.15)],
            ),
            border: Border.all(color: Colors.white, width: s * 0.06),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.3),
                offset: Offset(0, _down ? 2 : s * 0.07),
                blurRadius: s * 0.08,
              ),
            ],
          ),
          child: widget.label != null
              ? Text(
                  widget.label!,
                  style: fredoka(s * 0.3, shadows: [
                    Shadow(
                        color: Colors.black.withOpacity(0.35),
                        offset: const Offset(0, 2),
                        blurRadius: 2),
                  ]),
                )
              : Icon(widget.icon, color: Colors.white, size: s * 0.52),
        ),
      ),
    );
  }
}

/// The four steps: build, bolt, paint, smash.
class StageBar extends StatelessWidget {
  const StageBar({super.key, required this.current});

  final int current;

  static const _icons = [
    Icons.extension_rounded,
    Icons.build_rounded,
    Icons.format_paint_rounded,
    Icons.local_fire_department_rounded,
  ];
  static const _colors = [
    Color(0xFF42A5F5),
    Color(0xFFFFA726),
    Color(0xFFEC407A),
    Color(0xFFEF5350),
  ];

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withOpacity(0.55),
        borderRadius: BorderRadius.circular(40),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < 4; i++) ...[
            if (i > 0)
              Container(
                width: 18,
                height: 4,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                decoration: BoxDecoration(
                  color: i <= current ? const Color(0xFF66BB6A) : Colors.black12,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            AnimatedContainer(
              duration: const Duration(milliseconds: 300),
              width: i == current ? 46 : 34,
              height: i == current ? 46 : 34,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: i < current
                    ? const Color(0xFF66BB6A)
                    : (i == current ? _colors[i] : Colors.white),
                border: Border.all(color: Colors.white, width: 3),
                boxShadow: const [
                  BoxShadow(color: Colors.black26, blurRadius: 3, offset: Offset(0, 2)),
                ],
              ),
              child: Icon(
                i < current ? Icons.check_rounded : _icons[i],
                color: i <= current ? Colors.white : Colors.black26,
                size: i == current ? 28 : 20,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

Path starPath(Offset c, double r) {
  final p = Path();
  for (var i = 0; i < 10; i++) {
    final rr = i.isEven ? r : r * 0.45;
    final a = -math.pi / 2 + i * math.pi / 5;
    final pt = c + Offset(math.cos(a), math.sin(a)) * rr;
    if (i == 0) {
      p.moveTo(pt.dx, pt.dy);
    } else {
      p.lineTo(pt.dx, pt.dy);
    }
  }
  return p..close();
}

/// Simple confetti / spark / dust particle.
class Particle {
  Particle({
    required this.p,
    required this.v,
    required this.color,
    required this.life,
    required this.size,
    this.star = false,
    this.gravity = 600,
    this.grow = 0,
  }) : maxLife = life;

  Offset p;
  Offset v;
  final Color color;
  double life;
  final double maxLife;
  final double size;
  final bool star;
  final double gravity;
  final double grow;

  bool step(double dt) {
    p += v * dt;
    v = Offset(v.dx * (1 - dt * 1.5), v.dy + gravity * dt);
    life -= dt;
    return life > 0;
  }

  void paint(Canvas c, {Offset shift = Offset.zero}) {
    final k = (life / maxLife).clamp(0.0, 1.0);
    final paint = Paint()..color = color.withOpacity(k);
    final s = size * (1 + grow * (1 - k));
    if (star) {
      c.drawPath(starPath(p - shift, s), paint);
    } else {
      c.drawCircle(p - shift, s, paint);
    }
  }
}

const confettiColors = [
  Color(0xFFFF5252),
  Color(0xFFFFD740),
  Color(0xFF69F0AE),
  Color(0xFF40C4FF),
  Color(0xFFE040FB),
  Color(0xFFFF6E40),
];

/// A painter that just calls a function every frame.
class PaintWith extends CustomPainter {
  PaintWith(this.draw);

  final void Function(Canvas c, Size size) draw;

  @override
  void paint(Canvas canvas, Size size) => draw(canvas, size);

  @override
  bool shouldRepaint(covariant PaintWith old) => true;
}

/// The helping hand that points at what to touch next.
class HintHand extends StatelessWidget {
  const HintHand(this.at, {super.key});

  final Offset at;

  @override
  Widget build(BuildContext context) {
    return Positioned(
      left: at.dx - 26,
      top: at.dy - 4,
      child: const IgnorePointer(
        child: Icon(
          Icons.touch_app_rounded,
          size: 64,
          color: Colors.white,
          shadows: [Shadow(color: Colors.black54, blurRadius: 6)],
        ),
      ),
    );
  }
}
