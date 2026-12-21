import 'dart:math' as math;

import 'package:flutter_tts/flutter_tts.dart';

/// Who's playing. Change this to use a different name in the cheers.
const String kPlayerName = 'Isaiah';

/// Spoken cheers, using the phone's own text-to-speech voice.
class Voice {
  Voice._();

  static final FlutterTts _tts = FlutterTts();
  static final math.Random _rnd = math.Random();

  static Future<void> init() async {
    try {
      await _tts.setLanguage('en-US');
      await _tts.setSpeechRate(0.45);
      await _tts.setPitch(1.2);
      await _tts.setVolume(1.0);
    } catch (_) {}
  }

  static void say(String text) {
    () async {
      try {
        await _tts.stop();
        await _tts.speak(text);
      } catch (_) {}
    }();
  }

  static void stop() {
    () async {
      try {
        await _tts.stop();
      } catch (_) {}
    }();
  }

  /// A random cheer for finishing a build.
  static void cheerBuild() {
    const lines = [
      'Great job, $kPlayerName!',
      'You did great!',
      'Awesome building, $kPlayerName!',
      'Great job!',
      'Wow, you built it!',
    ];
    say(lines[_rnd.nextInt(lines.length)]);
  }
}
