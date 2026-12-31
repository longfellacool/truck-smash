import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'progress.dart';
import 'scenery.dart';
import 'sfx.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';

enum PuzzleScene { jump, crush, ramp, flag }

class PuzzleLevel {
  const PuzzleLevel({
    required this.name,
    required this.cols,
    required this.rows,
    required this.truck,
    required this.scene,
  });

  final String name;
  final int cols;
  final int rows;
  final int truck;
  final PuzzleScene scene;

  int get pieces => cols * rows;
}

/// Puzzles come after the six trucks and get more pieces each time.
const List<PuzzleLevel> puzzleLevels = [
  PuzzleLevel(name: 'Big Jump', cols: 2, rows: 2, truck: 0, scene: PuzzleScene.jump),
  PuzzleLevel(name: 'Car Crusher', cols: 3, rows: 2, truck: 4, scene: PuzzleScene.crush),
  PuzzleLevel(name: 'Ramp Rider', cols: 3, rows: 3, truck: 3, scene: PuzzleScene.ramp),
  PuzzleLevel(name: 'Victory Lap', cols: 4, rows: 3, truck: 5, scene: PuzzleScene.flag),
];

/// Stars for puzzles are saved after the trucks' stars.
int puzzleProgressIndex(int i) => truckLevels.length + i;

const Size kPuzzleImageSize = Size(900, 600);

final Map<int, ui.Image> _imageCache = {};

/// Loads the 3D photos for the puzzles. Without them the drawn ones are used.
Future<void> loadPuzzlePhotos() async {
  for (var i = 0; i < puzzleLevels.length; i++) {
    try {
      final data = await rootBundle.load('assets/pics/puzzle_$i.jpg');
      final codec = await ui.instantiateImageCodec(data.buffer.asUint8List(),
          targetWidth: kPuzzleImageSize.width.toInt(),
          targetHeight: kPuzzleImageSize.height.toInt());
      _imageCache[i] = (await codec.getNextFrame()).image;
    } catch (_) {}
  }
}

/// The puzzle picture, drawn once and kept.
ui.Image puzzleImage(int index) {
  return _imageCache.putIfAbsent(index, () {
    final rec = ui.PictureRecorder();
    final c = Canvas(rec, Offset.zero & kPuzzleImageSize);
    paintPuzzleScene(c, kPuzzleImageSize, puzzleLevels[index]);
    return rec.endRecording().toImageSync(
        kPuzzleImageSize.width.toInt(), kPuzzleImageSize.height.toInt());
  });
}

// ------------------------------------------------------------ the pictures

void paintPuzzleScene(Canvas c, Size size, PuzzleLevel p) {
  SceneryPainter(time: p.truck * 7.0).paint(c, size);
  final w = size.width;
  final h = size.height;
  final gy = h * 0.8;
  final ts = h / 600 * 0.95;
  final truck = truckLevels[p.truck];

  void drawTruck(double x, double lift, double tilt, {double wheel = 0}) {
    c.save();
    c.translate(x, gy - lift);
    c.rotate(tilt);
    c.scale(ts);
    c.translate(-kTruckGroundPoint.dx, -kTruckGroundPoint.dy);
    paintTruck(c, truck, const {}, wheelAngle: wheel);
    c.restore();
  }

  void shadow(double x, double width) {
    c.drawOval(
      Rect.fromCenter(center: Offset(x, gy + 4), width: width, height: 16),
      Paint()..color = Colors.black.withOpacity(0.18),
    );
  }

  switch (p.scene) {
    case PuzzleScene.jump:
      _ramp(c, w * 0.02, gy, w * 0.2, h * 0.12);
      paintJunkCar(c, w * 0.36, gy, w * 0.15, h * 0.1, const Color(0xFF7986CB));
      paintJunkCar(c, w * 0.53, gy, w * 0.15, h * 0.1, const Color(0xFF8D6E63));
      shadow(w * 0.52, w * 0.3);
      drawTruck(w * 0.52, h * 0.3, -0.18, wheel: 0.5);
      _speedLines(c, Offset(w * 0.2, gy - h * 0.5), h);
    case PuzzleScene.crush:
      paintJunkCar(c, w * 0.29, gy, w * 0.22, h * 0.12, const Color(0xFF90A4AE),
          squash: 0.35);
      paintJunkCar(c, w * 0.74, gy, w * 0.18, h * 0.11, const Color(0xFFE57373));
      shadow(w * 0.4, w * 0.4);
      drawTruck(w * 0.4, h * 0.045, 0);
      _stars(c, Offset(w * 0.4, gy - h * 0.06), w * 0.25, h);
    case PuzzleScene.ramp:
      _ramp(c, w * 0.24, gy, w * 0.42, h * 0.2);
      paintJunkCar(c, w * 0.78, gy, w * 0.16, h * 0.1, const Color(0xFF4DB6AC));
      drawTruck(w * 0.47, h * 0.2 * (0.23 / 0.42), -math.atan2(h * 0.2, w * 0.42),
          wheel: 1.0);
    case PuzzleScene.flag:
      _flag(c, w * 0.84, gy, h);
      shadow(w * 0.44, w * 0.42);
      drawTruck(w * 0.44, 0, 0);
      final rnd = math.Random(4);
      for (var i = 0; i < 50; i++) {
        c.drawCircle(
          Offset(rnd.nextDouble() * w, rnd.nextDouble() * h * 0.55),
          3 + rnd.nextDouble() * 5,
          Paint()..color = confettiColors[rnd.nextInt(confettiColors.length)],
        );
      }
  }
}

void _ramp(Canvas c, double left, double gy, double w, double h) {
  final path = Path()
    ..moveTo(left, gy)
    ..lineTo(left + w, gy - h)
    ..lineTo(left + w, gy)
    ..close();
  c.drawPath(path, Paint()..color = const Color(0xFFBCAAA4));
  final a = Offset(left, gy);
  final b = Offset(left + w, gy - h);
  c.drawLine(a, b, Paint()
    ..color = const Color(0xFFFFD600)
    ..strokeWidth = 10
    ..strokeCap = StrokeCap.round);
  final dash = Paint()
    ..color = const Color(0xFF212121)
    ..strokeWidth = 10;
  for (var k = 0; k < 6; k++) {
    c.drawLine(Offset.lerp(a, b, k / 6)!, Offset.lerp(a, b, k / 6 + 1 / 12)!, dash);
  }
  c.drawPath(
    path,
    Paint()
      ..color = const Color(0xFF5D4037)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3,
  );
}

void paintJunkCar(Canvas c, double l, double gy, double w, double h, Color color,
    {double squash = 1}) {
  final cx = l + w / 2;
  c.save();
  c.translate(cx, gy);
  c.scale(1 + 0.14 * (1 - squash), squash);
  c.translate(-cx, -gy);
  final top = gy - h;
  final dark = shade(color, -0.3);
  final outline = Paint()
    ..color = dark
    ..style = PaintingStyle.stroke
    ..strokeWidth = 3;
  final cabin = Path()
    ..moveTo(l + w * 0.2, top + h * 0.46)
    ..lineTo(l + w * 0.32, top + h * 0.04)
    ..lineTo(l + w * 0.7, top + h * 0.04)
    ..lineTo(l + w * 0.84, top + h * 0.46)
    ..close();
  c.drawPath(cabin, Paint()..color = shade(color, -0.06));
  c.drawPath(
    Path()
      ..moveTo(l + w * 0.28, top + h * 0.42)
      ..lineTo(l + w * 0.36, top + h * 0.14)
      ..lineTo(l + w * 0.66, top + h * 0.14)
      ..lineTo(l + w * 0.76, top + h * 0.42)
      ..close(),
    Paint()..color = squash < 1 ? const Color(0xFF90A4AE) : const Color(0xFFB3E5FC),
  );
  c.drawPath(cabin, outline);
  final lower =
      RRect.fromLTRBR(l, top + h * 0.42, l + w, gy - h * 0.18, const Radius.circular(12));
  c.drawRRect(lower, Paint()..color = color);
  c.drawRRect(lower, outline);
  for (final wx in [l + w * 0.22, l + w * 0.78]) {
    c.drawCircle(Offset(wx, gy - h * 0.2), h * 0.2, Paint()..color = const Color(0xFF263238));
    c.drawCircle(Offset(wx, gy - h * 0.2), h * 0.08, Paint()..color = const Color(0xFF9E9E9E));
  }
  c.restore();
}

void _flag(Canvas c, double x, double gy, double h) {
  final poleH = h * 0.5;
  c.drawRect(Rect.fromLTWH(x - 4, gy - poleH, 8, poleH),
      Paint()..color = const Color(0xFF616161));
  final cell = h * 0.04;
  for (var col = 0; col < 5; col++) {
    for (var row = 0; row < 3; row++) {
      c.drawRect(
        Rect.fromLTWH(x + 4 + col * cell, gy - poleH + row * cell, cell, cell),
        Paint()..color = (row + col).isEven ? const Color(0xFF212121) : Colors.white,
      );
    }
  }
  c.drawCircle(Offset(x, gy - poleH - 6), 9, Paint()..color = const Color(0xFFFFC107));
}

void _speedLines(Canvas c, Offset o, double h) {
  final p = Paint()
    ..color = Colors.white.withOpacity(0.8)
    ..strokeWidth = 6
    ..strokeCap = StrokeCap.round;
  for (var i = 0; i < 4; i++) {
    final y = o.dy + i * h * 0.05;
    c.drawLine(Offset(o.dx - 60 + i * 12, y), Offset(o.dx + 30 + i * 12, y), p);
  }
}

void _stars(Canvas c, Offset center, double spread, double h) {
  final rnd = math.Random(9);
  for (var i = 0; i < 7; i++) {
    final o = center +
        Offset((rnd.nextDouble() - 0.5) * spread * 2, -rnd.nextDouble() * h * 0.25);
    c.drawPath(starPath(o, 10 + rnd.nextDouble() * 10),
        Paint()..color = const Color(0xFFFFD54F));
  }
}

// ------------------------------------------------------------ jigsaw shapes

/// Builds jigsaw piece outlines (in picture coordinates).
List<Path> _cutPieces(int cols, int rows, Size size, math.Random rnd) {
  final cw = size.width / cols;
  final ch = size.height / rows;
  final k = math.min(cw, ch);
  // +1: the piece above/left has a knob sticking out; -1: a hole.
  final hEdge = List.generate(rows, (_) => List.generate(cols, (_) => rnd.nextBool() ? 1 : -1));
  final vEdge = List.generate(rows, (_) => List.generate(cols, (_) => rnd.nextBool() ? 1 : -1));

  void side(Path p, Offset a, Offset b, int sign) {
    if (sign == 0) {
      p.lineTo(b.dx, b.dy);
      return;
    }
    final d = b - a;
    final len = d.distance;
    final dir = d / len;
    final n = Offset(dir.dy, -dir.dx);
    Offset pt(double t, double hgt) => a + dir * (t * len) + n * (hgt * k * sign);
    final p1 = pt(0.36, 0);
    p.lineTo(p1.dx, p1.dy);
    final c1 = pt(0.42, 0.1);
    final c2 = pt(0.28, 0.26);
    final m = pt(0.5, 0.26);
    p.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, m.dx, m.dy);
    final c3 = pt(0.72, 0.26);
    final c4 = pt(0.58, 0.1);
    final p2 = pt(0.64, 0);
    p.cubicTo(c3.dx, c3.dy, c4.dx, c4.dy, p2.dx, p2.dy);
    p.lineTo(b.dx, b.dy);
  }

  final result = <Path>[];
  for (var r = 0; r < rows; r++) {
    for (var c = 0; c < cols; c++) {
      final tl = Offset(c * cw, r * ch);
      final tr = Offset((c + 1) * cw, r * ch);
      final br = Offset((c + 1) * cw, (r + 1) * ch);
      final bl = Offset(c * cw, (r + 1) * ch);
      final top = r == 0 ? 0 : -hEdge[r - 1][c];
      final right = c == cols - 1 ? 0 : vEdge[r][c];
      final bottom = r == rows - 1 ? 0 : hEdge[r][c];
      final left = c == 0 ? 0 : -vEdge[r][c - 1];
      final p = Path()..moveTo(tl.dx, tl.dy);
      side(p, tl, tr, top);
      side(p, tr, br, right);
      side(p, br, bl, bottom);
      side(p, bl, tl, left);
      p.close();
      result.add(p);
    }
  }
  return result;
}

// ------------------------------------------------------------ the screen

class PuzzleScreen extends StatefulWidget {
  const PuzzleScreen({super.key, required this.puzzleIndex});

  final int puzzleIndex;

  @override
  State<PuzzleScreen> createState() => _PuzzleScreenState();
}

class _Pc {
  _Pc(this.r, this.c, this.path, this.home);

  final int r;
  final int c;
  final Path path;
  final Offset home; // cell centre in picture coordinates
  Offset pos = Offset.zero;
  double scale = 0.3;
  Offset trayPos = Offset.zero;
  double trayScale = 0.3;
  bool placed = false;
  double squash = 0;
}

class _PuzzleScreenState extends State<PuzzleScreen>
    with SingleTickerProviderStateMixin {
  late final PuzzleLevel puzzle = puzzleLevels[widget.puzzleIndex];
  late final ui.Image _img = puzzleImage(widget.puzzleIndex);
  final math.Random _rnd = math.Random();
  late List<_Pc> _pieces;
  late List<_Pc> _trayOrder;
  late List<_Pc> _zOrder;
  final List<Particle> _particles = [];
  late final Ticker _ticker;
  double _last = 0;
  double _t = 0;
  double _idle = 0;

  Size? _size;
  Rect? _tray;
  double _s = 1;
  Offset _origin = Offset.zero;

  _Pc? _drag;
  Offset _touch = Offset.zero;
  Offset _grab = Offset.zero;
  bool _done = false;
  double _doneT = 0;
  bool _leaving = false;

  double get _cw => kPuzzleImageSize.width / puzzle.cols;
  double get _ch => kPuzzleImageSize.height / puzzle.rows;

  @override
  void initState() {
    super.initState();
    _setup();
    _ticker = createTicker(_tick)..start();
  }

  void _setup() {
    final paths = _cutPieces(puzzle.cols, puzzle.rows, kPuzzleImageSize, _rnd);
    _pieces = [
      for (var r = 0; r < puzzle.rows; r++)
        for (var c = 0; c < puzzle.cols; c++)
          _Pc(r, c, paths[r * puzzle.cols + c],
              Offset((c + 0.5) * _cw, (r + 0.5) * _ch)),
    ];
    _trayOrder = [..._pieces]..shuffle(_rnd);
    _zOrder = [..._trayOrder];
    _done = false;
    _doneT = 0;
    _drag = null;
    _idle = 0;
    _particles.clear();
    final size = _size;
    if (size != null) {
      _layout(size);
      for (final p in _pieces) {
        p.pos = p.trayPos;
        p.scale = p.trayScale;
      }
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  Offset _toScreen(Offset pic) => _origin + pic * _s;

  void _layout(Size size) {
    const top = 76.0;
    final board = Rect.fromLTWH(14, top, size.width * 0.62 - 14, size.height - top - 14);
    _s = math.min(board.width / kPuzzleImageSize.width,
        board.height / kPuzzleImageSize.height);
    _origin = board.center -
        Offset(kPuzzleImageSize.width / 2, kPuzzleImageSize.height / 2) * _s;
    final tray = Rect.fromLTWH(
        size.width * 0.62 + 6, top, size.width * 0.38 - 16, size.height - top - 12);
    _tray = tray;
    final n = _trayOrder.length;
    final cols = n <= 4 ? 2 : 3;
    final rows = (n / cols).ceil();
    final cellW = tray.width / cols;
    final cellH = tray.height / rows;
    final ts = math.min(
      _s,
      math.min(cellW / (_cw * 1.55), cellH / (_ch * 1.55)),
    );
    for (var i = 0; i < n; i++) {
      final p = _trayOrder[i];
      p.trayPos = Offset(
        tray.left + cellW * (i % cols + 0.5),
        tray.top + cellH * (i ~/ cols + 0.5),
      );
      p.trayScale = ts;
    }
  }

  void _ensureLayout(Size size) {
    if (_size == size) return;
    final first = _size == null;
    _size = size;
    _layout(size);
    if (first) {
      for (final p in _pieces) {
        p.pos = p.trayPos;
        p.scale = p.trayScale;
      }
    }
  }

  void _tick(Duration elapsed) {
    final now = elapsed.inMicroseconds / 1e6;
    final dt = (now - _last).clamp(0.0, 0.05).toDouble();
    _last = now;
    _t += dt;
    _idle += dt;
    double ease(double rate) => 1 - math.exp(-rate * dt);
    if (_drag != null) {
      _grab = Offset.lerp(_grab, const Offset(0, -20), ease(6))!;
    }
    for (final p in _pieces) {
      Offset goal;
      double goalScale;
      var rate = 14.0;
      if (p.placed) {
        goal = _toScreen(p.home);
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
    _particles.removeWhere((p) => !p.step(dt));
    if (_done) _doneT += dt;
    setState(() {});
  }

  // ------------------------------------------------------------- input

  void _onPanDown(DragDownDetails d) {
    _idle = 0;
    if (_done || _drag != null) return;
    final pos = d.localPosition;
    _Pc? hit;
    for (final p in _zOrder.reversed) {
      if (p.placed) continue;
      final r = Rect.fromCenter(
        center: p.pos,
        width: _cw * p.scale * 1.3,
        height: _ch * p.scale * 1.3,
      ).inflate(10);
      if (r.contains(pos)) {
        hit = p;
        break;
      }
    }
    if (hit == null) return;
    _drag = hit;
    _touch = pos;
    _grab = hit.pos - pos;
    _zOrder
      ..remove(hit)
      ..add(hit);
    Sfx.play('pop');
    HapticFeedback.selectionClick();
  }

  void _onPanUpdate(DragUpdateDetails d) {
    _idle = 0;
    if (_drag != null) _touch = d.localPosition;
  }

  void _onPanEnd() {
    final p = _drag;
    if (p == null) return;
    _drag = null;
    final home = _toScreen(p.home);
    final reach = math.max(44.0, math.min(_cw, _ch) * _s * 0.45);
    if ((p.pos - home).distance < reach) {
      p.placed = true;
      p.squash = 1;
      Sfx.play('clunk');
      HapticFeedback.mediumImpact();
      _burst(home, 10);
      if (_pieces.every((x) => x.placed)) _finish();
    } else {
      Sfx.play('boing', volume: 0.5);
    }
  }

  void _burst(Offset at, int n) {
    for (var i = 0; i < n; i++) {
      final a = _rnd.nextDouble() * math.pi * 2;
      final sp = 120 + _rnd.nextDouble() * 260;
      _particles.add(Particle(
        p: at,
        v: Offset(math.cos(a), math.sin(a)) * sp - const Offset(0, 140),
        color: confettiColors[_rnd.nextInt(confettiColors.length)],
        life: 0.7 + _rnd.nextDouble() * 0.6,
        size: 6 + _rnd.nextDouble() * 6,
        star: true,
      ));
    }
  }

  void _finish() {
    _done = true;
    _doneT = 0;
    Progress.markDone(puzzleProgressIndex(widget.puzzleIndex));
    Future.delayed(const Duration(milliseconds: 300), () {
      if (!mounted) return;
      Sfx.play('yay');
      final size = _size;
      if (size != null) {
        for (var i = 0; i < 4; i++) {
          _burst(Offset(size.width * (0.15 + i * 0.15), size.height * 0.4), 14);
        }
      }
    });
    Future.delayed(const Duration(milliseconds: 1200), () {
      if (mounted) Voice.say('Great job, $kPlayerName! You finished the puzzle!');
    });
  }

  // ------------------------------------------------------------ drawing

  void _paintPiece(Canvas c, _Pc p, {bool shadow = false}) {
    final wob = 0.12 * math.sin(p.squash * math.pi * 3) * p.squash;
    c.save();
    c.translate(p.pos.dx + (shadow ? 8 : 0), p.pos.dy + (shadow ? 14 : 0));
    c.scale(p.scale * (1 + wob), p.scale * (1 - wob));
    c.translate(-p.home.dx, -p.home.dy);
    if (shadow) {
      c.drawPath(p.path, Paint()..color = Colors.black.withOpacity(0.22));
    } else {
      c.save();
      c.clipPath(p.path);
      c.drawImage(_img, Offset.zero, Paint()..filterQuality = FilterQuality.medium);
      c.restore();
      c.drawPath(
        p.path,
        Paint()
          ..color = Colors.white.withOpacity(0.85)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5 / p.scale,
      );
    }
    c.restore();
  }

  void _paintScene(Canvas c, Size size) {
    final boardRect = Rect.fromLTWH(_origin.dx, _origin.dy,
        kPuzzleImageSize.width * _s, kPuzzleImageSize.height * _s);
    final board = RRect.fromRectAndRadius(boardRect.inflate(8), const Radius.circular(16));
    c.drawRRect(board.shift(const Offset(0, 6)), Paint()..color = Colors.black26);
    c.drawRRect(board, Paint()..color = Colors.white);

    c.save();
    c.translate(_origin.dx, _origin.dy);
    c.scale(_s);
    c.drawImage(_img, Offset.zero, Paint()..color = Colors.white.withOpacity(0.22));
    final slot = Paint()
      ..color = Colors.black.withOpacity(0.15)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2 / _s;
    for (final p in _pieces) {
      if (!p.placed) c.drawPath(p.path, slot);
    }
    c.restore();

    final tray = _tray;
    if (tray != null && !_done) {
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

    for (final p in _pieces) {
      if (p.placed) _paintPiece(c, p);
    }
    for (final p in _zOrder) {
      if (!p.placed && !identical(p, _drag)) _paintPiece(c, p);
    }
    final d = _drag;
    if (d != null) {
      _paintPiece(c, d, shadow: true);
      _paintPiece(c, d);
    }

    if (_done) {
      // Fade in the whole picture so the seams disappear.
      final k = (_doneT / 0.8).clamp(0.0, 1.0);
      c.save();
      c.translate(_origin.dx, _origin.dy);
      c.scale(_s);
      c.drawImage(_img, Offset.zero, Paint()..color = Colors.white.withOpacity(k));
      c.restore();
    }

    for (final p in _particles) {
      p.paint(c);
    }
  }

  Offset? _hint() {
    if (_idle < 3.0 || _drag != null || _done) return null;
    final k = ((_idle - 3.0) % 2.2) / 2.2;
    for (final p in _trayOrder) {
      if (p.placed) continue;
      final e = Curves.easeInOut.transform((k * 1.4).clamp(0.0, 1.0));
      return Offset.lerp(p.pos, _toScreen(p.home), e);
    }
    return null;
  }

  // ------------------------------------------------------------ widgets

  void _home() {
    if (_leaving) return;
    _leaving = true;
    Navigator.of(context).pop();
  }

  void _next() {
    if (_leaving) return;
    _leaving = true;
    Navigator.of(context).pushReplacement(MaterialPageRoute(
      builder: (_) => PuzzleScreen(puzzleIndex: widget.puzzleIndex + 1),
    ));
  }

  Widget _endButtons(Size size) {
    final hasNext = widget.puzzleIndex + 1 < puzzleLevels.length;
    return Positioned(
      right: 20,
      top: 76,
      bottom: 20,
      width: size.width * 0.38 - 30,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          OutlinedText('GREAT JOB!', size: math.min(44.0, size.height * 0.1)),
          const SizedBox(height: 6),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (var i = 0; i < 3; i++)
                Icon(Icons.star_rounded,
                    color: const Color(0xFFFFC107),
                    size: math.min(54.0, size.height * 0.12)),
            ],
          ),
          const SizedBox(height: 14),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 16,
            runSpacing: 12,
            children: [
              BigButton(
                size: 66,
                color: const Color(0xFFFF7043),
                icon: Icons.home_rounded,
                onTap: _home,
              ),
              BigButton(
                size: 66,
                color: const Color(0xFF42A5F5),
                icon: Icons.replay_rounded,
                onTap: () => setState(_setup),
              ),
              if (hasNext)
                BigButton(
                  size: 80,
                  color: const Color(0xFF43A047),
                  icon: Icons.arrow_forward_rounded,
                  onTap: _next,
                ),
            ],
          ),
        ],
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
                child: CustomPaint(painter: _PuzzlePainter(this)),
              ),
            ),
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
                onTap: _home,
              ),
            ),
            Positioned(
              top: 14,
              left: 0,
              right: 0,
              child: IgnorePointer(
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.55),
                      borderRadius: BorderRadius.circular(30),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.extension_rounded,
                            color: Color(0xFF7E57C2), size: 30),
                        const SizedBox(width: 8),
                        Text('${puzzle.pieces}',
                            style: fredoka(28, color: const Color(0xFF4E342E))),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            if (_done && _doneT > 1.0) _endButtons(size),
          ],
        );
      }),
    );
  }
}

class _PuzzlePainter extends CustomPainter {
  _PuzzlePainter(this.game);

  final _PuzzleScreenState game;

  @override
  void paint(Canvas canvas, Size size) => game._paintScene(canvas, size);

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => true;
}
