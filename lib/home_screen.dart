import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'game_screen.dart';
import 'garage_screen.dart';
import 'my_truck.dart';
import 'progress.dart';
import 'puzzle_screen.dart';
import 'scenery.dart';
import 'sfx.dart';
import 'stadium_screen.dart';
import 'trucks.dart';
import 'ui.dart';
import 'updater.dart';
import 'world_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _anim = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 4),
  )..repeat();

  String? _updateUrl;

  @override
  void initState() {
    super.initState();
    Updater.checkForUpdate().then((url) {
      if (mounted && url != null) setState(() => _updateUrl = url);
    });
  }

  /// null = not started, 0..1 = downloading.
  double? _updateProgress;
  bool _updateFailed = false;

  Future<void> _installUpdate() async {
    final url = _updateUrl;
    if (url == null || _updateProgress != null) return;
    setState(() {
      _updateProgress = 0;
      _updateFailed = false;
    });
    final path = await Updater.download(url, (p) {
      if (mounted) setState(() => _updateProgress = p);
    });
    if (!mounted) return;
    final ok = path != null && await Updater.install(path);
    if (!mounted) return;
    setState(() {
      _updateProgress = null;
      _updateFailed = !ok;
    });
  }

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  Future<void> _open(int level) => _openFun(Progress.flat
      ? GameScreen(levelIndex: level)
      : WorldScreen(place: World.build, level: level));

  /// His own truck, photographed in 3D.
  ImageProvider? _myPhoto() {
    if (Progress.flat) return null;
    final slot = Progress.mySlot, photo = Progress.photo('truck_$slot');
    if (photo != null) return MemoryImage(photo);
    return Progress.myTruckData(slot) == null
        ? AssetImage('assets/pics/truck_$slot.jpg')
        : null;
  }

  Future<void> _openFun(Widget screen) async {
    Sfx.play('honk');
    await Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => screen));
    if (mounted) setState(() {});
  }

  Future<void> _openPuzzle(int puzzle) async {
    Sfx.play('pop');
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => PuzzleScreen(puzzleIndex: puzzle)),
    );
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: AnimatedBuilder(
        animation: _anim,
        builder: (context, _) {
          final t = _anim.value * 4;
          return Stack(
            children: [
              Positioned.fill(
                child: Progress.flat
                    ? CustomPaint(painter: SceneryPainter(time: t * 3))
                    : Transform.scale(
                        // A slow drift, like a camera waiting for him.
                        scale: 1.06 + 0.03 * math.sin(t * math.pi / 2),
                        child: Image.asset('assets/pics/home.jpg',
                            fit: BoxFit.cover),
                      ),
              ),
              SafeArea(
                child: LayoutBuilder(builder: (context, cons) {
                  final h = cons.maxHeight;
                  final titleSize = math.min(64.0, h * 0.15);
                  return Column(
                    children: [
                      SizedBox(height: h * 0.03),
                      Transform.rotate(
                        angle: math.sin(t * math.pi) * 0.02,
                        child: OutlinedText('TRUCK SMASH', size: titleSize),
                      ),
                      SizedBox(height: h * 0.03),
                      Expanded(
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          padding: EdgeInsets.fromLTRB(24, 4, 24, h * 0.06),
                          itemCount: 3 + truckLevels.length + puzzleLevels.length,
                          separatorBuilder: (_, __) => const SizedBox(width: 20),
                          itemBuilder: (context, k) {
                            if (k == 0) {
                              return _FunCard(
                                key: const Key('space-card'),
                                title: 'Space Smash',
                                icon: Icons.rocket_launch_rounded,
                                color: const Color(0xFF00A86B),
                                time: t,
                                picture: const AssetImage('assets/pics/space.jpg'),
                                truck: MyTruck.load(Progress.mySlot),
                                onTap: () =>
                                    _openFun(const WorldScreen(place: World.space)),
                              );
                            }
                            if (k == 1) {
                              return _FunCard(
                                key: const Key('garage-card'),
                                title: 'Make a Truck',
                                icon: Icons.build_circle_rounded,
                                color: const Color(0xFFFF7043),
                                time: t,
                                picture: _myPhoto(),
                                truck: MyTruck.load(Progress.mySlot),
                                onTap: () => _openFun(Progress.flat
                                    ? const GarageScreen()
                                    : const WorldScreen(place: World.garage)),
                              );
                            }
                            if (k == 2) {
                              return _FunCard(
                                key: const Key('stadium-card'),
                                title: 'Truck Show',
                                icon: Icons.stadium_rounded,
                                color: const Color(0xFFEC407A),
                                time: t,
                                night: true,
                                picture: Progress.flat
                                    ? null
                                    : const AssetImage('assets/pics/show.jpg'),
                                truck: MyTruck.load(Progress.mySlot),
                                onTap: () => _openFun(Progress.flat
                                    ? StadiumScreen(
                                        truck: MyTruck.load(Progress.mySlot))
                                    : const WorldScreen(place: World.show)),
                              );
                            }
                            final i = k - 3;
                            return i < truckLevels.length
                              ? _LevelCard(
                                  index: i,
                                  time: t,
                                  onTap: () => _open(i),
                                )
                              : _PuzzleCard(
                                  index: i - truckLevels.length,
                                  onTap: () => _openPuzzle(i - truckLevels.length),
                                );
                          },
                        ),
                      ),
                    ],
                  );
                }),
              ),
              if (_updateUrl != null)
                Positioned(
                  right: 14,
                  top: 12,
                  child: SafeArea(
                    child: _UpdatePill(
                      onHold: _installUpdate,
                      progress: _updateProgress,
                      failed: _updateFailed,
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

/// Grown-ups hold this for a second to download and install the newest build.
class _UpdatePill extends StatelessWidget {
  const _UpdatePill({
    required this.onHold,
    required this.progress,
    required this.failed,
  });

  final VoidCallback onHold;
  final double? progress;
  final bool failed;

  @override
  Widget build(BuildContext context) {
    final busy = progress != null;
    final title = busy
        ? 'Updating ${(progress! * 100).round()}%'
        : (failed ? 'Update failed' : 'New update!');
    final subtitle = busy
        ? 'Please wait...'
        : (failed ? 'Press and hold to try again' : 'Grown-ups: press and hold');
    return GestureDetector(
      onLongPress: busy ? null : onHold,
      child: Container(
        width: 230,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: failed ? const Color(0xFFE53935) : const Color(0xFF43A047),
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: Colors.white, width: 3),
          boxShadow: const [
            BoxShadow(color: Colors.black26, blurRadius: 6, offset: Offset(0, 3)),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.system_update_rounded, color: Colors.white, size: 26),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(title, style: fredoka(18)),
                      Text(subtitle, style: fredoka(12, weight: 500)),
                    ],
                  ),
                ),
              ],
            ),
            if (busy) ...[
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: LinearProgressIndicator(
                  value: progress! > 0 ? progress : null,
                  minHeight: 8,
                  color: Colors.white,
                  backgroundColor: Colors.white24,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _LevelCard extends StatelessWidget {
  Widget _photo() {
    final mine = Progress.photo('level_$index');
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: SizedBox.expand(
        child: Image(
          image: mine != null
              ? MemoryImage(mine)
              : AssetImage('assets/pics/level_$index.jpg') as ImageProvider,
          fit: BoxFit.cover,
          gaplessPlayback: true,
        ),
      ),
    );
  }

  const _LevelCard({
    required this.index,
    required this.time,
    required this.onTap,
  });

  final int index;
  final double time;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final level = truckLevels[index];
    final done = Progress.isDone(index);
    return LayoutBuilder(builder: (context, cons) {
      final h = cons.maxHeight;
      final w = h * 1.15;
      return GestureDetector(
        onTap: onTap,
        child: Container(
          width: w,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: level.color.withOpacity(0.9), width: 5),
            boxShadow: const [
              BoxShadow(color: Colors.black26, blurRadius: 10, offset: Offset(0, 6)),
            ],
          ),
          child: Stack(
            children: [
              Positioned.fill(
                child: Column(
                  children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(10, 18, 10, 0),
                        child: Progress.flat
                            ? CustomPaint(
                          size: Size.infinite,
                          painter: _CardTruckPainter(
                            level: level,
                            colors: Progress.colorsFor(index),
                            hop: math.max(0.0, math.sin((time + index * 0.6) * math.pi)) * 6,
                          ),
                        )
                            : _photo(),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Text(
                        level.name,
                        style: fredoka(math.min(22.0, h * 0.1),
                            color: const Color(0xFF4E342E)),
                      ),
                    ),
                  ],
                ),
              ),
              Positioned(
                left: 10,
                top: 10,
                child: Container(
                  width: 36,
                  height: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: level.color, shape: BoxShape.circle),
                  child: Text('${index + 1}', style: fredoka(20)),
                ),
              ),
              if (done)
                const Positioned(
                  right: 8,
                  top: 6,
                  child: Icon(Icons.star_rounded, color: Color(0xFFFFC107), size: 44),
                ),
            ],
          ),
        ),
      );
    });
  }
}

class _CardTruckPainter extends CustomPainter {
  _CardTruckPainter({required this.level, required this.colors, required this.hop});

  final TruckLevel level;
  final Map<String, Color> colors;
  final double hop;

  @override
  void paint(Canvas canvas, Size size) {
    final s = math.min(size.width / kTruckW, size.height / kTruckH);
    final ox = (size.width - kTruckW * s) / 2;
    final oy = (size.height - kTruckH * s) / 2;
    canvas.drawOval(
      Rect.fromCenter(
        center: Offset(size.width / 2, oy + 270 * s),
        width: 360 * s,
        height: 16 * s,
      ),
      Paint()..color = Colors.black.withOpacity(0.12),
    );
    canvas.save();
    canvas.translate(ox, oy - hop);
    canvas.scale(s);
    paintTruck(canvas, level, colors);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _CardTruckPainter old) => true;
}

class _PuzzleCard extends StatelessWidget {
  const _PuzzleCard({required this.index, required this.onTap});

  final int index;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final puzzle = puzzleLevels[index];
    final done = Progress.isDone(puzzleProgressIndex(index));
    const accent = Color(0xFF7E57C2);
    return LayoutBuilder(builder: (context, cons) {
      final h = cons.maxHeight;
      final w = h * 1.15;
      return GestureDetector(
        onTap: onTap,
        child: Container(
          width: w,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: accent, width: 5),
            boxShadow: const [
              BoxShadow(color: Colors.black26, blurRadius: 10, offset: Offset(0, 6)),
            ],
          ),
          child: Stack(
            children: [
              Positioned.fill(
                child: Column(
                  children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(12, 52, 12, 4),
                        child: CustomPaint(
                          size: Size.infinite,
                          painter: _PuzzleThumbPainter(
                            puzzleImage(index),
                            puzzle.cols,
                            puzzle.rows,
                          ),
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Text(
                        puzzle.name,
                        style: fredoka(math.min(22.0, h * 0.1),
                            color: const Color(0xFF4E342E)),
                      ),
                    ),
                  ],
                ),
              ),
              Positioned(
                left: 10,
                top: 10,
                child: Container(
                  width: 36,
                  height: 36,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(color: accent, shape: BoxShape.circle),
                  child: Text('${truckLevels.length + index + 1}', style: fredoka(20)),
                ),
              ),
              Positioned(
                left: 0,
                right: 0,
                top: 12,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.extension_rounded, color: accent, size: 28),
                    const SizedBox(width: 4),
                    Text('${puzzle.pieces}', style: fredoka(24, color: accent)),
                  ],
                ),
              ),
              if (done)
                const Positioned(
                  right: 8,
                  top: 6,
                  child: Icon(Icons.star_rounded, color: Color(0xFFFFC107), size: 44),
                ),
            ],
          ),
        ),
      );
    });
  }
}

class _PuzzleThumbPainter extends CustomPainter {
  _PuzzleThumbPainter(this.image, this.cols, this.rows);

  final ui.Image image;
  final int cols;
  final int rows;

  @override
  void paint(Canvas canvas, Size size) {
    final iw = image.width.toDouble();
    final ih = image.height.toDouble();
    final s = math.min(size.width / iw, size.height / ih);
    final dst = Rect.fromCenter(
      center: size.center(Offset.zero),
      width: iw * s,
      height: ih * s,
    );
    final rr = RRect.fromRectAndRadius(dst, const Radius.circular(10));
    canvas.save();
    canvas.clipRRect(rr);
    canvas.drawImageRect(image, Rect.fromLTWH(0, 0, iw, ih), dst,
        Paint()..filterQuality = FilterQuality.medium);
    final line = Paint()
      ..color = Colors.white
      ..strokeWidth = 2;
    for (var c = 1; c < cols; c++) {
      final x = dst.left + dst.width * c / cols;
      canvas.drawLine(Offset(x, dst.top), Offset(x, dst.bottom), line);
    }
    for (var r = 1; r < rows; r++) {
      final y = dst.top + dst.height * r / rows;
      canvas.drawLine(Offset(dst.left, y), Offset(dst.right, y), line);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _PuzzleThumbPainter old) => old.image != image;
}

/// Big card for the garage and the stadium.
class _FunCard extends StatelessWidget {
  const _FunCard({
    super.key,
    required this.title,
    required this.icon,
    required this.color,
    required this.time,
    required this.truck,
    required this.onTap,
    this.night = false,
    this.picture,
  });

  /// Shown instead of the drawn truck.
  final ImageProvider? picture;
  final String title;
  final IconData icon;
  final Color color;
  final double time;
  final MyTruck truck;
  final bool night;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, cons) {
      final h = cons.maxHeight;
      return GestureDetector(
        onTap: onTap,
        child: Container(
          width: h * 1.25,
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: night
                  ? const [Color(0xFF1A237E), Color(0xFF8E24AA)]
                  : const [Color(0xFFFFF176), Color(0xFFFFB74D)],
            ),
            borderRadius: BorderRadius.circular(28),
            image: picture == null
                ? null
                : DecorationImage(
                    image: picture!, fit: BoxFit.cover),
            border: Border.all(color: Colors.white, width: 6),
            boxShadow: const [
              BoxShadow(color: Colors.black38, blurRadius: 12, offset: Offset(0, 6)),
            ],
          ),
          child: Column(
            children: [
              Expanded(
                child: picture != null
                    ? const SizedBox.expand()
                    : CustomPaint(
                        size: Size.infinite,
                        painter: MyTruckPainter(truck,
                            time: time,
                            hop: math.sin(time * math.pi * 2).abs() *
                                (night ? 14 : 4)),
                      ),
              ),
              const SizedBox(height: 6),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
                  decoration: BoxDecoration(
                      color: color, borderRadius: BorderRadius.circular(22)),
                  child: Row(
                    children: [
                      Icon(icon, color: Colors.white, size: 28),
                      const SizedBox(width: 8),
                      Text(title, style: fredoka(24)),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    });
  }
}
