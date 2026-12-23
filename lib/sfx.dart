import 'package:audioplayers/audioplayers.dart';

/// Tiny sound helper. Every call is fire-and-forget; a sound problem must
/// never stop the game.
class Sfx {
  Sfx._();

  static final List<AudioPlayer> _pool =
      List.generate(6, (_) => AudioPlayer());
  static int _next = 0;

  /// Turned on by tests, which have no sound.
  static bool muted = false;

  static final AudioPlayer _engine = AudioPlayer();
  static bool _engineOn = false;
  static double _lastRate = -1;

  static Future<void> init() async {
    if (muted) return;
    for (final p in _pool) {
      try {
        await p.setReleaseMode(ReleaseMode.stop);
      } catch (_) {}
    }
  }

  static void play(String name, {double volume = 1.0}) {
    if (muted) return;
    final p = _pool[_next];
    _next = (_next + 1) % _pool.length;
    () async {
      try {
        await p.stop();
        await p.play(AssetSource('sounds/$name.wav'), volume: volume);
      } catch (_) {}
    }();
  }

  /// Quiet the engine while the app is in the background.
  static void appHidden() {
    if (!muted && _engineOn) _engine.pause().ignore();
  }

  static void appShown() {
    if (!muted && _engineOn) _engine.resume().ignore();
  }

  static void engineStart() {
    if (muted) return;
    () async {
      try {
        await _engine.setReleaseMode(ReleaseMode.loop);
        await _engine.play(AssetSource('sounds/engine.wav'), volume: 0.25);
        _engineOn = true;
        _lastRate = -1;
      } catch (_) {}
    }();
  }

  /// [power] goes from 0 (idle) to 1 (full speed).
  static void engineSet(double power) {
    if (!_engineOn) return;
    final rate = 0.8 + power * 0.9;
    if ((rate - _lastRate).abs() < 0.06) return;
    _lastRate = rate;
    _engine.setPlaybackRate(rate).ignore();
    _engine.setVolume(0.25 + 0.45 * power).ignore();
  }

  static void engineStop() {
    if (muted) return;
    _engineOn = false;
    _engine.stop().ignore();
  }
}
