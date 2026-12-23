import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'my_truck.dart';
import 'sfx.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';

/// One splat of mud, in truck coordinates.
class MudSpot {
  MudSpot(this.at, this.r, this.seed);

  factory MudSpot.random(math.Random r) {
    // Pick a place on the body, the cab or a tyre.
    final k = r.nextInt(10);
    final at = k < 5
        ? Offset(35 + r.nextDouble() * 350, 106 + r.nextDouble() * 42)
        : k < 7
            ? Offset(206 + r.nextDouble() * 72, 46 + r.nextDouble() * 46)
            : (k.isEven ? Parts.wheelBack : Parts.wheelFront).center +
                Offset(r.nextDouble() * 80 - 40, r.nextDouble() * 80 - 40);
    return MudSpot(at, 15 + r.nextDouble() * 11, r.nextInt(9999));
  }

  final Offset at;
  final double r;
  final int seed;
  double dirt = 1;
  double soap = 0;

  void paintMud(Canvas c) {
    if (dirt <= 0) return;
    final rnd = math.Random(seed);
    final dark = Paint()..color = const Color(0xFF5D4037).withOpacity(dirt);
    c.drawCircle(at, r, dark);
    for (var i = 0; i < 6; i++) {
      final a = i * math.pi / 3 + rnd.nextDouble();
      c.drawCircle(at + Offset(math.cos(a), math.sin(a)) * r * (0.8 + rnd.nextDouble() * 0.6),
          r * (0.25 + rnd.nextDouble() * 0.3), dark);
    }
    c.drawCircle(at - Offset(r * 0.25, r * 0.3), r * 0.4,
        Paint()..color = const Color(0xFF795548).withOpacity(dirt));
  }

  void paintFoam(Canvas c, double time) {
    if (soap <= 0.02) return;
    final rnd = math.Random(seed);
    for (var i = 0; i < 6; i++) {
      final a = i * math.pi / 3 + rnd.nextDouble();
      final o = at +
          Offset(math.cos(a), math.sin(a)) * r * (0.45 + rnd.nextDouble() * 0.6);
      final rr = r * (0.5 + rnd.nextDouble() * 0.35) * soap *
          (1 + 0.06 * math.sin(time * 4 + i));
      c.drawCircle(o, rr, Paint()..color = Colors.white.withOpacity(0.93));
      c.drawCircle(
          o,
          rr,
          Paint()
            ..color = const Color(0xFFB3E5FC)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2);
    }
  }
}

/// A truck with mud that only sticks to the truck itself.
void paintMuddyTruck(Canvas c, List<MudSpot> mud, void Function(Canvas c) truck) {
  if (mud.isEmpty) {
    truck(c);
    return;
  }
  c.saveLayer(const Rect.fromLTRB(-20, -40, 440, 300), Paint());
  truck(c);
  c.saveLayer(const Rect.fromLTRB(-20, -40, 440, 300),
      Paint()..blendMode = BlendMode.srcATop);
  for (final m in mud) {
    m.paintMud(c);
  }
  c.restore();
  c.restore();
}

enum _Step { arrive, soap, rinse, clean }

/// Scrub the mud into bubbles, then hose it off.
class WashScreen extends StatefulWidget {
  const WashScreen({super.key, required this.truck, this.next});

  final TruckPaint truck;
  final WidgetBuilder? next;

  @override
  State<WashScreen> createState() => _WashScreenState();
}

class _WashScreenState extends State<WashScreen>
    with SingleTickerProviderStateMixin {
  final math.Random _rnd = math.Random();
  final List<MudSpot> _mud = [];
  final List<Particle> _particles = [];
  late final Ticker _ticker;
  double _last = 0;
  double _t = 0;
  double _stepT = 0;
  double _idle = 0;
  double _soundT = 0;
  _Step _step = _Step.arrive;
  Offset? _finger;
  Size _size = Size.zero;
  double _s = 1;
  Offset _origin = Offset.zero;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _reset();
    _ticker = createTicker(_tick)..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    Voice.stop();
    super.dispose();
  }

  void _reset() {
    _mud
      ..clear()
      ..addAll([for (var i = 0; i < 30; i++) MudSpot.random(_rnd)]);
    _step = _Step.arrive;
    _stepT = 0;
    _idle = 0;
    _finger = null;
    Sfx.play('rev', volume: 0.6);
    Voice.say('Uh oh! So much mud! Scrub scrub scrub!');
  }

  double get _slide => _step == _Step.arrive
      ? -_size.width * math.pow(1 - (_stepT / 1.3).clamp(0.0, 1.0), 2).toDouble()
      : 0;

  void _go(_Step s) {
    _step = s;
    _stepT = 0;
    _idle = 0;
  }

  void _tick(Duration elapsed) {
    final now = elapsed.inMicroseconds / 1e6;
    final dt = (now - _last).clamp(0.0, 0.05).toDouble();
    _last = now;
    _t += dt;
    _stepT += dt;
    _idle += dt;
    _soundT -= dt;
    if (_step == _Step.arrive && _stepT > 1.4) _go(_Step.soap);
    final f = _finger;
    if (f != null && _step == _Step.rinse) {
      _scrub(f, dt * 5);
      for (var i = 0; i < 2; i++) {
        _particles.add(Particle(
          p: f + Offset(_rnd.nextDouble() * 30 - 15, 0),
          v: Offset(_rnd.nextDouble() * 160 - 80, 60 + _rnd.nextDouble() * 160),
          color: const Color(0xFF4FC3F7),
          life: 0.5,
          size: 4 + _rnd.nextDouble() * 5,
        ));
      }
      if (_soundT <= 0) {
        _soundT = 0.34;
        Sfx.play('spray', volume: 0.5);
      }
    }
    if (_step == _Step.clean && _stepT < 2.5 && _rnd.nextDouble() < 0.25) {
      _particles.add(Particle(
        p: _origin +
            Offset(30 + _rnd.nextDouble() * 360, 40 + _rnd.nextDouble() * 200) * _s,
        v: const Offset(0, -20),
        color: const Color(0xFFFFF59D),
        life: 0.7,
        size: 10 + _rnd.nextDouble() * 10,
        star: true,
        gravity: 0,
      ));
    }
    _particles.removeWhere((p) => !p.step(dt));
    setState(() {});
  }

  void _scrub(Offset pos, double amount) {
    if (_step != _Step.soap && _step != _Step.rinse) return;
    final p = (pos - _origin) / _s;
    // A wide reach, so little hands don't have to be exact.
    for (final m in _mud) {
      if ((m.at - p).distance > 58 + m.r) continue;
      if (_step == _Step.soap) {
        m.soap = math.min(1, m.soap + amount);
        m.dirt = 1 - m.soap * 0.9;
      } else {
        m.soap = math.max(0, m.soap - amount);
        m.dirt = math.min(m.dirt, m.soap * 0.1);
      }
    }
    final left = _mud
        .where((m) => _step == _Step.soap ? m.soap < 0.95 : m.soap > 0.05)
        .length;
    // The last few finish themselves: nobody hunts for a tiny speck.
    if (left > 2) return;
    if (_step == _Step.soap) {
      for (final m in _mud) {
        m
          ..soap = 1
          ..dirt = 0.1;
      }
      _go(_Step.rinse);
      Sfx.play('ding');
      Voice.say('Bubbles! Now spray it with water!');
    } else {
      _mud.clear();
      _go(_Step.clean);
      Sfx.play('yay');
      HapticFeedback.mediumImpact();
      Voice.say('Wow! So shiny! Great job, $kPlayerName!');
    }
  }

  void _touch(Offset pos, double moved) {
    _idle = 0;
    _finger = pos;
    if (_step != _Step.soap) return;
    _scrub(pos, 0.05 + moved * 0.012);
    if (_soundT <= 0) {
      _soundT = 0.15;
      Sfx.play(_rnd.nextInt(3) == 0 ? 'bubble' : 'scrub', volume: 0.6);
      _particles.add(Particle(
        p: pos,
        v: Offset(_rnd.nextDouble() * 80 - 40, -60 - _rnd.nextDouble() * 60),
        color: Colors.white,
        life: 1.2,
        size: 6 + _rnd.nextDouble() * 10,
        gravity: -30,
      ));
    }
  }

  void _paint(Canvas c, Size size) {
    // Wash bay: back wall tiles and roller brushes.
    final floor = size.height * 0.86;
    c.drawRect(Rect.fromLTWH(0, 0, size.width, floor),
        Paint()..color = const Color(0xFF80DEEA));
    final line = Paint()
      ..color = Colors.white.withOpacity(0.45)
      ..strokeWidth = 3;
    for (double x = 0; x < size.width; x += 56) {
      c.drawLine(Offset(x, 0), Offset(x, floor), line);
    }
    for (double y = 0; y < floor; y += 56) {
      c.drawLine(Offset(0, y), Offset(size.width, y), line);
    }
    c.drawRect(Rect.fromLTRB(0, floor, size.width, size.height),
        Paint()..color = const Color(0xFF546E7A));
    c.drawRect(Rect.fromLTRB(0, floor, size.width, floor + 6),
        Paint()..color = const Color(0xFF37474F));
    for (final x in [size.width * 0.045, size.width * 0.955]) {
      for (var i = 0; i < 9; i++) {
        final y = 80 + i * (floor - 80) / 9;
        final w = 24 + 7 * math.sin(_t * 9 + i * 1.7);
        c.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(
                center: Offset(x, y + 10), width: w * 2, height: (floor - 80) / 9),
            const Radius.circular(10),
          ),
          Paint()
            ..color =
                i.isEven ? const Color(0xFFFF7043) : const Color(0xFFFFCA28),
        );
      }
    }

    c.save();
    c.translate(_origin.dx + _slide, _origin.dy);
    c.scale(_s);
    c.drawOval(
      Rect.fromCenter(center: kTruckGroundPoint, width: 380, height: 18),
      Paint()..color = Colors.black.withOpacity(0.2),
    );
    final hop = _step == _Step.clean && _stepT < 1.6
        ? -math.sin(_stepT * 10).abs() * 10
        : 0.0;
    paintMuddyTruck(c, _mud,
        (c) => widget.truck(c, wheelAngle: _slide / 60, bounce: hop, time: _t));
    for (final m in _mud) {
      m.paintFoam(c, _t);
    }
    c.restore();

    for (final p in _particles) {
      p.paint(c);
    }
    final f = _finger;
    if (f != null) {
      if (_step == _Step.soap) _sponge(c, f);
      if (_step == _Step.rinse) _nozzle(c, f);
    }
  }

  void _sponge(Canvas c, Offset o) {
    final r = RRect.fromRectAndRadius(
        Rect.fromCenter(center: o, width: 88, height: 58), const Radius.circular(16));
    c.drawRRect(r.shift(const Offset(3, 5)), Paint()..color = Colors.black26);
    c.drawRRect(r, Paint()..color = const Color(0xFFFFEB3B));
    final hole = Paint()..color = const Color(0xFFFBC02D);
    for (final h in const [
      Offset(-26, -10), Offset(-6, 10), Offset(14, -12), Offset(28, 12), Offset(-28, 14)
    ]) {
      c.drawCircle(o + h, 5, hole);
    }
  }

  void _nozzle(Canvas c, Offset o) {
    final top = o - const Offset(0, 34);
    c.drawRRect(
        RRect.fromRectAndRadius(
            Rect.fromCenter(center: top, width: 74, height: 20),
            const Radius.circular(10)),
        Paint()..color = const Color(0xFF90A4AE));
    c.drawRRect(
        RRect.fromRectAndRadius(
            Rect.fromCenter(
                center: top - const Offset(0, 26), width: 18, height: 40),
            const Radius.circular(8)),
        Paint()..color = const Color(0xFFE53935));
  }

  void _leave(WidgetBuilder? to) {
    if (_leaving) return;
    _leaving = true;
    if (to == null) {
      Navigator.of(context).pop();
    } else {
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: to));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LayoutBuilder(builder: (context, cons) {
        _size = cons.biggest;
        _s = math.min((_size.height - 86) / 292, _size.width * 0.72 / kTruckW);
        _origin = Offset((_size.width - kTruckW * _s) / 2,
            _size.height * 0.93 - 270 * _s);
        Offset? hint;
        if (_idle > 2 && (_step == _Step.soap || _step == _Step.rinse)) {
          for (final m in _mud) {
            if (_step == _Step.soap ? m.soap < 0.95 : m.soap > 0.05) {
              hint = _origin + m.at * _s + Offset(math.sin(_t * 7) * 26, 0);
              break;
            }
          }
        }
        return Stack(
          children: [
            Positioned.fill(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onPanDown: (d) => _touch(d.localPosition, 14),
                onPanUpdate: (d) => _touch(d.localPosition, d.delta.distance),
                onPanEnd: (_) => _finger = null,
                onPanCancel: () => _finger = null,
                child: CustomPaint(painter: PaintWith(_paint)),
              ),
            ),
            if (hint != null) HintHand(hint),
            Positioned(
              left: 12,
              top: 10,
              child: BigButton(
                size: 56,
                color: const Color(0xFFFF7043),
                icon: Icons.home_rounded,
                onTap: () => _leave(null),
              ),
            ),
            if (_step == _Step.clean && _stepT > 1.2) ...[
              Positioned(
                top: 12,
                left: 0,
                right: 0,
                child: IgnorePointer(
                  child: Center(
                    child: OutlinedText('SO SHINY!',
                        size: math.min(54.0, _size.height * 0.13)),
                  ),
                ),
              ),
              Positioned(
                left: 24,
                bottom: 18,
                child: BigButton(
                  size: 76,
                  color: const Color(0xFF8D6E63),
                  icon: Icons.replay_rounded,
                  onTap: () => setState(_reset),
                ),
              ),
              Positioned(
                right: 24,
                bottom: 18,
                child: BigButton(
                  key: const Key('wash-next'),
                  size: 92,
                  color: const Color(0xFF43A047),
                  icon: Icons.arrow_forward_rounded,
                  onTap: () => _leave(widget.next),
                ),
              ),
            ],
          ],
        );
      }),
    );
  }
}
