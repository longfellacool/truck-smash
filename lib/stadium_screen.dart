import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'my_truck.dart';
import 'puzzle_screen.dart' show paintJunkCar;
import 'sfx.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';
import 'wash_screen.dart';

// "Design units": the screen is always 360 units tall.
const double _groundY = 272;
const double _baseScale = 0.37;
const double _gravity = 1500;
const int _starsForMega = 8;

enum Toy { car, melon, donut, duck, present, egg }

const _numbers = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

class _Item {
  _Item(this.toy, this.x, this.y, this.color);

  final Toy toy;
  final Color color;
  double x;
  double y; // height above the ground
  double vx = 0;
  double vy = 0;
  double rot = 0;
  bool smashed = false;
  double since = 0; // seconds since smashed
  double rest = 0; // ducks: pause before they can be squeaked again

  double get half => switch (toy) {
        Toy.car => 52,
        Toy.present => 24,
        Toy.donut => 26,
        _ => 24,
      };
}

class _Dino {
  _Dino(this.x, this.color);

  double x;
  final Color color;
  double phase = 0;
  double jump = 0;
  double dir = 1;
}

class _Word {
  _Word(this.text, this.x, this.y);

  final String text;
  final double x;
  final double y;
  double t = 0;
}

/// Free play: no timer, no losing. Drop things from the sky and smash them.
class StadiumScreen extends StatefulWidget {
  const StadiumScreen({super.key, required this.truck});

  final MyTruck truck;

  @override
  State<StadiumScreen> createState() => _StadiumScreenState();
}

class _StadiumScreenState extends State<StadiumScreen>
    with SingleTickerProviderStateMixin {
  final math.Random _rnd = math.Random();
  late final Ticker _ticker;
  final List<_Item> _items = [];
  final List<_Dino> _dinos = [];
  final List<Particle> _particles = [];
  final List<_Word> _words = [];
  double _last = 0;
  double _t = 0;
  double _idle = 0;
  double _viewW = 800;
  double _unit = 1;

  double _x = 180;
  double _vx = 0;
  double _target = 260;
  double _facing = 1;
  double _turn = 1;
  double _hgt = 0;
  double _vUp = 0;
  bool _air = false;
  double _airT = 0;
  double _airTotal = 1;
  double _wheel = 0;
  double _bounce = 0;
  double _bounceV = 0;
  double _excite = 0;
  int _stars = 0;
  double _mega = 0;
  double _size = 1;
  bool _leaving = false;

  double get _ts => _baseScale * _size;
  double get _truckHalf => 190 * _ts;

  static const _toyColors = [
    Color(0xFF90A4AE), Color(0xFFE57373), Color(0xFF7986CB),
    Color(0xFF4DB6AC), Color(0xFFFFB74D), Color(0xFFBA68C8),
  ];

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_tick)..start();
    Sfx.engineStart();
    Sfx.play('cheer', volume: 0.7);
    _excite = 1;
    Voice.say('Here comes ${widget.truck.name}! Smash it, $kPlayerName!');
    for (final (i, toy) in [Toy.car, Toy.egg, Toy.melon].indexed) {
      _items.add(_Item(toy, 380 + i * 130, 330 + i * 160, _toyColors[i]));
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    Sfx.engineStop();
    Voice.stop();
    super.dispose();
  }

  // ---------------------------------------------------------------- toys

  void _drop(Toy toy) {
    _idle = 0;
    Sfx.play('whoosh', volume: 0.6);
    HapticFeedback.selectionClick();
    // Land where the truck isn't.
    var x = 0.0;
    for (var i = 0; i < 12; i++) {
      x = 60 + _rnd.nextDouble() * (_viewW - 120);
      final clear = _items.every((o) => o.smashed || (o.x - x).abs() > 60);
      if ((x - _x).abs() > _truckHalf + 50 && clear) break;
    }
    _items.add(_Item(toy, x, 330, _toyColors[_rnd.nextInt(_toyColors.length)]));
    if (_items.length > 12) _items.removeAt(0);
  }

  void _smash(_Item it) {
    final at = Offset(it.x, _groundY - 20);
    _excite = 1;
    if (it.toy == Toy.duck) {
      // Ducks never break. They fly off squeaking.
      it
        ..vy = 520 + _rnd.nextDouble() * 160
        ..vx = (_vx >= 0 ? 1 : -1) * (80 + _rnd.nextDouble() * 160)
        ..rest = 0.7;
      Sfx.play('squeak');
      _burst(at, 6, const [Color(0xFFFFEB3B), Colors.white]);
    } else {
      it.smashed = true;
      switch (it.toy) {
        case Toy.car:
          Sfx.play('crunch');
          _burst(at, 18, [it.color, const Color(0xFFB3E5FC), const Color(0xFF616161)]);
        case Toy.melon:
          Sfx.play('splat');
          _burst(at, 30, const [
            Color(0xFFEF5350), Color(0xFFFF8A80), Color(0xFF212121), Color(0xFF2E7D32),
          ]);
        case Toy.donut:
          Sfx.play('splat');
          _burst(at, 26, confettiColors);
        case Toy.present:
          Sfx.play('pop');
          _burst(at, 34, confettiColors, stars: true);
          // Something else jumps out!
          const inside = [Toy.duck, Toy.donut, Toy.melon, Toy.egg];
          final x = (it.x + (_x < _viewW / 2 ? 150 : -150)).clamp(50.0, _viewW - 50);
          _items.add(_Item(inside[_rnd.nextInt(inside.length)], it.x, 60, it.color)
            ..vy = 560
            ..vx = (x - it.x) / 0.85);
        case Toy.egg:
          Sfx.play('crack');
          _burst(at, 14, const [Color(0xFFFFF8E1), Color(0xFF81C784)]);
          if (_dinos.length >= 4) _dinos.removeAt(0);
          _dinos.add(_Dino(it.x, _toyColors[1 + _rnd.nextInt(5)])..jump = 1);
          Future.delayed(const Duration(milliseconds: 250), () {
            if (mounted) Sfx.play('rawr');
          });
        case Toy.duck:
          break;
      }
    }
    HapticFeedback.heavyImpact();
    _bounceV += 110;
    if (!_air) _hop(170, spin: false);
    const cheers = ['SMASH!', 'CRUNCH!', 'BOOM!', 'WOW!', 'SPLAT!'];
    final word = switch (it.toy) {
      Toy.duck => 'QUACK!',
      Toy.egg => 'BABY DINO!',
      Toy.present => 'SURPRISE!',
      _ => cheers[_rnd.nextInt(cheers.length)],
    };
    _words.removeWhere((w) => (w.x - it.x).abs() < 190);
    _words.add(_Word(word, it.x, _groundY - 110));
    if (_mega <= 0) {
      _stars++;
      if (_stars >= _starsForMega) {
        _goMega();
      } else {
        // Counting practice, hidden in the smashing.
        Voice.say('${_numbers[_stars]}!');
      }
    }
  }

  void _goMega() {
    _mega = 10;
    Sfx.play('mega');
    Sfx.play('cheer');
    Voice.say('Eight! Mega truck!');
    _burst(Offset(_x, _groundY - 60), 50, confettiColors, stars: true);
    _words.add(_Word('MEGA TRUCK!', _viewW / 2, 130));
  }

  void _hop(double power, {required bool spin}) {
    _air = true;
    _vUp = power;
    _airT = 0;
    _airTotal = spin ? 2 * power / _gravity : 0;
  }

  void _flip() {
    if (_air) return;
    _hop(720, spin: true);
    Sfx.play('whoosh');
    Sfx.play('honk', volume: 0.6);
    _excite = 1;
  }

  void _firework(Offset p) {
    Sfx.play('firework', volume: 0.7);
    _excite = 1;
    final c1 = confettiColors[_rnd.nextInt(confettiColors.length)];
    final c2 = confettiColors[_rnd.nextInt(confettiColors.length)];
    for (var ring = 1; ring <= 2; ring++) {
      for (var i = 0; i < 18; i++) {
        final a = i * math.pi / 9;
        _particles.add(Particle(
          p: p,
          v: Offset(math.cos(a), math.sin(a)) * (110.0 * ring),
          color: ring == 1 ? c1 : c2,
          life: 1.1,
          size: 5,
          star: ring == 2,
          gravity: 50,
        ));
      }
    }
  }

  void _burst(Offset at, int n, List<Color> colors, {bool stars = false}) {
    for (var i = 0; i < n; i++) {
      final a = -math.pi / 2 + (_rnd.nextDouble() - 0.5) * 2.8;
      final sp = 120 + _rnd.nextDouble() * 330;
      _particles.add(Particle(
        p: at,
        v: Offset(math.cos(a), math.sin(a)) * sp,
        color: colors[_rnd.nextInt(colors.length)],
        life: 0.7 + _rnd.nextDouble() * 0.5,
        size: 4 + _rnd.nextDouble() * 5,
        star: stars,
        gravity: 850,
      ));
    }
    if (_particles.length > 360) {
      _particles.removeRange(0, _particles.length - 360);
    }
  }

  // ---------------------------------------------------------------- loop

  void _tick(Duration elapsed) {
    final now = elapsed.inMicroseconds / 1e6;
    final dt = (now - _last).clamp(0.0, 0.05).toDouble();
    _last = now;
    _t += dt;
    _idle += dt;
    double ease(double r) => 1 - math.exp(-r * dt);

    _excite = math.max(0.0, _excite - dt * 0.45);
    if (_mega > 0) {
      _mega -= dt;
      if (_rnd.nextDouble() < 0.3) {
        _particles.add(Particle(
          p: Offset(_x - _facing * _truckHalf, _groundY - 30 - _rnd.nextDouble() * 60),
          v: Offset(-_facing * 80, -30),
          color: confettiColors[_rnd.nextInt(confettiColors.length)],
          life: 0.8,
          size: 8,
          star: true,
          gravity: 0,
        ));
      }
      if (_mega <= 0) {
        _stars = 0;
        Sfx.play('boing');
      }
    }
    _size += ((_mega > 0 ? 1.65 : 1.0) - _size) * ease(5);

    final want = ((_target - _x) * 4.5).clamp(-460.0, 460.0);
    _vx += (want - _vx) * ease(6);
    _x = (_x + _vx * dt).clamp(_truckHalf * 0.9, _viewW - _truckHalf * 0.9);
    if (!_air && _vx.abs() > 40 && (_target - _x).abs() > 24) _facing = _vx > 0 ? 1 : -1;
    _turn += (_facing - _turn) * ease(14);
    _wheel += _vx.abs() * dt / (64 * _ts);
    if (_vx.abs() > 200 && !_air && _rnd.nextDouble() < 0.5) _dust(1);

    if (_air) {
      _airT += dt;
      _vUp -= _gravity * dt;
      _hgt += _vUp * dt;
      if (_hgt <= 0) {
        _hgt = 0;
        _air = false;
        if (_vUp < -500) {
          Sfx.play('thump');
          Sfx.play('cheer', volume: 0.5);
          HapticFeedback.mediumImpact();
          _dust(14);
        }
        _bounceV -= _vUp * 0.12;
      }
    }
    _bounceV += (-_bounce * 180 - _bounceV * 12) * dt;
    _bounce += _bounceV * dt;

    for (final it in [..._items]) {
      if (it.smashed) {
        it.since += dt;
        continue;
      }
      it.rest = math.max(0.0, it.rest - dt);
      it.vy -= 900 * dt;
      it.y += it.vy * dt;
      it.x += it.vx * dt;
      if (it.x < 40 || it.x > _viewW - 40) {
        it.vx = -it.vx;
        it.x = it.x.clamp(40.0, _viewW - 40);
      }
      if (it.y <= 0) {
        it.y = 0;
        if (it.vy < -120) {
          it.vy = -it.vy * (it.toy == Toy.duck ? 0.6 : 0.35);
          Sfx.play(it.toy == Toy.car ? 'thump' : 'pop', volume: 0.35);
        } else {
          it.vy = 0;
        }
        it.vx *= 0.7;
      }
      final dx = (it.x - _x).abs();
      if (it.rest <= 0 && dx < _truckHalf * 0.75 + it.half * 0.6) {
        if (it.y < 34 && _hgt < 46) {
          _smash(it);
        } else if (it.vy < 0 && it.y > 34 && it.y < _hgt + 230 * _ts) {
          // Bonks off the roof.
          it
            ..vy = 260
            ..vx = it.x >= _x ? 170 : -170;
          _bounceV += 60;
          Sfx.play('boing', volume: 0.5);
        }
      }
    }
    _items.removeWhere((it) => it.since > 2.6);

    for (var i = 0; i < _dinos.length; i++) {
      final d = _dinos[i];
      final goal = _x - _facing * (_truckHalf + 30 + i * 54);
      final dx = goal.clamp(24.0, _viewW - 24) - d.x;
      d.x += dx.clamp(-150.0, 150.0) * ease(3);
      if (dx.abs() > 8) {
        d
          ..dir = dx > 0 ? 1 : -1
          ..phase += dt * 12;
      } else {
        d
          ..dir = _facing
          ..phase += dt * 3;
      }
      d.jump = math.max(0.0, d.jump - dt * 1.6);
    }
    _particles.removeWhere((p) => !p.step(dt));
    _words.removeWhere((w) => (w.t += dt) > 1.2);
    Sfx.engineSet((_vx.abs() / 460).clamp(0.0, 1.0));
    setState(() {});
  }

  void _dust(int n) {
    for (var i = 0; i < n; i++) {
      _particles.add(Particle(
        p: Offset(_x - _facing * _truckHalf * 0.7 + _rnd.nextDouble() * 20 - 10,
            _groundY - 4),
        v: Offset(-_facing * (40 + _rnd.nextDouble() * 80), -30 - _rnd.nextDouble() * 50),
        color: const Color(0xFFBCAAA4),
        life: 0.6,
        size: 6,
        gravity: -20,
        grow: 1.5,
      ));
    }
  }

  // --------------------------------------------------------------- touch

  void _down(Offset pos) {
    _idle = 0;
    final p = pos / _unit;
    for (final d in _dinos) {
      if ((p - Offset(d.x, _groundY - 24)).distance < 30) {
        d.jump = 1;
        Sfx.play('rawr');
        return;
      }
    }
    final truck = Rect.fromLTRB(_x - _truckHalf, _groundY - _hgt - 280 * _ts,
        _x + _truckHalf, _groundY - _hgt + 8);
    if (truck.contains(p)) {
      _flip();
    } else if (p.dy < 150) {
      _firework(p);
    } else {
      _target = p.dx;
    }
  }

  // ------------------------------------------------------------- drawing

  void _paint(Canvas c, Size size) {
    c.save();
    c.scale(_unit);
    _paintArena(c);
    for (final it in _items) {
      if (it.smashed) _paintItem(c, it);
    }
    for (final it in _items) {
      if (!it.smashed) _paintItem(c, it);
    }
    for (final d in _dinos) {
      _paintDino(c, d);
    }

    c.drawOval(
      Rect.fromCenter(
          center: Offset(_x, _groundY + 3),
          width: _truckHalf * 2 / (1 + _hgt / 250),
          height: 12),
      Paint()..color = Colors.black.withOpacity(0.3),
    );
    c.save();
    c.translate(_x, _groundY - _hgt);
    // Never paper-thin while turning round.
    final turn = _turn.abs() < 0.15 ? 0.15 * _turn.sign : _turn;
    c.scale(_ts * (turn == 0 ? 0.15 : turn), _ts);
    c.translate(0, -110);
    if (_air && _airTotal > 0) {
      c.rotate(-math.pi * 2 * (_airT / _airTotal).clamp(0.0, 1.0));
    }
    c.translate(-kTruckGroundPoint.dx, 110 - kTruckGroundPoint.dy);
    widget.truck.paint(c, wheelAngle: _wheel, bounce: _bounce, time: _t);
    c.restore();

    for (final p in _particles) {
      p.paint(c);
    }
    for (final w in _words) {
      _paintWord(c, w);
    }
    c.restore();
  }

  void _paintArena(Canvas c) {
    final all = Rect.fromLTWH(0, 0, _viewW, 360);
    c.drawRect(
      all,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF1A237E), Color(0xFF4527A0), Color(0xFF6A1B9A)],
        ).createShader(all),
    );
    for (var i = 0; i < 30; i++) {
      final r = math.Random(i);
      c.drawCircle(Offset(r.nextDouble() * _viewW, r.nextDouble() * 90),
          1 + r.nextDouble() * 1.5, Paint()..color = Colors.white70);
    }

    // The crowd bobs harder the more he smashes.
    const heads = [
      Color(0xFFFFCC80), Color(0xFF8D6E63), Color(0xFFFFE0B2),
      Color(0xFFA1887F), Color(0xFF6D4C41), Color(0xFFD7A77B),
    ];
    for (var row = 0; row < 4; row++) {
      final y = 146.0 + row * 24;
      c.drawRect(Rect.fromLTRB(0, y + 6, _viewW, y + 34),
          Paint()..color = Color.lerp(const Color(0xFF311B92), const Color(0xFF12005E), row / 4)!);
      for (var i = 0; i * 24 < _viewW + 24; i++) {
        final k = (i * 7 + row * 13) % 30;
        final up = math.sin(_t * (4 + _excite * 6) + k).abs() * (1.5 + _excite * 9);
        final o = Offset(i * 24.0 + (row.isOdd ? 12 : 0), y - up);
        final shirt = Paint()..color = confettiColors[k % confettiColors.length];
        if (_excite > 0.25 && k % 3 == 0) {
          // Arms up!
          final arm = Paint()
            ..color = shirt.color
            ..strokeWidth = 4
            ..strokeCap = StrokeCap.round;
          c.drawLine(o + const Offset(-7, 12), o + const Offset(-12, -8), arm);
          c.drawLine(o + const Offset(7, 12), o + const Offset(12, -8), arm);
        }
        c.drawRRect(
            RRect.fromRectAndRadius(
                Rect.fromCenter(center: o + const Offset(0, 16), width: 19, height: 20),
                const Radius.circular(7)),
            shirt);
        c.drawCircle(o, 7.5, Paint()..color = heads[k % heads.length]);
      }
    }

    // Dim the stands so the truck and toys stand out.
    c.drawRect(Rect.fromLTRB(0, 120, _viewW, 240),
        Paint()..color = const Color(0xFF12005E).withOpacity(0.48));

    // Spotlights.
    for (var i = 0; i < 3; i++) {
      final from = Offset(_viewW * (0.15 + i * 0.35), -10);
      final to = i == 1 ? _x : _viewW * (0.5 + 0.45 * math.sin(_t * 0.7 + i * 2));
      c.drawPath(
        Path()
          ..moveTo(from.dx - 8, from.dy)
          ..lineTo(from.dx + 8, from.dy)
          ..lineTo(to + 70, _groundY)
          ..lineTo(to - 70, _groundY)
          ..close(),
        Paint()..color = const Color(0xFFFFF9C4).withOpacity(0.10),
      );
    }

    // Wall and dirt.
    c.drawRect(Rect.fromLTRB(0, 238, _viewW, 262), Paint()..color = const Color(0xFFFFC107));
    for (var i = -1; i * 40 < _viewW; i++) {
      c.drawPath(
        Path()
          ..addPolygon([
            Offset(i * 40.0, 262), Offset(i * 40.0 + 20, 262),
            Offset(i * 40.0 + 36, 238), Offset(i * 40.0 + 16, 238),
          ], true),
        Paint()..color = const Color(0xFF212121),
      );
    }
    c.drawRect(Rect.fromLTRB(0, 262, _viewW, 360), Paint()..color = const Color(0xFF8D6E63));
    c.drawRect(Rect.fromLTRB(0, 262, _viewW, 267), Paint()..color = const Color(0xFF6D4C41));

    // Scoreboard with the truck's name and a star for every smash.
    final board = Rect.fromCenter(center: Offset(_viewW / 2, 52), width: 300, height: 88);
    c.drawRRect(RRect.fromRectAndRadius(board, const Radius.circular(14)),
        Paint()..color = const Color(0xFF111827));
    c.drawRRect(
        RRect.fromRectAndRadius(board, const Radius.circular(14)),
        Paint()
          ..color = const Color(0xFFFFC107)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4);
    _text(c, widget.truck.name.toUpperCase(), Offset(_viewW / 2, 32), 27,
        const Color(0xFFFFEB3B), 276);
    for (var i = 0; i < _starsForMega; i++) {
      final on = _mega > 0 ? i < (_mega / 10 * _starsForMega).ceil() : i < _stars;
      c.drawPath(
        starPath(Offset(_viewW / 2 - 119 + i * 34, 72),
            on ? 15 + math.sin(_t * 8 + i) : 13),
        Paint()..color = on ? const Color(0xFFFFC107) : const Color(0xFF374151),
      );
    }
  }

  void _text(Canvas c, String s, Offset center, double size, Color color, double maxW) {
    final tp = TextPainter(
      text: TextSpan(text: s, style: fredoka(size, color: color)),
      textDirection: TextDirection.ltr,
    )..layout();
    final k = math.min(1.0, maxW / tp.width);
    c.save();
    c.translate(center.dx, center.dy);
    c.scale(k);
    tp.paint(c, Offset(-tp.width / 2, -tp.height / 2));
    c.restore();
  }

  void _paintWord(Canvas c, _Word w) {
    final k = (1.6 - w.t * 1.33).clamp(0.0, 1.0);
    final size = 34 * (w.t < 0.15 ? 0.5 + w.t / 0.3 : 1.0);
    TextPainter tp(Paint? stroke) => TextPainter(
          text: TextSpan(
            text: w.text,
            style: fredoka(size,
                color: const Color(0xFFFFEB3B).withOpacity(k), foreground: stroke),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
    final fill = tp(null);
    final x = (w.x - fill.width / 2)
        .clamp(6.0, math.max(6.0, _viewW - fill.width - 6))
        .toDouble();
    final at = Offset(x, w.y - w.t * 40 - fill.height / 2);
    tp(Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 7
          ..strokeJoin = StrokeJoin.round
          ..color = const Color(0xFF3E2723).withOpacity(k))
        .paint(c, at);
    fill.paint(c, at);
  }

  void _paintItem(Canvas c, _Item it) {
    c.save();
    c.translate(it.x, _groundY - it.y);
    if (it.smashed && it.since > 2) {
      c.scale(((2.6 - it.since) / 0.6).clamp(0.0, 1.0));
    }
    paintToy(c, it.toy, it.color, squashed: it.smashed);
    c.restore();
  }

  void _paintDino(Canvas c, _Dino d) {
    final hop = math.sin(d.phase).abs() * 5 + math.sin(d.jump * math.pi) * 40;
    c.save();
    c.translate(d.x, _groundY - hop);
    c.scale(d.dir, 1);
    paintBabyDino(c, d.color, d.phase);
    c.restore();
  }

  // ------------------------------------------------------------- widgets

  void _wash() {
    if (_leaving) return;
    _leaving = true;
    Navigator.of(context).pushReplacement(MaterialPageRoute(
      builder: (_) => WashScreen(
        truck: widget.truck.paint,
        next: (_) => StadiumScreen(truck: widget.truck),
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LayoutBuilder(builder: (context, cons) {
        final size = cons.biggest;
        _unit = size.height / 360;
        _viewW = size.width / _unit;
        final toy = math.min(80.0 * _unit, size.width / 7.4);
        return Stack(
          children: [
            Positioned.fill(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onPanDown: (d) => _down(d.localPosition),
                onPanUpdate: (d) {
                  _idle = 0;
                  final p = d.localPosition / _unit;
                  if (p.dy > 120) _target = p.dx;
                },
                child: CustomPaint(painter: PaintWith(_paint)),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 5,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  for (final k in Toy.values)
                    _ToyButton(
                      key: Key('toy-${k.name}'),
                      toy: k,
                      size: toy,
                      onTap: () => _drop(k),
                    ),
                ],
              ),
            ),
            if (_idle > 5)
              HintHand(Offset(
                  size.width / 12 + (_t ~/ 2 % 6) * size.width / 6,
                  size.height - toy * 0.7 + 8 * math.sin(_t * 8))),
            Positioned(
              left: 12,
              top: 10,
              child: BigButton(
                size: 60,
                color: const Color(0xFFFF7043),
                icon: Icons.home_rounded,
                onTap: () {
                  if (_leaving) return;
                  _leaving = true;
                  Navigator.of(context).pop();
                },
              ),
            ),
            Positioned(
              right: 12,
              top: 10,
              child: BigButton(
                key: const Key('wash'),
                size: 68,
                color: const Color(0xFF29B6F6),
                icon: Icons.local_car_wash_rounded,
                onTap: _wash,
              ),
            ),
          ],
        );
      }),
    );
  }
}

class _ToyButton extends StatefulWidget {
  const _ToyButton({
    super.key,
    required this.toy,
    required this.size,
    required this.onTap,
  });

  final Toy toy;
  final double size;
  final VoidCallback onTap;

  @override
  State<_ToyButton> createState() => _ToyButtonState();
}

class _ToyButtonState extends State<_ToyButton> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    // Works on touch-down, so quick or sloppy taps still count.
    return Listener(
      onPointerDown: (_) {
        setState(() => _down = true);
        widget.onTap();
      },
      onPointerUp: (_) => setState(() => _down = false),
      onPointerCancel: (_) => setState(() => _down = false),
      child: AnimatedScale(
        scale: _down ? 0.88 : 1,
        duration: const Duration(milliseconds: 90),
        child: Container(
          width: widget.size,
          height: widget.size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: const Color(0xFFFFF8E1),
            border: Border.all(color: Colors.white, width: 4),
            boxShadow: const [
              BoxShadow(color: Colors.black38, blurRadius: 5, offset: Offset(0, 4)),
            ],
          ),
          child: CustomPaint(
            painter: PaintWith((c, s) {
              c.translate(s.width / 2, s.height * 0.76);
              final k = s.width / (widget.toy == Toy.car ? 124 : 78);
              c.scale(k);
              if (widget.toy == Toy.car) c.translate(0, -8);
              paintToy(c, widget.toy, const Color(0xFFE57373));
            }),
          ),
        ),
      ),
    );
  }
}

// ----------------------------------------------------------- toy pictures

/// Draws a toy standing on the point (0, 0).
void paintToy(Canvas c, Toy toy, Color color, {bool squashed = false}) {
  Paint f(Color k) => Paint()..color = k;
  Paint s(Color k, double w) => Paint()
    ..color = k
    ..style = PaintingStyle.stroke
    ..strokeWidth = w
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;
  switch (toy) {
    case Toy.car:
      paintJunkCar(c, -52, 0, 104, 48, color, squash: squashed ? 0.34 : 1);
    case Toy.melon:
      if (squashed) {
        c.drawOval(const Rect.fromLTRB(-40, -9, 40, 5), f(const Color(0xFFEF5350)));
        c.drawArc(const Rect.fromLTRB(-34, -18, -4, 8), 0, math.pi, true,
            f(const Color(0xFF2E7D32)));
        c.drawArc(const Rect.fromLTRB(6, -18, 36, 8), 0, math.pi, true,
            f(const Color(0xFF2E7D32)));
        for (var i = 0; i < 5; i++) {
          c.drawCircle(Offset(-24 + i * 12.0, -4 + (i % 2) * 4), 2, f(Colors.black));
        }
        return;
      }
      const r = Rect.fromLTRB(-28, -46, 28, 0);
      c.drawOval(r, f(const Color(0xFF66BB6A)));
      c.save();
      c.clipPath(Path()..addOval(r));
      for (var i = -2; i <= 2; i++) {
        c.drawPath(
          Path()
            ..moveTo(i * 13.0, -48)
            ..quadraticBezierTo(i * 20.0 + 5, -23, i * 13.0, 2),
          s(const Color(0xFF2E7D32), 5),
        );
      }
      c.restore();
      c.drawOval(r, s(const Color(0xFF1B5E20), 2.5));
    case Toy.donut:
      if (squashed) c.scale(1.35, 0.3);
      paintDonut(c, const Offset(0, -26), 26);
    case Toy.duck:
      c.drawOval(const Rect.fromLTRB(-28, -30, 20, 0), f(const Color(0xFFFFD600)));
      c.drawPath(
        Path()..addPolygon(const [Offset(-24, -22), Offset(-36, -34), Offset(-16, -28)], true),
        f(const Color(0xFFFFD600)),
      );
      c.drawCircle(const Offset(12, -38), 15, f(const Color(0xFFFFEB3B)));
      c.drawOval(const Rect.fromLTRB(22, -40, 40, -29), f(const Color(0xFFFF7043)));
      c.drawCircle(const Offset(16, -42), 3.5, f(Colors.black));
      c.drawCircle(const Offset(17, -43), 1.2, f(Colors.white));
      c.drawArc(const Rect.fromLTRB(-18, -26, 6, -8), 0.2, 2.6, false,
          s(const Color(0xFFF9A825), 3));
    case Toy.present:
      if (squashed) c.scale(1.3, 0.2);
      c.drawRRect(RRect.fromLTRBR(-24, -38, 24, 0, const Radius.circular(5)),
          f(const Color(0xFFAB47BC)));
      c.drawRect(const Rect.fromLTRB(-5, -38, 5, 0), f(const Color(0xFFFFEB3B)));
      c.drawRRect(RRect.fromLTRBR(-28, -46, 28, -34, const Radius.circular(4)),
          f(const Color(0xFFBA68C8)));
      c.drawRect(const Rect.fromLTRB(-5, -46, 5, -34), f(const Color(0xFFFFEB3B)));
      c.drawOval(const Rect.fromLTRB(-18, -60, 0, -45), s(const Color(0xFFFFEB3B), 5));
      c.drawOval(const Rect.fromLTRB(0, -60, 18, -45), s(const Color(0xFFFFEB3B), 5));
    case Toy.egg:
      if (squashed) {
        for (final x in [-18.0, 14.0]) {
          c.drawPath(
            Path()
              ..addPolygon([
                Offset(x - 15, 0), Offset(x - 17, -14), Offset(x - 8, -7),
                Offset(x, -16), Offset(x + 8, -7), Offset(x + 16, -13), Offset(x + 13, 0),
              ], true),
            f(const Color(0xFFFFF8E1)),
          );
        }
        return;
      }
      final egg = Path()
        ..moveTo(0, -56)
        ..cubicTo(20, -56, 27, -26, 23, -14)
        ..cubicTo(18, 5, -18, 5, -23, -14)
        ..cubicTo(-27, -26, -20, -56, 0, -56)
        ..close();
      c.drawPath(egg, f(const Color(0xFFFFF8E1)));
      c.save();
      c.clipPath(egg);
      for (final o in const [
        Offset(-12, -36), Offset(10, -42), Offset(14, -18), Offset(-6, -14), Offset(-22, -20)
      ]) {
        c.drawCircle(o, 6, f(const Color(0xFF81C784)));
      }
      c.restore();
      c.drawPath(egg, s(const Color(0xFFBCA98A), 2.5));
  }
}

/// A round, friendly baby dinosaur looking right, standing on (0, 0).
void paintBabyDino(Canvas c, Color color, double phase) {
  final body = Paint()..color = color;
  final dark = Paint()..color = shade(color, -0.2);
  final step = math.sin(phase) * 5;
  c.drawPath(
    Path()
      ..moveTo(-8, -24)
      ..quadraticBezierTo(-28, -20, -36, -28)
      ..quadraticBezierTo(-28, -4, -6, -8)
      ..close(),
    body,
  );
  for (final (x, d) in [(-7.0, step), (7.0, -step)]) {
    c.drawRRect(
        RRect.fromLTRBR(x - 6 + d, -10, x + 7 + d, 0, const Radius.circular(5)), dark);
  }
  for (final o in const [Offset(-16, -30), Offset(-9, -40), Offset(-2, -50)]) {
    c.drawPath(
        Path()..addPolygon([o + const Offset(-7, 3), o + const Offset(-6, -9), o + const Offset(5, -2)], true),
        Paint()..color = const Color(0xFFFFC107));
  }
  c.drawOval(const Rect.fromLTRB(-18, -38, 16, -4), body);
  c.drawOval(const Rect.fromLTRB(-4, -30, 14, -6),
      Paint()..color = Colors.white.withOpacity(0.55));
  c.drawRRect(RRect.fromLTRBR(-8, -58, 28, -32, const Radius.circular(13)), body);
  c.drawCircle(const Offset(12, -48), 5.5, Paint()..color = Colors.white);
  c.drawCircle(const Offset(13.5, -48), 3, Paint()..color = Colors.black);
  c.drawArc(
      const Rect.fromLTRB(10, -46, 26, -35),
      0.3,
      2.0,
      false,
      Paint()
        ..color = const Color(0xFF3E2723)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2);
  // Part of the eggshell is still on his head.
  c.drawPath(
    Path()
      ..addPolygon(const [
        Offset(-9, -53), Offset(-4, -48), Offset(1, -54), Offset(6, -49),
        Offset(12, -55), Offset(8, -66), Offset(-3, -67),
      ], true),
    Paint()..color = const Color(0xFFFFF8E1),
  );
}
