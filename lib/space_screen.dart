import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'my_truck.dart';
import 'progress.dart';
import 'sfx.dart';
import 'voice.dart';

/// Space Smash: his own truck in a real 3D world.
///
/// The 3D part is built from `space3d/` and packed into one offline file,
/// `assets/space/index.html`. Sounds and voice are played by this app.
class SpaceScreen extends StatefulWidget {
  const SpaceScreen({super.key, required this.truck});

  final MyTruck truck;

  /// What the 3D game needs to build his truck.
  static Map<String, Object> setup(MyTruck t) => {
        'truck': [
          t.color, t.pattern.index, t.face.index, t.top.index, t.wheels.index,
        ],
        'player': kPlayerName,
        'tier': Progress.spaceTier,
      };

  @override
  State<SpaceScreen> createState() => _SpaceScreenState();
}

class _SpaceScreenState extends State<SpaceScreen> {
  late final WebViewController _web;
  bool _leaving = false;

  static const _sounds = {
    'boing', 'boom', 'crack', 'crunch', 'laser', 'mega', 'rev', 'thump',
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
    Sfx.engineStart();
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
        _web.runJavaScript(
            'startGame(${jsonEncode(SpaceScreen.setup(widget.truck))})');
      case 'sfx':
        if (_sounds.contains(m[1])) {
          Sfx.play(m[1] as String, volume: (m[2] as num).toDouble());
        }
      case 'say':
        Voice.say(m[1] as String);
      case 'engine':
        Sfx.engineSet((m[1] as num).toDouble());
      case 'buzz':
        HapticFeedback.mediumImpact();
      case 'tier':
        // This phone is a bit slow: start lighter next time.
        Progress.saveSpaceTier((m[1] as num).toInt());
      case 'home':
        _leave();
      case 'fail':
        Progress.saveSpaceTier(3);
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Space Smash could not start its 3D graphics.')));
        _leave();
    }
  }

  void _leave() {
    _leaving = true;
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0B0F2A),
      body: SizedBox.expand(child: WebViewWidget(controller: _web)),
    );
  }
}
