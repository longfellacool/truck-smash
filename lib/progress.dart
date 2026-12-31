import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'trucks.dart';
import 'updater.dart';

/// Remembers which trucks are finished and how they were painted.
class Progress {
  Progress._();

  static SharedPreferences? _prefs;

  static Future<void> init() async {
    try {
      _prefs = await SharedPreferences.getInstance();
    } catch (_) {
      _prefs = null;
    }
  }

  static String? myTruckData(int slot) => _prefs?.getString('mytruck_$slot');

  static Future<void> saveMyTruck(int slot, String data) async {
    await _prefs?.setString('mytruck_$slot', data);
  }

  /// 0 = all the 3D effects, 3 = lightest (for slower phones).
  static int get spaceTier => (_prefs?.getInt('space_tier') ?? 0).clamp(0, 3);

  static Future<void> saveSpaceTier(int tier) async {
    await _prefs?.setInt('space_tier', tier.clamp(0, 3));
  }

  /// True when this phone couldn't run 3D with this version of the game. The
  /// next update tries again.
  static bool get flat => _prefs?.getInt('flat_build') == Updater.currentBuild;

  static Future<void> saveFlat() async {
    await _prefs?.setInt('flat_build', Updater.currentBuild);
  }

  /// How each truck was painted in 3D: {"body": ["#e53935", 8], ...}.
  static Map<String, dynamic> paints(int level) {
    try {
      return jsonDecode(_prefs?.getString('paint3d_$level') ?? '{}')
          as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }

  static Future<void> savePaints(int level, String json) async {
    await _prefs?.setString('paint3d_$level', json);
  }

  static final Map<String, Uint8List> _photos = {};

  /// A photo of a truck, taken by the 3D game.
  static Uint8List? photo(String key) {
    final got = _photos[key];
    if (got != null) return got;
    final s = _prefs?.getString('photo_$key');
    if (s == null) return null;
    try {
      return _photos[key] = base64Decode(s);
    } catch (_) {
      return null;
    }
  }

  static Future<void> savePhoto(String key, String dataUrl) async {
    final s = dataUrl.substring(dataUrl.indexOf(',') + 1);
    try {
      _photos[key] = base64Decode(s);
      await _prefs?.setString('photo_$key', s);
    } catch (_) {}
  }

  static int get mySlot => _prefs?.getInt('mytruck_slot') ?? 0;

  static Future<void> saveMySlot(int slot) async {
    await _prefs?.setInt('mytruck_slot', slot);
  }

  static bool isDone(int level) => _prefs?.getBool('done_$level') ?? false;

  static Future<void> markDone(int level) async {
    await _prefs?.setBool('done_$level', true);
  }

  static Map<String, Color> colorsFor(int level) {
    final result = <String, Color>{};
    final prefs = _prefs;
    if (prefs == null) return result;
    for (final p in truckLevels[level].parts) {
      final v = prefs.getInt('color_${level}_${p.id}');
      if (v != null) result[p.id] = Color(v);
    }
    return result;
  }

  static Future<void> saveColors(int level, Map<String, Color> colors) async {
    final prefs = _prefs;
    if (prefs == null) return;
    for (final e in colors.entries) {
      await prefs.setInt('color_${level}_${e.key}', e.value.value);
    }
  }
}
