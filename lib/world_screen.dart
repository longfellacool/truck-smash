import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'game_screen.dart';
import 'garage_screen.dart';
import 'my_truck.dart';
import 'progress.dart';
import 'puzzle_screen.dart';
import 'sfx.dart';
import 'stadium_screen.dart';
import 'trucks.dart';
import 'ui.dart';
import 'voice.dart';

enum World { space, garage, show, build }

/// The 3D game: building, painting, smashing, washing, the garage, the stadium
/// and the moon.
///
/// The 3D part is built from `space3d/` and packed into one offline file,
/// `assets/space/index.html`. Sounds, voice and saving are done by this app.
/// Phones that can't run it get the flat version of the game.
class WorldScreen extends StatefulWidget {
  const WorldScreen({super.key, required this.place, this.level = 0});

  final World place;
  final int level;

  static List<dynamic> _truck(int slot) =>
      jsonDecode(MyTruck.load(slot).encode()) as List<dynamic>;

  /// Everything the 3D game needs to know to start.
  static Map<String, Object> setup(World place, int level) => {
        'mode': place.name,
        'player': kPlayerName,
        'tier': Progress.spaceTier,
        'names': [firstNames, lastNames],
        'truck': _truck(Progress.mySlot.clamp(0, kMyTruckSlots - 1)),
        'paints': {
          for (var i = 0; i < truckLevels.length; i++) '$i': Progress.paints(i),
        },
        'args': {
          'level': level,
          if (place == World.build) 'paints': Progress.paints(level),
          'slot': Progress.mySlot.clamp(0, kMyTruckSlots - 1),
          'crew': [for (var i = 0; i < kMyTruckSlots; i++) _truck(i)],
        },
      };

  @override
  State<WorldScreen> createState() => _WorldScreenState();
}

class _WorldScreenState extends State<WorldScreen> {
  late final WebViewController _web;
  bool _leaving = false;
  bool _engine = false;
  bool _typing = false;

  static const _sounds = {
    'boing', 'boom', 'bubble', 'cheer', 'clunk', 'crack', 'crunch', 'ding',
    'firework', 'honk', 'laser', 'mega', 'pop', 'ratchet', 'rawr', 'rev',
    'scrub', 'splat', 'spray', 'squeak', 'tap', 'thump', 'whoosh', 'yay',
  };

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF0B0F2A))
      ..setNavigationDelegate(NavigationDelegate(
        // The game is one local page. It never goes anywhere else.
        onNavigationRequest: (r) => r.url.startsWith('file:')
            ? NavigationDecision.navigate
            : NavigationDecision.prevent,
      ))
      ..addJavaScriptChannel('Game', onMessageReceived: (m) => _hear(m.message))
      ..loadFlutterAsset('assets/space/index.html');
  }

  @override
  void dispose() {
    Sfx.engineStop();
    Voice.stop();
    super.dispose();
  }

  void _hear(String message) {
    if (!mounted || _leaving) return;
    final m = jsonDecode(message) as List;
    switch (m[0]) {
      case 'ready':
        _web.runJavaScript('startGame('
            '${jsonEncode(WorldScreen.setup(widget.place, widget.level))})');
      case 'sfx':
        if (_sounds.contains(m[1])) {
          Sfx.play(m[1] as String, volume: (m[2] as num).toDouble());
        }
      case 'say':
        Voice.say(m[1] as String);
      case 'cheer':
        Voice.cheerBuild();
      case 'engine':
        final power = (m[1] as num).toDouble();
        if (power < 0) {
          if (_engine) Sfx.engineStop();
          _engine = false;
        } else {
          if (!_engine) Sfx.engineStart();
          _engine = true;
          Sfx.engineSet(power);
        }
      case 'buzz':
        HapticFeedback.mediumImpact();
      case 'done':
        Progress.markDone((m[1] as num).toInt());
      case 'paint':
        Progress.savePaints((m[1] as num).toInt(), m[2] as String);
      case 'truck':
        // Only save what we can read back.
        final data = m[2] as String;
        if (MyTruck.decode(data) != null) {
          Progress.saveMyTruck((m[1] as num).toInt(), data);
        }
      case 'slot':
        Progress.saveMySlot((m[1] as num).toInt());
      case 'snap':
        Progress.savePhoto(m[1] as String, m[2] as String);
      case 'name':
        unawaited(_typeName(m[2] as String));
      case 'puzzle':
        _swap(const PuzzleScreen(puzzleIndex: 0));
      case 'tier':
        // This phone is a bit slow: start lighter next time.
        Progress.saveSpaceTier((m[1] as num).toInt());
      case 'home':
        _leaving = true;
        Navigator.of(context).pop();
      case 'fail':
        _useFlat();
    }
  }

  void _swap(Widget screen) {
    _leaving = true;
    Navigator.of(context)
        .pushReplacement(MaterialPageRoute(builder: (_) => screen));
  }

  /// 3D didn't work here: remember that, and play the flat version.
  void _useFlat() {
    Progress.saveFlat();
    final mine = MyTruck.load(Progress.mySlot);
    _swap(switch (widget.place) {
      World.garage => const GarageScreen(),
      World.build => GameScreen(levelIndex: widget.level),
      World.show || World.space => StadiumScreen(truck: mine),
    });
  }

  Future<void> _typeName(String now) async {
    if (_typing) return;
    _typing = true;
    var text = now;
    final name = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        scrollable: true,
        title: Text('Type a truck name',
            style: fredoka(24, color: const Color(0xFF4E342E))),
        content: TextFormField(
          initialValue: now,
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
    _typing = false;
    if (!mounted || name == null) return;
    await _web.runJavaScript('setName(${jsonEncode(name.trim())})');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      resizeToAvoidBottomInset: false,
      backgroundColor: const Color(0xFF0B0F2A),
      body: SizedBox.expand(child: WebViewWidget(controller: _web)),
    );
  }
}
