import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'my_truck.dart';
import 'progress.dart';
import 'scenery.dart';
import 'sfx.dart';
import 'stadium_screen.dart';
import 'ui.dart';
import 'voice.dart';

/// Make your own monster truck, give it a silly name, take it to the show.
class GarageScreen extends StatefulWidget {
  const GarageScreen({super.key});

  @override
  State<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends State<GarageScreen>
    with SingleTickerProviderStateMixin {
  final math.Random _rnd = math.Random();
  int _slot = Progress.mySlot.clamp(0, kMyTruckSlots - 1);
  late final List<MyTruck> _crew = [
    for (var i = 0; i < kMyTruckSlots; i++) MyTruck.load(i)
  ];
  late final Ticker _ticker;
  int _tab = 0;
  double _t = 0;
  double _hop = 0;
  bool _busy = false;

  MyTruck get _truck => _crew[_slot];

  static const _tabs = [
    (Icons.palette_rounded, Color(0xFFEC407A)),
    (Icons.auto_awesome_rounded, Color(0xFFFFA726)),
    (Icons.visibility_rounded, Color(0xFF66BB6A)),
    (Icons.rocket_launch_rounded, Color(0xFF42A5F5)),
    (Icons.donut_large_rounded, Color(0xFFAB47BC)),
  ];

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((e) {
      final now = e.inMicroseconds / 1e6;
      final dt = (now - _t).clamp(0.0, 0.05).toDouble();
      _hop = math.max(0.0, _hop - dt * 2.2);
      setState(() => _t = now);
    })
      ..start();
    Voice.say('Make your own monster truck!');
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  void _changed(String sound) {
    _hop = 1;
    Sfx.play(sound);
    HapticFeedback.lightImpact();
    _truck.save(_slot);
  }

  void _sayName() => Voice.say('${_truck.name}!');

  void _pickSlot(int i) {
    setState(() {
      _slot = i;
      _hop = 1;
    });
    Progress.saveMySlot(i);
    Sfx.play('honk', volume: 0.7);
    _sayName();
  }

  Future<void> _typeName() async {
    if (_busy) return;
    _busy = true;
    var text = _truck.customName;
    final name = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Type a truck name',
            style: fredoka(24, color: const Color(0xFF4E342E))),
        content: TextFormField(
          initialValue: text,
          autofocus: true,
          maxLength: 18,
          textCapitalization: TextCapitalization.words,
          onChanged: (v) => text = v,
          onFieldSubmitted: (v) => Navigator.of(context).pop(v),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    _busy = false;
    if (!mounted || name == null) return;
    setState(() => _truck.customName = name.trim());
    _changed('ding');
    _sayName();
  }

  Future<void> _show() async {
    if (_busy) return;
    _busy = true;
    Progress.saveMySlot(_slot);
    Sfx.play('rev');
    await Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => StadiumScreen(truck: _truck.copy())));
    _busy = false;
  }

  int get _count => switch (_tab) {
        0 => myTruckColors.length,
        1 => TruckPattern.values.length,
        2 => TruckFace.values.length,
        3 => TruckTop.values.length,
        _ => TruckWheels.values.length,
      };

  int _selected(MyTruck t) => switch (_tab) {
        0 => t.color,
        1 => t.pattern.index,
        2 => t.face.index,
        3 => t.top.index,
        _ => t.wheels.index,
      };

  void _apply(MyTruck t, int i) {
    switch (_tab) {
      case 0:
        t.color = i;
      case 1:
        t.pattern = TruckPattern.values[i];
      case 2:
        t.face = TruckFace.values[i];
      case 3:
        t.top = TruckTop.values[i];
      default:
        t.wheels = TruckWheels.values[i];
    }
  }

  Widget _option(int i, double w, double h) {
    final on = _selected(_truck) == i;
    final sample = _truck.copy();
    _apply(sample, i);
    return GestureDetector(
      key: Key('option-$i'),
      onTap: () {
        setState(() => _apply(_truck, i));
        _changed(_tab < 2 ? 'splat' : 'clunk');
      },
      child: Container(
        width: w,
        height: h,
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          color: _tab == 0 ? myTruckColors[i] : Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
              color: on ? const Color(0xFF43A047) : Colors.white, width: on ? 6 : 3),
          boxShadow: const [
            BoxShadow(color: Colors.black26, blurRadius: 4, offset: Offset(0, 3)),
          ],
        ),
        child: _tab == 0
            ? (on
                ? const Icon(Icons.check_rounded, color: Colors.white, size: 34,
                    shadows: [Shadow(color: Colors.black54, blurRadius: 4)])
                : null)
            : CustomPaint(
                size: Size.infinite,
                painter: MyTruckPainter(sample,
                    shadow: false,
                    focus: switch (_tab) {
                      1 => const Rect.fromLTRB(14, 30, 408, 170),
                      2 => const Rect.fromLTRB(276, 66, 410, 164),
                      3 => const Rect.fromLTRB(0, -18, 320, 112),
                      _ => const Rect.fromLTRB(38, 138, 172, 272),
                    }),
              ),
      ),
    );
  }

  Widget _word(String text, Color color, VoidCallback onTap) {
    return GestureDetector(
      onTap: onTap,
      onLongPress: _typeName,
      child: Container(
        height: 54,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 18),
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(27),
          border: Border.all(color: Colors.white, width: 4),
          boxShadow: const [
            BoxShadow(color: Colors.black26, blurRadius: 4, offset: Offset(0, 3)),
          ],
        ),
        child: Text(text, style: fredoka(24)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      resizeToAvoidBottomInset: false,
      body: _Zoomed(child: LayoutBuilder(builder: (context, cons) {
        final size = cons.biggest;
        final panelW = math.max(300.0, size.width * 0.42);
        final gridW = panelW - 74;
        final cols = _count > 6 ? 3 : 2;
        final rows = (_count / cols).ceil();
        final gridH = size.height - 28 - 100;
        final cw = (gridW - 10 * (cols + 1)) / cols;
        final ch = (gridH - 10 * (rows + 1)) / rows;
        final t = _truck;
        return Stack(
          children: [
            Positioned.fill(child: CustomPaint(painter: SceneryPainter(time: _t))),
            Positioned(
              left: 72,
              top: 74,
              width: size.width - panelW - 92,
              bottom: 16,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () {
                  _hop = 1;
                  Sfx.play('honk');
                },
                child: CustomPaint(
                  painter: MyTruckPainter(t,
                      time: _t, hop: (math.sin(_hop * math.pi * 2).abs()) * 26 * _hop),
                ),
              ),
            ),
            Positioned(
              left: 76,
              top: 14,
              width: size.width - panelW - 96,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: t.customName.isNotEmpty
                      ? [
                          _word(t.customName, const Color(0xFF7E57C2), _sayName),
                        ]
                      : [
                          _word(firstNames[t.first], const Color(0xFFFF7043), () {
                            setState(() =>
                                t.first = (t.first + 1) % firstNames.length);
                            _changed('bubble');
                            _sayName();
                          }),
                          const SizedBox(width: 8),
                          _word(lastNames[t.last], const Color(0xFF7E57C2), () {
                            setState(
                                () => t.last = (t.last + 1) % lastNames.length);
                            _changed('bubble');
                            _sayName();
                          }),
                        ],
                ),
              ),
            ),
            Positioned(
              left: 10,
              top: 10,
              child: BigButton(
                size: 56,
                color: const Color(0xFFFF7043),
                icon: Icons.home_rounded,
                onTap: () {
                  if (!_busy) Navigator.of(context).pop();
                },
              ),
            ),
            for (var i = 0; i < kMyTruckSlots; i++)
              Positioned(
                left: 10,
                top: 84 + i * ((size.height - 96) / 3).clamp(60.0, 84.0),
                child: GestureDetector(
                  onTap: () => _pickSlot(i),
                  child: Container(
                    width: 60,
                    height: 56,
                    padding: const EdgeInsets.all(3),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(i == _slot ? 1 : 0.6),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                          color: i == _slot
                              ? const Color(0xFF43A047)
                              : Colors.white,
                          width: 4),
                    ),
                    child: CustomPaint(
                        painter: MyTruckPainter(_crew[i], shadow: false)),
                  ),
                ),
              ),
            Positioned(
              right: 10,
              top: 14,
              bottom: 14,
              width: panelW,
              child: Container(
                decoration: BoxDecoration(
                  color: Colors.white.withOpacity(0.5),
                  borderRadius: BorderRadius.circular(26),
                  border: Border.all(color: Colors.white, width: 4),
                ),
                child: Row(
                  children: [
                    SizedBox(
                      width: 62,
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                        children: [
                          for (var i = 0; i < _tabs.length; i++)
                            GestureDetector(
                              key: Key('tab-$i'),
                              behavior: HitTestBehavior.opaque,
                              onTap: () {
                                setState(() => _tab = i);
                                Sfx.play('tap');
                              },
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 150),
                                width: 54,
                                height: 54,
                                decoration: BoxDecoration(
                                  color: i == _tab ? _tabs[i].$2 : Colors.white,
                                  shape: BoxShape.circle,
                                  border:
                                      Border.all(color: _tabs[i].$2, width: 4),
                                ),
                                child: Icon(_tabs[i].$1,
                                    size: 30,
                                    color:
                                        i == _tab ? Colors.white : _tabs[i].$2),
                              ),
                            ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Column(
                        children: [
                          Expanded(
                            child: Center(
                              child: Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                alignment: WrapAlignment.center,
                                children: [
                                  for (var i = 0; i < _count; i++)
                                    _option(i, cw, ch),
                                ],
                              ),
                            ),
                          ),
                          SizedBox(
                            height: 92,
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                              children: [
                                BigButton(
                                  key: const Key('shuffle'),
                                  size: 70,
                                  color: const Color(0xFFFFA726),
                                  icon: Icons.casino_rounded,
                                  onTap: () {
                                    setState(() => t.shuffle(_rnd));
                                    _changed('mega');
                                  },
                                ),
                                BigButton(
                                  key: const Key('show'),
                                  size: 82,
                                  color: const Color(0xFF43A047),
                                  label: 'GO!',
                                  onTap: _show,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      })),
    );
  }
}

/// Makes everything bigger on tablets, so buttons stay easy to hit.
class _Zoomed extends StatelessWidget {
  const _Zoomed({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, cons) {
      final s = cons.biggest;
      final k = math.max(1.0, math.min(s.height / 400, s.width / 740));
      return SizedBox.expand(
        child: FittedBox(
          child: SizedBox(width: s.width / k, height: s.height / k, child: child),
        ),
      );
    });
  }
}
