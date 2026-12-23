import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'game_screen.dart';
import 'progress.dart';
import 'puzzle_screen.dart';
import 'scenery.dart';
import 'sfx.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';
import 'wash_screen.dart';

// Everything here is measured in "design units": the screen is always 360
// units tall, so the game looks the same on every phone.
const double _groundY = 288;
const double _truckX = 190;
const double _ts = 0.42;
const double _vMax = 430;
const double _gravity = 1500;
const double _carW = 120;
const double _carH = 54;

class _Car {
  _Car(this.x, this.color);

  final double x;
  final Color color;
  bool crushed = false;
  double squash = 1;

  double get top => _carH * squash;
}

class _Puddle {
  const _Puddle(this.x, this.w);

  final double x;
  final double w;
}

class _Ramp {
  const _Ramp(this.x);

  final double x;
  double get w => 160;
  double get h => 56;
}

class _Flying {
  _Flying(this.spec, this.pos, this.vel, this.spin);

  final PartSpec spec;
  Offset pos;
  Offset vel;
  final double spin;
  double rot = 0;
}

class _PopText {
  _PopText(this.text, this.x, this.y);

  final String text;
  final double x;
  final double y;
  double t = 0;
}

/// Drive the finished truck, jump ramps and crush junk cars.
class SmashScreen extends StatefulWidget {
  const SmashScreen({super.key, required this.levelIndex, required this.colors});

  final int levelIndex;
  final Map<String, Color> colors;

  @override
  State<SmashScreen> createState() => _SmashScreenState();
}

class _SmashScreenState extends State<SmashScreen>
    with SingleTickerProviderStateMixin {
  late final TruckLevel level = truckLevels[widget.levelIndex];
  final math.Random _rnd = math.Random();
  late final Ticker _ticker;
  double _last = 0;
  double _t = 0;

  double _x = 0;
  double _v = 0;
  double _hgt = 0;
  double _vUp = 0;
  double _tilt = 0;
  double _wheelAngle = 0;
  double _bOff = 0;
  double _bVel = 0;
  bool _airborne = false;
  bool _pedal = false;
  bool _finished = false;
  double _finishT = 0;
  bool _showEnd = false;
  int _smashed = 0;
  double _smashPulse = 0;
  bool _leaving = false;
  bool _exploded = false;
  double _flash = 0;
  final List<_Flying> _flying = [];

  final List<_Ramp> _ramps = const [
    _Ramp(1200),
    _Ramp(2250),
    _Ramp(3100),
    _Ramp(4300),
  ];
  static const _puddles = [
    _Puddle(400, 150),
    _Puddle(1050, 130),
    _Puddle(2060, 160),
    _Puddle(2960, 120),
    _Puddle(4100, 170),
    _Puddle(5020, 110),
    _Puddle(5360, 200),
  ];
  final List<MudSpot> _mud = [];
  _Puddle? _inPuddle;
  final List<_Car> _cars = [];
  final double _finishX = 5700;
  final List<Particle> _particles = [];
  final List<_PopText> _pops = [];

  static const _carColors = [
    Color(0xFF9E9E9E),
    Color(0xFF8D6E63),
    Color(0xFF7986CB),
    Color(0xFFA1887F),
    Color(0xFF90A4AE),
    Color(0xFFE57373),
    Color(0xFF4DB6AC),
  ];
  static const _words = ['SMASH!', 'CRUNCH!', 'BOOM!', 'WOW!', 'CRASH!'];

  @override
  void initState() {
    super.initState();
    _reset();
    _ticker = createTicker(_tick)..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    Sfx.engineStop();
    Voice.stop();
    super.dispose();
  }

  void _reset() {
    const xs = <double>[
      650, 900, 1600, 1730, 1860, 2650, 2780, 3500, 3630, 3760, 3890,
      4700, 4830, 5150,
    ];
    _cars
      ..clear()
      ..addAll([
        for (var i = 0; i < xs.length; i++)
          _Car(xs[i], _carColors[i % _carColors.length]),
      ]);
    _x = 0;
    _v = 0;
    _hgt = 0;
    _vUp = 0;
    _tilt = 0;
    _bOff = 0;
    _bVel = 0;
    _airborne = false;
    _pedal = false;
    _finished = false;
    _finishT = 0;
    _showEnd = false;
    _smashed = 0;
    _particles.clear();
    _pops.clear();
    _exploded = false;
    _flash = 0;
    _flying.clear();
    _mud.clear();
    _inPuddle = null;
    _t = 0;
    Sfx.engineStart();
  }

  _Ramp? _rampAt(double x) {
    for (final r in _ramps) {
      if (x >= r.x && x <= r.x + r.w) return r;
    }
    return null;
  }

  double _groundAt(double x) {
    final r = _rampAt(x);
    if (r != null) return (x - r.x) / r.w * r.h;
    for (final c in _cars) {
      if (c.crushed && x >= c.x && x <= c.x + _carW) return c.top;
    }
    return 0;
  }

  void _tick(Duration elapsed) {
    final now = elapsed.inMicroseconds / 1e6;
    final dt = (now - _last).clamp(0.0, 0.05).toDouble();
    _last = now;
    _t += dt;
    double ease(double rate) => 1 - math.exp(-rate * dt);

    if (!_finished) {
      _v = _pedal ? math.min(_vMax, _v + 520 * dt) : math.max(0.0, _v - 380 * dt);
    } else {
      _v = math.max(0.0, _v - 300 * dt);
      _finishT += dt;
      if (_finishT > 0.7 && !_exploded) _explode();
      if (_finishT > 3.6 && !_showEnd) _showEnd = true;
    }

    final prevX = _x;
    _x += _v * dt;

    if (!_airborne) {
      final rPrev = _rampAt(prevX);
      final rNow = _rampAt(_x);
      if (rPrev != null && rNow == null && _x > prevX) {
        _airborne = true;
        _vUp = 240 + _v * 0.75;
        _hgt = rPrev.h;
        Sfx.play('whoosh');
      } else {
        final g = _groundAt(_x);
        if (g < _hgt - 6) {
          _airborne = true;
          _vUp = 0;
        } else {
          _hgt = g;
        }
      }
    }
    if (_airborne) {
      _vUp -= _gravity * dt;
      _hgt += _vUp * dt;
      final g = _groundAt(_x);
      if (_hgt <= g) {
        if (_vUp < -350) {
          Sfx.play('thump');
          HapticFeedback.mediumImpact();
          _bVel += -_vUp * 0.15;
          _dust(16, 1.6);
        }
        _hgt = g;
        _airborne = false;
        _vUp = 0;
      }
    }

    final ramp = _rampAt(_x);
    double targetTilt;
    if (_airborne) {
      targetTilt = (-_vUp * 0.0006).clamp(-0.4, 0.4);
    } else if (ramp != null) {
      targetTilt = -math.atan2(ramp.h, ramp.w);
    } else {
      targetTilt = 0;
    }
    _tilt += (targetTilt - _tilt) * ease(10);
    _wheelAngle += _v * dt / (64 * _ts);

    _bVel += (-_bOff * 180 - _bVel * 12) * dt;
    _bOff += _bVel * dt;

    for (final car in _cars) {
      if (car.crushed) {
        car.squash += (0.32 - car.squash) * ease(25);
        continue;
      }
      if (_x + 70 >= car.x && _x - 70 <= car.x + _carW && _hgt < car.top + 12) {
        _crush(car);
      }
    }

    _splashMud();

    for (final f in _flying) {
      f.vel = Offset(f.vel.dx * (1 - dt * 0.6), f.vel.dy + 900 * dt);
      f.pos += f.vel * dt;
      f.rot += f.spin * dt;
      if (f.pos.dy > _groundY - 12 && f.vel.dy > 0) {
        f.pos = Offset(f.pos.dx, _groundY - 12);
        f.vel = Offset(f.vel.dx * 0.6, -f.vel.dy * 0.35);
      }
    }
    _flash = math.max(0.0, _flash - dt * 2.5);

    if (!_exploded && !_airborne && _v > 120 &&
        _rnd.nextDouble() < _v / _vMax * 0.8) {
      _dust(1, 1);
    }

    if (!_finished && _x >= _finishX) {
      _finished = true;
      Sfx.play('yay');
      HapticFeedback.heavyImpact();
      Progress.markDone(widget.levelIndex);
      for (var i = 0; i < 50; i++) {
        final a = -math.pi / 2 + (_rnd.nextDouble() - 0.5) * 2.2;
        final sp = 200 + _rnd.nextDouble() * 350;
        _particles.add(Particle(
          p: Offset(_x + 60, _groundY - 60),
          v: Offset(math.cos(a), math.sin(a)) * sp,
          color: confettiColors[_rnd.nextInt(confettiColors.length)],
          life: 1.2 + _rnd.nextDouble(),
          size: 6 + _rnd.nextDouble() * 6,
          star: _rnd.nextBool(),
          gravity: 400,
        ));
      }
    }

    _particles.removeWhere((p) => !p.step(dt));
    _pops.removeWhere((p) {
      p.t += dt;
      return p.t > 1.1;
    });
    _smashPulse = math.max(0.0, _smashPulse - dt * 3);
    Sfx.engineSet(_v / _vMax);
    setState(() {});
  }

  void _crush(_Car car) {
    car.crushed = true;
    _smashed++;
    _smashPulse = 1;
    Sfx.play('crunch');
    HapticFeedback.heavyImpact();
    _bVel += 120;
    if (!_airborne) {
      _airborne = true;
      _vUp = 230;
    }
    final at = Offset(car.x + _carW / 2, _groundY - 34);
    final colors = [car.color, const Color(0xFFB3E5FC), const Color(0xFF616161)];
    for (var i = 0; i < 22; i++) {
      final a = -math.pi / 2 + (_rnd.nextDouble() - 0.5) * 2.6;
      final sp = 150 + _rnd.nextDouble() * 300;
      _particles.add(Particle(
        p: at,
        v: Offset(math.cos(a), math.sin(a)) * sp,
        color: colors[_rnd.nextInt(colors.length)],
        life: 0.7 + _rnd.nextDouble() * 0.5,
        size: 3 + _rnd.nextDouble() * 5,
        star: i % 4 == 0,
        gravity: 900,
      ));
    }
    _pops.add(_PopText(_words[_rnd.nextInt(_words.length)], at.dx, _groundY - 110));
  }

  void _splashMud() {
    _Puddle? now;
    if (!_airborne && !_exploded) {
      for (final p in _puddles) {
        if (_x + 50 > p.x && _x - 50 < p.x + p.w) now = p;
      }
    }
    if (now != null && _v > 40) {
      if (!identical(now, _inPuddle)) {
        Sfx.play('splat');
        HapticFeedback.mediumImpact();
        for (var i = 0; i < 4; i++) {
          _mud.add(MudSpot.random(_rnd));
        }
      }
      for (var i = 0; i < 2; i++) {
        _particles.add(Particle(
          p: Offset(_x - 50 + _rnd.nextDouble() * 100, _groundY - 6),
          v: Offset(_rnd.nextDouble() * 240 - 140, -140 - _rnd.nextDouble() * 220),
          color: i.isEven ? const Color(0xFF5D4037) : const Color(0xFF795548),
          life: 0.7,
          size: 5 + _rnd.nextDouble() * 6,
          gravity: 900,
        ));
      }
    }
    _inPuddle = now;
  }

  void _explode() {
    _exploded = true;
    _flash = 1;
    _v = 0;
    Sfx.engineStop();
    Sfx.play('boom');
    HapticFeedback.heavyImpact();
    final base = Offset(_x, _groundY - _hgt);
    const middle = Offset(210, 160);
    for (final spec in level.parts) {
      final rel = (spec.center - kTruckGroundPoint) * _ts;
      final out = spec.center - middle;
      final dir = out.distance < 1 ? const Offset(0, -1) : out / out.distance;
      final speed = 220 + _rnd.nextDouble() * 220;
      _flying.add(_Flying(
        spec,
        base + rel,
        Offset(dir.dx * speed, dir.dy * speed * 0.6 - 380 - _rnd.nextDouble() * 200),
        (_rnd.nextDouble() - 0.5) * 14,
      ));
    }
    final center = base + const Offset(0, -55);
    const fire = [
      Color(0xFFFFEB3B),
      Color(0xFFFF9800),
      Color(0xFFFF5722),
      Color(0xFF757575),
    ];
    for (var i = 0; i < 60; i++) {
      final a = _rnd.nextDouble() * math.pi * 2;
      final sp = 80 + _rnd.nextDouble() * 380;
      _particles.add(Particle(
        p: center,
        v: Offset(math.cos(a), math.sin(a)) * sp,
        color: fire[_rnd.nextInt(fire.length)],
        life: 0.6 + _rnd.nextDouble() * 0.8,
        size: 6 + _rnd.nextDouble() * 10,
        star: i % 5 == 0,
        gravity: i.isEven ? -60 : 300,
        grow: 1.2,
      ));
    }
    _pops.add(_PopText('BOOM!', center.dx, center.dy - 60));
    Future.delayed(const Duration(milliseconds: 900), () {
      if (mounted) Voice.say('Great job, $kPlayerName! Smash on!');
    });
  }

  void _dust(int n, double power) {
    for (var i = 0; i < n; i++) {
      _particles.add(Particle(
        p: Offset(_x - 70 + _rnd.nextDouble() * 20, _groundY - _hgt - 4),
        v: Offset((-60 - _rnd.nextDouble() * 90) * power,
            (-30 - _rnd.nextDouble() * 50) * power),
        color: const Color(0xFFBCAAA4),
        life: 0.6 + _rnd.nextDouble() * 0.3,
        size: 5 + _rnd.nextDouble() * 5,
        gravity: -20,
        grow: 1.5,
      ));
    }
  }

  void _jump() {
    if (_airborne || _finished) return;
    _airborne = true;
    _vUp = 560;
    Sfx.play('boing');
    HapticFeedback.lightImpact();
  }

  void _honkIfTruck(Offset pos, Size size) {
    final unit = size.height / 360;
    final p = pos / unit;
    final truckRect = Rect.fromCenter(
      center: Offset(_truckX, _groundY - _hgt - 60),
      width: 190,
      height: 130,
    );
    if (truckRect.contains(p)) Sfx.play('honk');
  }

  // ------------------------------------------------------------ drawing

  void _paint(Canvas c, Size size) {
    final unit = size.height / 360;
    final viewW = size.width / unit;
    final cam = _x - _truckX;
    c.save();
    c.scale(unit);

    for (final p in _puddles) {
      final l = p.x - cam;
      if (l > viewW + 50 || l + p.w < -50) continue;
      c.drawOval(Rect.fromLTWH(l, _groundY - 6, p.w, 20),
          Paint()..color = const Color(0xFF4E342E));
      c.drawOval(Rect.fromLTWH(l + p.w * 0.12, _groundY - 3, p.w * 0.5, 7),
          Paint()..color = const Color(0xFF795548));
    }
    for (final r in _ramps) {
      final l = r.x - cam;
      if (l > viewW + 50 || l + r.w < -50) continue;
      _paintRamp(c, l, r);
    }
    _paintFinish(c, _finishX - cam);
    for (final car in _cars) {
      final l = car.x - cam;
      if (l > viewW + 50 || l + _carW < -50) continue;
      _paintCar(c, l, car);
    }

    if (!_exploded) {
    final shadowW = 170 / (1 + _hgt / 200);
    c.drawOval(
      Rect.fromCenter(
        center: Offset(_truckX, _groundY - _groundAt(_x) + 2),
        width: shadowW,
        height: 10,
      ),
      Paint()..color = Colors.black.withOpacity(0.18),
    );

    final shake = _pedal && !_airborne ? math.sin(_t * 45) * 0.8 : 0.0;
    c.save();
    c.translate(_truckX, _groundY - _hgt);
    c.rotate(_tilt);
    c.scale(_ts);
    c.translate(-kTruckGroundPoint.dx, -kTruckGroundPoint.dy);
    paintMuddyTruck(
        c,
        _mud,
        (c) => paintTruck(c, level, widget.colors,
            wheelAngle: _wheelAngle, bounce: (_bOff + shake) / _ts));
    c.restore();
    }

    for (final f in _flying) {
      final color = widget.colors[f.spec.id] ?? defaultPartColor(level, f.spec);
      c.save();
      c.translate(f.pos.dx - cam, f.pos.dy);
      c.rotate(f.rot);
      c.scale(_ts);
      c.translate(-f.spec.center.dx, -f.spec.center.dy);
      paintPart(c, f.spec, color, wheelAngle: f.rot);
      c.restore();
    }

    for (final p in _particles) {
      p.paint(c, shift: Offset(cam, 0));
    }
    for (final p in _pops) {
      _paintPop(c, p, cam);
    }
    if (_flash > 0) {
      final k = 1 - _flash;
      c.drawCircle(
        Offset(_truckX, _groundY - 60),
        40 + k * 260,
        Paint()..color = const Color(0xFFFFF59D).withOpacity(_flash * 0.85),
      );
    }
    c.restore();
    if (_flash > 0.6) {
      c.drawRect(Offset.zero & size,
          Paint()..color = Colors.white.withOpacity((_flash - 0.6) * 1.5));
    }
  }

  void _paintRamp(Canvas c, double l, _Ramp r) {
    final path = Path()
      ..moveTo(l, _groundY)
      ..lineTo(l + r.w, _groundY - r.h)
      ..lineTo(l + r.w, _groundY)
      ..close();
    c.drawPath(path, Paint()..color = const Color(0xFFBCAAA4));
    final plank = Paint()
      ..color = const Color(0xFF8D6E63)
      ..strokeWidth = 2;
    for (var i = 1; i < 5; i++) {
      final x = l + r.w * i / 5;
      c.drawLine(Offset(x, _groundY), Offset(x, _groundY - r.h * i / 5), plank);
    }
    final a = Offset(l, _groundY);
    final b = Offset(l + r.w, _groundY - r.h);
    c.drawLine(a, b, Paint()
      ..color = const Color(0xFFFFD600)
      ..strokeWidth = 7
      ..strokeCap = StrokeCap.round);
    final dash = Paint()
      ..color = const Color(0xFF212121)
      ..strokeWidth = 7;
    for (var k = 0; k < 6; k++) {
      final u0 = k / 6;
      final u1 = u0 + 1 / 12;
      c.drawLine(Offset.lerp(a, b, u0)!, Offset.lerp(a, b, u1)!, dash);
    }
    c.drawPath(
      path,
      Paint()
        ..color = const Color(0xFF5D4037)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5
        ..strokeJoin = StrokeJoin.round,
    );
  }

  void _paintCar(Canvas c, double l, _Car car) {
    const w = _carW;
    const h = _carH;
    final cx = l + w / 2;
    c.save();
    c.translate(cx, _groundY);
    c.scale(1 + 0.14 * (1 - car.squash), car.squash);
    c.translate(-cx, -_groundY);
    const top = _groundY - h;
    final dark = shade(car.color, -0.3);
    final outline = Paint()
      ..color = dark
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..strokeJoin = StrokeJoin.round;

    final cabin = Path()
      ..moveTo(l + w * 0.2, top + h * 0.46)
      ..lineTo(l + w * 0.3, top + 6)
      ..quadraticBezierTo(l + w * 0.32, top + 2, l + w * 0.36, top + 2)
      ..lineTo(l + w * 0.66, top + 2)
      ..quadraticBezierTo(l + w * 0.7, top + 2, l + w * 0.72, top + 6)
      ..lineTo(l + w * 0.84, top + h * 0.46)
      ..close();
    c.drawPath(cabin, Paint()..color = shade(car.color, -0.06));
    final glass = Paint()
      ..color = car.crushed ? const Color(0xFF90A4AE) : const Color(0xFFB3E5FC);
    final w1 = Path()
      ..moveTo(l + w * 0.27, top + h * 0.42)
      ..lineTo(l + w * 0.34, top + 9)
      ..lineTo(l + w * 0.49, top + 9)
      ..lineTo(l + w * 0.49, top + h * 0.42)
      ..close();
    final w2 = Path()
      ..moveTo(l + w * 0.53, top + h * 0.42)
      ..lineTo(l + w * 0.53, top + 9)
      ..lineTo(l + w * 0.68, top + 9)
      ..lineTo(l + w * 0.77, top + h * 0.42)
      ..close();
    c.drawPath(w1, glass);
    c.drawPath(w2, glass);
    if (car.crushed) {
      final crack = Paint()
        ..color = Colors.white
        ..strokeWidth = 1.5
        ..style = PaintingStyle.stroke;
      c.drawPath(
        Path()
          ..moveTo(l + w * 0.3, top + 12)
          ..lineTo(l + w * 0.4, top + 20)
          ..lineTo(l + w * 0.36, top + 26)
          ..lineTo(l + w * 0.47, top + 22),
        crack,
      );
      c.drawPath(
        Path()
          ..moveTo(l + w * 0.56, top + 14)
          ..lineTo(l + w * 0.64, top + 18)
          ..lineTo(l + w * 0.6, top + 24)
          ..lineTo(l + w * 0.72, top + 20),
        crack,
      );
    }
    c.drawPath(cabin, outline);

    final lower = RRect.fromLTRBR(
        l, top + h * 0.42, l + w, _groundY - 10, const Radius.circular(10));
    c.drawRRect(lower, Paint()..color = car.color);
    final rust = Paint()..color = shade(car.color, -0.18);
    c.drawCircle(Offset(l + w * 0.16, top + h * 0.66), 5, rust);
    c.drawCircle(Offset(l + w * 0.7, top + h * 0.72), 4, rust);
    c.drawCircle(Offset(l + w * 0.76, top + h * 0.62), 2.5, rust);
    c.drawRRect(RRect.fromLTRBR(l + 3, top + h * 0.5, l + 11, top + h * 0.62,
        const Radius.circular(2)), Paint()..color = const Color(0xFFFFF59D));
    c.drawRRect(lower, outline);

    for (final wx in [l + 26, l + w - 26]) {
      c.drawCircle(Offset(wx, _groundY - 11), 11, Paint()..color = const Color(0xFF263238));
      c.drawCircle(Offset(wx, _groundY - 11), 4.5, Paint()..color = const Color(0xFF9E9E9E));
    }
    c.restore();
  }

  void _paintFinish(Canvas c, double fx) {
    if (fx < -100 || fx > 2000) return;
    c.drawRect(Rect.fromLTWH(fx - 3, _groundY - 170, 6, 170),
        Paint()..color = const Color(0xFF616161));
    const cell = 14.0;
    for (var col = 0; col < 5; col++) {
      final wave = math.sin(_t * 6 + col * 0.9) * 3;
      for (var row = 0; row < 3; row++) {
        final black = (row + col).isEven;
        c.drawRect(
          Rect.fromLTWH(fx + 3 + col * cell, _groundY - 168 + row * cell + wave,
              cell, cell),
          Paint()..color = black ? const Color(0xFF212121) : Colors.white,
        );
      }
    }
    c.drawCircle(Offset(fx, _groundY - 172), 6, Paint()..color = const Color(0xFFFFC107));
  }

  void _paintPop(Canvas c, _PopText p, double cam) {
    final k = (1 - p.t / 1.1).clamp(0.0, 1.0);
    final grow = p.t < 0.15 ? p.t / 0.15 : 1.0;
    final size = 34 * (0.6 + 0.4 * grow);
    final stroke = TextPainter(
      text: TextSpan(
        text: p.text,
        style: fredoka(size,
            foreground: Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = size * 0.2
              ..strokeJoin = StrokeJoin.round
              ..color = const Color(0xFF3E2723).withOpacity(k)),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    final fill = TextPainter(
      text: TextSpan(
        text: p.text,
        style: fredoka(size, color: const Color(0xFFFFD54F).withOpacity(k)),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    final at = Offset(p.x - cam - fill.width / 2, p.y - p.t * 50 - fill.height / 2);
    stroke.paint(c, at);
    fill.paint(c, at);
  }

  // ------------------------------------------------------------ widgets

  void _goHome() {
    if (_leaving) return;
    _leaving = true;
    Navigator.of(context).pop();
  }

  void _next() {
    if (_leaving) return;
    _leaving = true;
    final nextTruck = widget.levelIndex + 1;
    final level = this.level;
    final colors = widget.colors;
    // All that mud has to come off before the next truck.
    Navigator.of(context).pushReplacement(MaterialPageRoute(
      builder: (_) => WashScreen(
        truck: (c, {wheelAngle = 0, bounce = 0, time = 0}) => paintTruck(
            c, level, colors,
            wheelAngle: wheelAngle, bounce: bounce),
        next: (_) => nextTruck < truckLevels.length
            ? GameScreen(levelIndex: nextTruck)
            : const PuzzleScreen(puzzleIndex: 0),
      ),
    ));
  }

  Widget _endOverlay(Size size) {
    const hasNext = true;
    final big = math.min(52.0, size.height * 0.12);
    return Positioned.fill(
      child: Container(
        color: Colors.black.withOpacity(0.35),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              OutlinedText('GREAT JOB, ${kPlayerName.toUpperCase()}!', size: big),
              OutlinedText('SMASH ON!',
                  size: big * 0.7, fill: const Color(0xFFFFD54F)),
              const SizedBox(height: 6),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 0; i < 3; i++)
                    Icon(Icons.star_rounded,
                        color: const Color(0xFFFFC107), size: big * 1.1),
                ],
              ),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.directions_car_rounded,
                      color: Colors.white, size: big * 0.7),
                  const SizedBox(width: 8),
                  OutlinedText('x $_smashed', size: big * 0.6),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  BigButton(
                    size: 72,
                    color: const Color(0xFFFF7043),
                    icon: Icons.home_rounded,
                    onTap: _goHome,
                  ),
                  const SizedBox(width: 22),
                  BigButton(
                    size: 72,
                    color: const Color(0xFF42A5F5),
                    icon: Icons.replay_rounded,
                    onTap: () => setState(_reset),
                  ),
                  if (hasNext) ...[
                    const SizedBox(width: 22),
                    BigButton(
                      size: 88,
                      key: const Key('to-wash'),
                      color: const Color(0xFF29B6F6),
                      icon: Icons.local_car_wash_rounded,
                      onTap: _next,
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LayoutBuilder(builder: (context, cons) {
        final size = cons.biggest;
        final unit = size.height / 360;
        final cam = _x - _truckX;
        final progress = (_x / _finishX).clamp(0.0, 1.0);
        final goSize = math.min(130.0, size.height * 0.32);
        final jumpSize = math.min(104.0, size.height * 0.26);
        final showHint = !_finished && _v < 5 && _t > 1.2 && !_pedal;
        final hintK = (_t * 2) % 1.0;
        return Stack(
          children: [
            Positioned.fill(
              child: CustomPaint(
                painter: SceneryPainter(scroll: cam * unit, time: _t),
              ),
            ),
            Positioned.fill(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTapUp: (d) => _honkIfTruck(d.localPosition, size),
                child: CustomPaint(painter: _SmashPainter(this)),
              ),
            ),
            Positioned(
              left: 12,
              top: 10,
              child: BigButton(
                size: 56,
                color: const Color(0xFFFF7043),
                icon: Icons.home_rounded,
                onTap: _goHome,
              ),
            ),
            Positioned(
              top: 22,
              left: 0,
              right: 0,
              child: IgnorePointer(
                child: Center(
                  child: CustomPaint(
                    size: Size(math.min(320.0, size.width * 0.4), 30),
                    painter: _TrackPainter(progress, level.color),
                  ),
                ),
              ),
            ),
            Positioned(
              right: 16,
              top: 12,
              child: IgnorePointer(
                child: Transform.scale(
                  scale: 1 + 0.35 * _smashPulse,
                  child: Row(
                    children: [
                      const Icon(Icons.directions_car_rounded,
                          color: Colors.white,
                          size: 40,
                          shadows: [Shadow(color: Colors.black54, blurRadius: 4)]),
                      const SizedBox(width: 6),
                      OutlinedText('$_smashed', size: 40),
                    ],
                  ),
                ),
              ),
            ),
            if (!_finished)
              Positioned(
                left: 24,
                bottom: 20,
                child: BigButton(
                  size: jumpSize,
                  color: const Color(0xFFFFA726),
                  icon: Icons.arrow_upward_rounded,
                  onDown: _jump,
                ),
              ),
            if (!_finished)
              Positioned(
                right: 24,
                bottom: 20,
                child: BigButton(
                  size: goSize,
                  color: const Color(0xFF43A047),
                  label: 'GO',
                  onDown: () => _pedal = true,
                  onUp: () => _pedal = false,
                ),
              ),
            if (showHint)
              Positioned(
                right: 24 + goSize / 2 - 30,
                bottom: 20 + goSize * 0.1 - 10 * math.sin(hintK * math.pi),
                child: const IgnorePointer(
                  child: Icon(
                    Icons.touch_app_rounded,
                    size: 64,
                    color: Colors.white,
                    shadows: [Shadow(color: Colors.black45, blurRadius: 6)],
                  ),
                ),
              ),
            if (_showEnd) _endOverlay(size),
          ],
        );
      }),
    );
  }
}

class _SmashPainter extends CustomPainter {
  _SmashPainter(this.game);

  final _SmashScreenState game;

  @override
  void paint(Canvas canvas, Size size) => game._paint(canvas, size);

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => true;
}

class _TrackPainter extends CustomPainter {
  _TrackPainter(this.progress, this.color);

  final double progress;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final h = size.height;
    final track = RRect.fromLTRBR(0, h * 0.3, size.width - 24, h * 0.7,
        Radius.circular(h * 0.2));
    canvas.drawRRect(track, Paint()..color = Colors.white.withOpacity(0.7));
    final fillW = (size.width - 24) * progress;
    if (fillW > 0) {
      canvas.drawRRect(
        RRect.fromLTRBR(0, h * 0.3, fillW, h * 0.7, Radius.circular(h * 0.2)),
        Paint()..color = const Color(0xFF66BB6A),
      );
    }
    const cell = 6.0;
    for (var col = 0; col < 3; col++) {
      for (var row = 0; row < 4; row++) {
        canvas.drawRect(
          Rect.fromLTWH(size.width - 20 + col * cell, h * 0.05 + row * cell, cell, cell),
          Paint()..color = (col + row).isEven ? Colors.black : Colors.white,
        );
      }
    }
    final dot = Offset(fillW.clamp(h * 0.4, size.width - 24), h / 2);
    canvas.drawCircle(dot, h * 0.42, Paint()..color = Colors.white);
    canvas.drawCircle(dot, h * 0.32, Paint()..color = color);
  }

  @override
  bool shouldRepaint(covariant _TrackPainter old) =>
      old.progress != progress || old.color != color;
}
