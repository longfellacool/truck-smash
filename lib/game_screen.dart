import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'progress.dart';
import 'scenery.dart';
import 'sfx.dart';
import 'smash_screen.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';

enum Stage { build, bolt, paint }

const double _topBar = 76;

const List<Color> paintColors = [
  Color(0xFFE53935),
  Color(0xFFFF9800),
  Color(0xFFFFEB3B),
  Color(0xFF43A047),
  Color(0xFF1E88E5),
  Color(0xFF8E24AA),
  Color(0xFFEC407A),
  Color(0xFF212121),
  Color(0xFFFAFAFA),
];

/// Build it, bolt it, paint it. Then off to smash.
class GameScreen extends StatefulWidget {
  const GameScreen({super.key, required this.levelIndex});

  final int levelIndex;

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _Piece {
  _Piece(this.spec);

  final PartSpec spec;
  Offset pos = Offset.zero;
  double scale = 0.5;
  Offset trayPos = Offset.zero;
  double trayScale = 0.5;
  bool placed = false;
  PartSpec? slot;
  double squash = 0;
}

class _Bolt {
  _Bolt(this.at);

  final Offset at;
  double progress = 0;
  double shown = 0;

  bool get tight => progress >= 1;
}

class _Splash {
  _Splash(this.from, this.to, this.origin);

  final Color from;
  final Color to;
  final Offset origin;
  double t = 0;
}

class _GameScreenState extends State<GameScreen>
    with SingleTickerProviderStateMixin {
  late final TruckLevel level = truckLevels[widget.levelIndex];
  final math.Random _rnd = math.Random();
  late final List<_Piece> _pieces = [for (final p in level.parts) _Piece(p)];
  late final List<_Piece> _trayOrder = [..._pieces]..shuffle(_rnd);
  late final List<_Piece> _zOrder = [..._trayOrder];
  final Map<String, Color> _colors = {};
  final Map<String, _Splash> _splashes = {};
  final List<Particle> _particles = [];
  final List<_Bolt> _bolts = [];

  Stage _stage = Stage.build;
  late final Ticker _ticker;
  double _last = 0;
  double _t = 0;
  double _idle = 0;

  Size? _size;
  Rect? _tray;
  bool _inited = false;
  double _s = 1;
  double _goalS = 1;
  Offset _origin = Offset.zero;
  Offset _goalOrigin = Offset.zero;

  _Piece? _drag;
  Offset _touch = Offset.zero;
  Offset _grab = Offset.zero;
  _Bolt? _activeBolt;
  double _lastAngle = 0;
  Color _brush = paintColors.first;
  double _aliveT = -1;
  String? _banner;
  double _bannerT = 0;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _brush = paintColors.firstWhere((c) => c.value != level.color.value,
        orElse: () => paintColors.first);
    _ticker = createTicker(_tick)..start();
    _showBanner('Build your truck!');
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- layout

  Offset _toScreen(Offset truckPoint) => _origin + truckPoint * _s;
  Offset _toTruck(Offset screen) => (screen - _origin) / _s;

  Rect _truckArea(Size size) {
    final h = size.height - _topBar - 10;
    return switch (_stage) {
      Stage.build => Rect.fromLTWH(10, _topBar, size.width * 0.62 - 10, h),
      Stage.bolt => Rect.fromLTWH(size.width * 0.12, _topBar, size.width * 0.76, h),
      Stage.paint => Rect.fromLTWH(10, _topBar, size.width * 0.70 - 10, h),
    };
  }

  void _layout(Size size) {
    final a = _truckArea(size);
    _goalS = math.min(a.width / kTruckW, a.height / kTruckH) * 0.94;
    _goalOrigin =
        Offset(a.center.dx - kTruckW / 2 * _goalS, a.bottom - kTruckH * _goalS);

    final tray = Rect.fromLTWH(size.width * 0.62 + 6, _topBar,
        size.width * 0.38 - 16, size.height - _topBar - 10);
    _tray = tray;
    final rows = <List<_Piece>>[];
    for (final p in _trayOrder) {
      final canShare = !p.spec.isWide &&
          rows.isNotEmpty &&
          rows.last.length == 1 &&
          !rows.last.first.spec.isWide;
      if (canShare) {
        rows.last.add(p);
      } else {
        rows.add([p]);
      }
    }
    final rowH = tray.height / rows.length;
    for (var r = 0; r < rows.length; r++) {
      final row = rows[r];
      final cellW = tray.width / row.length;
      for (var i = 0; i < row.length; i++) {
        final p = row[i];
        p.trayPos =
            Offset(tray.left + cellW * (i + 0.5), tray.top + rowH * (r + 0.5));
        p.trayScale = math.min(
          _goalS,
          math.min(cellW * 0.84 / p.spec.rect.width,
              rowH * 0.8 / p.spec.rect.height),
        );
      }
    }
  }

  void _ensureLayout(Size size) {
    if (_size == size) return;
    _size = size;
    _layout(size);
    if (!_inited) {
      _inited = true;
      _s = _goalS;
      _origin = _goalOrigin;
      for (final p in _pieces) {
        p.pos = p.trayPos;
        p.scale = p.trayScale;
      }
    }
  }

  // ------------------------------------------------------------ game loop

  void _tick(Duration elapsed) {
    final now = elapsed.inMicroseconds / 1e6;
    final dt = (now - _last).clamp(0.0, 0.05).toDouble();
    _last = now;
    _t += dt;
    _idle += dt;
    _bannerT += dt;
    double ease(double rate) => 1 - math.exp(-rate * dt);

    final e8 = ease(8);
    _s += (_goalS - _s) * e8;
    _origin = Offset.lerp(_origin, _goalOrigin, e8)!;
    if (_drag != null) {
      _grab = Offset.lerp(_grab, const Offset(0, -24), ease(6))!;
    }

    for (final p in _pieces) {
      Offset goal;
      double goalScale;
      var rate = 14.0;
      if (p.placed) {
        goal = _toScreen(p.slot!.center);
        goalScale = _s;
        rate = 30;
      } else if (identical(p, _drag)) {
        goal = _touch + _grab;
        goalScale = _s;
        rate = 35;
      } else {
        goal = p.trayPos;
        goalScale = p.trayScale;
      }
      p.pos = Offset.lerp(p.pos, goal, ease(rate))!;
      p.scale += (goalScale - p.scale) * ease(12);
      if (p.squash > 0) p.squash = math.max(0.0, p.squash - dt * 2.5);
    }

    for (final b in _bolts) {
      b.shown += (b.progress - b.shown) * ease(14);
    }
    _splashes.removeWhere((key, s) {
      s.t += dt * 2.2;
      return s.t >= 1;
    });
    _particles.removeWhere((p) => !p.step(dt));

    if (_aliveT >= 0) {
      _aliveT += dt;
      if (_aliveT > 0.3 && _aliveT < 2.1 && _rnd.nextDouble() < 0.45) _puff();
      if (_aliveT > 2.4) {
        _aliveT = -1;
        _enterPaint();
      }
    }
    setState(() {});
  }

  double get _bounce {
    if (_aliveT < 0.3) return 0;
    final k = (1 - (_aliveT - 0.3) / 2.1).clamp(0.0, 1.0);
    return math.sin(_aliveT * 18) * 7 * k;
  }

  void _puff() {
    final hasPipe = level.parts.contains(Parts.exhaust);
    final from = _toScreen(hasPipe ? const Offset(179, 8) : const Offset(18, 156));
    final v = hasPipe
        ? Offset(-30 + _rnd.nextDouble() * 40, -110 - _rnd.nextDouble() * 60)
        : Offset(-120 - _rnd.nextDouble() * 60, -20 - _rnd.nextDouble() * 30);
    _particles.add(Particle(
      p: from,
      v: v,
      color: Colors.grey.shade600,
      life: 0.9,
      size: 6 + _rnd.nextDouble() * 5,
      gravity: -40,
      grow: 1.8,
    ));
  }

  void _burst(Offset at,
      {int n = 14, List<Color> colors = confettiColors, bool stars = false}) {
    for (var i = 0; i < n; i++) {
      final a = _rnd.nextDouble() * math.pi * 2;
      final sp = 120 + _rnd.nextDouble() * 260;
      _particles.add(Particle(
        p: at,
        v: Offset(math.cos(a), math.sin(a)) * sp - const Offset(0, 140),
        color: colors[_rnd.nextInt(colors.length)],
        life: 0.6 + _rnd.nextDouble() * 0.5,
        size: stars ? 6 + _rnd.nextDouble() * 6 : 4 + _rnd.nextDouble() * 5,
        star: stars,
      ));
    }
  }

  void _showBanner(String text) {
    _banner = text;
    _bannerT = 0;
  }

  double get _bannerOpacity {
    if (_banner == null) return 0;
    if (_bannerT < 0.25) return _bannerT / 0.25;
    if (_bannerT < 2.0) return 1;
    return math.max(0.0, 1 - (_bannerT - 2.0) / 0.4);
  }

  // ------------------------------------------------------------- stages

  void _enterBolt() {
    if (_stage != Stage.build) return;
    setState(() {
      _stage = Stage.bolt;
      _bolts
        ..clear()
        ..addAll([
          for (final p in level.parts)
            if (p.kind == PartKind.wheel) _Bolt(p.center),
          _Bolt(const Offset(62, 128)),
          _Bolt(const Offset(354, 128)),
        ]);
      final size = _size;
      if (size != null) _layout(size);
      _idle = 0;
      _showBanner('Tighten the bolts!');
    });
  }

  void _startAlive() {
    if (_aliveT >= 0 || _stage != Stage.bolt) return;
    _aliveT = 0;
    HapticFeedback.heavyImpact();
    Future.delayed(const Duration(milliseconds: 300), () {
      if (mounted) Sfx.play('rev');
    });
    _showBanner('VROOM!');
  }

  void _enterPaint() {
    setState(() {
      _stage = Stage.paint;
      final size = _size;
      if (size != null) _layout(size);
      _idle = 0;
      _showBanner('Paint it!');
    });
  }

  void _go() {
    if (_leaving) return;
    _leaving = true;
    Progress.saveColors(widget.levelIndex, _colors);
    Navigator.of(context).pushReplacement(MaterialPageRoute(
      builder: (_) => SmashScreen(
        levelIndex: widget.levelIndex,
        colors: Map.of(_colors),
      ),
    ));
  }

  // ------------------------------------------------------------- input

  bool _slotTaken(PartSpec t) =>
      _pieces.any((o) => o.placed && identical(o.slot, t));

  void _onPanDown(DragDownDetails d) {
    _idle = 0;
    final pos = d.localPosition;
    if (_stage == Stage.build && _drag == null) {
      _Piece? hit;
      for (final p in _zOrder.reversed) {
        if (p.placed) continue;
        final r = Rect.fromCenter(
          center: p.pos,
          width: p.spec.rect.width * p.scale,
          height: p.spec.rect.height * p.scale,
        ).inflate(18);
        if (r.contains(pos)) {
          hit = p;
          break;
        }
      }
      if (hit != null) {
        _drag = hit;
        _touch = pos;
        _grab = hit.pos - pos;
        _zOrder
          ..remove(hit)
          ..add(hit);
        Sfx.play('pop');
        HapticFeedback.selectionClick();
      }
    } else if (_stage == Stage.bolt) {
      final b = _boltAt(pos);
      if (b != null) {
        _activeBolt = b;
        _lastAngle = _angleTo(b, pos);
      }
    }
  }

  void _onPanUpdate(DragUpdateDetails d) {
    _idle = 0;
    final pos = d.localPosition;
    if (_drag != null) _touch = pos;
    if (_stage == Stage.paint) _paintAt(pos, fromDrag: true);
    final b = _activeBolt;
    if (b != null) {
      final a = _angleTo(b, pos);
      var da = a - _lastAngle;
      while (da > math.pi) {
        da -= 2 * math.pi;
      }
      while (da < -math.pi) {
        da += 2 * math.pi;
      }
      _lastAngle = a;
      _advanceBolt(b, da.abs() / (2 * math.pi) * 0.9 + d.delta.distance * 0.002);
    }
  }

  void _onPanEnd() {
    final p = _drag;
    if (p != null) {
      _drag = null;
      _drop(p);
    }
    _activeBolt = null;
  }

  void _onTapUp(TapUpDetails d) {
    _idle = 0;
    final pos = d.localPosition;
    if (_stage == Stage.bolt) {
      final b = _boltAt(pos);
      if (b != null) _advanceBolt(b, 0.34);
    } else if (_stage == Stage.paint) {
      _paintAt(pos);
    }
  }

  void _drop(_Piece p) {
    PartSpec? best;
    var bestD = double.infinity;
    for (final t in level.parts) {
      if (!partsCompatible(p.spec, t) || _slotTaken(t)) continue;
      final d = (p.pos - _toScreen(t.center)).distance;
      final reach = 60 + (t.rect.width + t.rect.height) * 0.25 * _s;
      if (d < reach && d < bestD) {
        best = t;
        bestD = d;
      }
    }
    if (best != null) {
      p.placed = true;
      p.slot = best;
      p.squash = 1;
      Sfx.play('clunk');
      HapticFeedback.mediumImpact();
      _burst(_toScreen(best.center), n: 10, stars: true);
      if (_pieces.every((x) => x.placed)) {
        Future.delayed(const Duration(milliseconds: 250), () {
          if (mounted) Sfx.play('yay');
        });
        Future.delayed(const Duration(milliseconds: 1100), () {
          if (mounted) Voice.cheerBuild();
        });
        Future.delayed(const Duration(milliseconds: 2600), () {
          if (mounted) _enterBolt();
        });
      }
    } else {
      Sfx.play('boing', volume: 0.5);
    }
  }

  double get _boltR => math.max(15.0, 12 * _s);

  _Bolt? _boltAt(Offset pos) {
    _Bolt? best;
    var bestD = double.infinity;
    for (final b in _bolts) {
      if (b.tight) continue;
      final d = (_toScreen(b.at) - pos).distance;
      if (d < math.max(48.0, _boltR * 2.2) && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best;
  }

  double _angleTo(_Bolt b, Offset pos) {
    final v = pos - _toScreen(b.at);
    return math.atan2(v.dy, v.dx);
  }

  void _advanceBolt(_Bolt b, double amount) {
    if (b.tight || _stage != Stage.bolt) return;
    final before = (b.progress * 4).floor();
    b.progress = math.min(1.0, b.progress + amount);
    final after = (b.progress * 4).floor();
    if (b.tight) {
      Sfx.play('ding');
      HapticFeedback.mediumImpact();
      _burst(_toScreen(b.at), n: 12, stars: true);
      if (identical(_activeBolt, b)) _activeBolt = null;
      if (_bolts.every((x) => x.tight)) _startAlive();
    } else if (after > before) {
      Sfx.play('ratchet');
      HapticFeedback.selectionClick();
    }
  }

  void _paintAt(Offset pos, {bool fromDrag = false}) {
    final pt = _toTruck(pos);
    final placed = _pieces.where((p) => p.placed).toList()
      ..sort((a, b) => b.slot!.layer.compareTo(a.slot!.layer));
    for (final p in placed) {
      final slot = p.slot!;
      if (!slot.paintable || !slot.hit(pt)) continue;
      final old = _colors[slot.id] ?? defaultPartColor(level, slot);
      if (old.value == _brush.value) {
        if (!fromDrag) p.squash = 0.6;
        return;
      }
      _colors[slot.id] = _brush;
      _splashes[slot.id] = _Splash(old, _brush, pt);
      Sfx.play('splat');
      HapticFeedback.lightImpact();
      _burst(pos, n: 12, colors: [_brush]);
      return;
    }
  }

  // ------------------------------------------------------------ drawing

  void _paintScene(Canvas c, Size size) {
    final tray = _tray;
    if (_stage == Stage.build && tray != null) {
      final r = RRect.fromRectAndRadius(tray, const Radius.circular(26));
      c.drawRRect(r, Paint()..color = Colors.white.withOpacity(0.35));
      c.drawRRect(
        r,
        Paint()
          ..color = Colors.white.withOpacity(0.8)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4,
      );
    }

    c.drawOval(
      Rect.fromCenter(
        center: _toScreen(kTruckGroundPoint),
        width: 380 * _s,
        height: 22 * _s,
      ),
      Paint()..color = Colors.black.withOpacity(0.15),
    );

    if (_stage == Stage.build) {
      final targets = [...level.parts]
        ..sort((a, b) => a.layer.compareTo(b.layer));
      for (final t in targets) {
        if (_slotTaken(t)) continue;
        final d = _drag;
        final hot = d != null && partsCompatible(d.spec, t);
        final pulse = 0.5 + 0.5 * math.sin(_t * (hot ? 9 : 3));
        final color = hot
            ? Colors.white.withOpacity(0.55 + 0.3 * pulse)
            : Colors.black.withOpacity(0.16 + 0.06 * pulse);
        c.save();
        c.translate(_origin.dx, _origin.dy);
        c.scale(_s);
        c.saveLayer(t.rect.inflate(30),
            Paint()..colorFilter = ColorFilter.mode(color, BlendMode.srcIn));
        paintPart(c, t, Colors.grey);
        c.restore();
        c.restore();
      }
    }

    final placed = _pieces.where((p) => p.placed).toList()
      ..sort((a, b) => a.slot!.layer.compareTo(b.slot!.layer));
    final bounce = _bounce;
    for (final p in placed) {
      _paintPiece(c, p, bounce: bounce);
    }
    for (final p in _zOrder) {
      if (p.placed || identical(p, _drag)) continue;
      _paintPiece(c, p);
    }
    final d = _drag;
    if (d != null) {
      c.save();
      c.translate(d.pos.dx + 8, d.pos.dy + 16);
      c.scale(d.scale);
      c.translate(-d.spec.center.dx, -d.spec.center.dy);
      c.saveLayer(
        d.spec.rect.inflate(30),
        Paint()
          ..colorFilter = ColorFilter.mode(
              Colors.black.withOpacity(0.22), BlendMode.srcIn),
      );
      paintPart(c, d.spec, Colors.grey);
      c.restore();
      c.restore();
      _paintPiece(c, d);
    }

    if (_stage == Stage.bolt) {
      for (final b in _bolts) {
        _paintBolt(c, b);
      }
      final ab = _activeBolt;
      if (ab != null) _paintWrench(c, ab);
    }

    for (final p in _particles) {
      p.paint(c);
    }
  }

  void _paintPiece(Canvas c, _Piece p, {double bounce = 0}) {
    final slot = p.slot;
    final key = slot?.id ?? p.spec.id;
    final color = _colors[key] ?? defaultPartColor(level, slot ?? p.spec);
    final isWheel = p.spec.kind == PartKind.wheel;
    final wheelAngle =
        isWheel && _aliveT >= 0 ? math.sin(_aliveT * 30) * 0.06 : 0.0;
    final wobble = 0.16 * math.sin(p.squash * math.pi * 3) * p.squash;
    c.save();
    c.translate(p.pos.dx, p.pos.dy + (isWheel ? 0 : bounce * p.scale));
    c.scale(p.scale * (1 + wobble), p.scale * (1 - wobble));
    c.translate(-p.spec.center.dx, -p.spec.center.dy);
    final sp = slot == null ? null : _splashes[slot.id];
    if (sp == null) {
      paintPart(c, p.spec, color, wheelAngle: wheelAngle);
    } else {
      paintPart(c, p.spec, sp.from, wheelAngle: wheelAngle);
      final o = sp.origin - slot!.center + p.spec.center;
      final k = 1 - (1 - sp.t) * (1 - sp.t);
      c.save();
      c.clipPath(Path()..addOval(Rect.fromCircle(center: o, radius: 20 + k * 420)));
      paintPart(c, p.spec, sp.to, wheelAngle: wheelAngle);
      c.restore();
    }
    c.restore();
  }

  void _paintBolt(Canvas c, _Bolt b) {
    final o = _toScreen(b.at);
    final pr = b.shown.clamp(0.0, 1.0);
    final r = _boltR * (1.45 - 0.45 * pr);
    if (!b.tight) {
      final pulse = 0.5 + 0.5 * math.sin(_t * 6);
      c.drawCircle(
        o,
        r * (1.7 + 0.25 * pulse),
        Paint()..color = const Color(0xFFFFEB3B).withOpacity(0.25 + 0.3 * pulse),
      );
    }
    c.drawCircle(o + Offset(r * 0.15, r * 0.3 * (1 - pr) + 2), r,
        Paint()..color = Colors.black.withOpacity(0.25));
    final hex = Path();
    for (var i = 0; i < 6; i++) {
      final a = pr * math.pi * 5 + i * math.pi / 3;
      final pt = o + Offset(math.cos(a), math.sin(a)) * r;
      if (i == 0) {
        hex.moveTo(pt.dx, pt.dy);
      } else {
        hex.lineTo(pt.dx, pt.dy);
      }
    }
    hex.close();
    c.drawPath(
      hex,
      Paint()
        ..shader = const RadialGradient(
          colors: [Color(0xFFFAFAFA), Color(0xFF9E9E9E)],
        ).createShader(
            Rect.fromCircle(center: o - Offset(r * 0.3, r * 0.3), radius: r * 1.6)),
    );
    c.drawPath(
      hex,
      Paint()
        ..color = const Color(0xFF616161)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
    c.drawCircle(o, r * 0.42, Paint()..color = const Color(0xFF757575));
    if (b.tight) {
      c.drawCircle(o, r * 0.42, Paint()..color = const Color(0xFF66BB6A));
    }
  }

  void _paintWrench(Canvas c, _Bolt b) {
    final o = _toScreen(b.at);
    final r = _boltR * 1.45;
    c.save();
    c.translate(o.dx, o.dy);
    c.rotate(b.shown * math.pi * 5 + math.pi / 6);
    c.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(r * 1.0, -r * 0.38, r * 3.8, r * 0.76),
        Radius.circular(r * 0.38),
      ),
      Paint()..color = const Color(0xFFE53935),
    );
    c.drawCircle(
      Offset.zero,
      r * 1.22,
      Paint()
        ..color = const Color(0xFFB0BEC5)
        ..style = PaintingStyle.stroke
        ..strokeWidth = r * 0.42,
    );
    c.restore();
  }

  Offset? _hint() {
    if (_idle < 3.0 || _drag != null || _aliveT >= 0 || _leaving) return null;
    final k = ((_idle - 3.0) % 2.2) / 2.2;
    final tap = Offset(0, 8 * math.sin(k * math.pi * 6).abs());
    switch (_stage) {
      case Stage.build:
        for (final p in _trayOrder) {
          if (p.placed) continue;
          final target = level.parts.firstWhere(
            (t) => partsCompatible(p.spec, t) && !_slotTaken(t),
            orElse: () => p.spec,
          );
          final e = Curves.easeInOut.transform((k * 1.4).clamp(0.0, 1.0));
          return Offset.lerp(p.pos, _toScreen(target.center), e);
        }
        return null;
      case Stage.bolt:
        for (final b in _bolts) {
          if (!b.tight) return _toScreen(b.at) + tap;
        }
        return null;
      case Stage.paint:
        return _toScreen(const Offset(120, 130)) + tap;
    }
  }

  // ------------------------------------------------------------- widgets

  Widget _blob(Color c, double d) {
    final selected = c.value == _brush.value;
    return GestureDetector(
      onTap: () {
        setState(() => _brush = c);
        Sfx.play('tap');
        _idle = 0;
      },
      child: AnimatedScale(
        scale: selected ? 1.12 : 1,
        duration: const Duration(milliseconds: 150),
        child: Container(
          width: d,
          height: d,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: c,
            border: Border.all(
              color: selected ? Colors.white : Colors.black12,
              width: selected ? 5 : 2,
            ),
            boxShadow: const [
              BoxShadow(color: Colors.black26, blurRadius: 4, offset: Offset(0, 3)),
            ],
          ),
          child: selected
              ? Icon(
                  Icons.check_rounded,
                  size: d * 0.5,
                  color: c.computeLuminance() > 0.6 ? Colors.black54 : Colors.white,
                )
              : null,
        ),
      ),
    );
  }

  Widget _palette(Size size) {
    final w = size.width * 0.28;
    final goSize = math.min(84.0, size.height * 0.2);
    final blob = math.max(
      30.0,
      math.min((w - 40) / 3, (size.height - _topBar - goSize - 60) / 3) - 8,
    );
    return Positioned(
      right: 10,
      top: _topBar,
      bottom: 10,
      width: w,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: Colors.white.withOpacity(0.4),
          borderRadius: BorderRadius.circular(26),
          border: Border.all(color: Colors.white.withOpacity(0.8), width: 4),
        ),
        child: Column(
          children: [
            Expanded(
              child: Center(
                child: Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [for (final c in paintColors) _blob(c, blob)],
                ),
              ),
            ),
            BigButton(
              size: goSize,
              color: const Color(0xFF43A047),
              label: 'GO!',
              onTap: _go,
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: LayoutBuilder(builder: (context, cons) {
        final size = cons.biggest;
        _ensureLayout(size);
        final hint = _hint();
        return Stack(
          children: [
            Positioned.fill(
              child: CustomPaint(painter: SceneryPainter(time: _t)),
            ),
            Positioned.fill(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onPanDown: _onPanDown,
                onPanUpdate: _onPanUpdate,
                onPanEnd: (_) => _onPanEnd(),
                onPanCancel: _onPanEnd,
                onTapUp: _onTapUp,
                child: CustomPaint(painter: _GamePainter(this)),
              ),
            ),
            if (_stage == Stage.paint) _palette(size),
            if (hint != null)
              Positioned(
                left: hint.dx - 26,
                top: hint.dy - 4,
                child: const IgnorePointer(
                  child: Icon(
                    Icons.touch_app_rounded,
                    size: 64,
                    color: Colors.white,
                    shadows: [Shadow(color: Colors.black45, blurRadius: 6)],
                  ),
                ),
              ),
            Positioned(
              left: 12,
              top: 10,
              child: BigButton(
                size: 56,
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
              top: 10,
              left: 0,
              right: 0,
              child: IgnorePointer(
                child: Center(child: StageBar(current: _stage.index)),
              ),
            ),
            if (_bannerOpacity > 0)
              Positioned(
                top: size.height * 0.22,
                left: 0,
                right: 0,
                child: IgnorePointer(
                  child: Opacity(
                    opacity: _bannerOpacity,
                    child: Center(
                      child: Transform.scale(
                        scale: 0.8 + 0.2 * _bannerOpacity,
                        child: OutlinedText(_banner ?? '',
                            size: math.min(56.0, size.height * 0.13)),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      }),
    );
  }
}

class _GamePainter extends CustomPainter {
  _GamePainter(this.game);

  final _GameScreenState game;

  @override
  void paint(Canvas canvas, Size size) => game._paintScene(canvas, size);

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => true;
}
