import 'dart:convert';
import 'dart:io';

import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

/// Checks GitHub for a newer Truck Smash build, downloads it inside the app
/// and hands it to Android's installer.
class Updater {
  Updater._();

  /// Set by the build robot (`--dart-define=BUILD_NUMBER=...`). 0 on a
  /// local build, which never asks for updates.
  static const int currentBuild = int.fromEnvironment('BUILD_NUMBER');

  static const _api =
      'https://api.github.com/repos/longfellacool/truck-smash/releases/latest';

  /// Returns the APK link of a newer build, or null.
  static Future<String?> checkForUpdate() async {
    if (currentBuild == 0) return null;
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    try {
      final req = await client.getUrl(Uri.parse(_api));
      req.headers.set('Accept', 'application/vnd.github+json');
      req.headers.set('User-Agent', 'truck-smash-app');
      final res = await req.close().timeout(const Duration(seconds: 10));
      if (res.statusCode != 200) return null;
      final body = await res.transform(utf8.decoder).join();
      final json = jsonDecode(body);
      if (json is! Map) return null;
      final tag = json['tag_name']?.toString() ?? '';
      final latest = int.tryParse(tag.replaceFirst('build-', '')) ?? 0;
      if (latest <= currentBuild) return null;
      final assets = json['assets'];
      if (assets is List) {
        for (final a in assets) {
          if (a is Map && (a['name']?.toString() ?? '').endsWith('.apk')) {
            return a['browser_download_url']?.toString();
          }
        }
      }
      return null;
    } catch (_) {
      return null;
    } finally {
      client.close();
    }
  }

  /// Downloads the APK to the app's cache. [onProgress] gets 0..1.
  /// Returns the file path, or null if it failed.
  static Future<String?> download(
      String url, void Function(double progress) onProgress) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 15);
    try {
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/truck-smash-update.apk');
      final req = await client.getUrl(Uri.parse(url));
      req.headers.set('User-Agent', 'truck-smash-app');
      final res = await req.close();
      if (res.statusCode != 200) return null;
      final total = res.contentLength;
      var received = 0;
      final sink = file.openWrite();
      try {
        await for (final chunk in res) {
          sink.add(chunk);
          received += chunk.length;
          if (total > 0) onProgress(received / total);
        }
      } finally {
        await sink.close();
      }
      if (total > 0 && received < total) return null;
      return file.path;
    } catch (_) {
      return null;
    } finally {
      client.close();
    }
  }

  /// Opens Android's "update this app?" screen for the downloaded file.
  static Future<bool> install(String path) async {
    try {
      final result = await OpenFilex.open(
        path,
        type: 'application/vnd.android.package-archive',
      );
      return result.type == ResultType.done;
    } catch (_) {
      return false;
    }
  }
}
