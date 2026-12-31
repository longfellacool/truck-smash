import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'trucks.dart';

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
