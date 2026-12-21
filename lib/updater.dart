import 'dart:convert';
import 'dart:io';

/// Checks GitHub for a newer Truck Smash build.
class Updater {
  Updater._();

  /// Set by the build robot (`--dart-define=BUILD_NUMBER=...`). 0 on a
  /// local build, which never asks for updates.
  static const int currentBuild = int.fromEnvironment('BUILD_NUMBER');

  static const _api =
      'https://api.github.com/repos/longfellacool/truck-smash/releases/latest';

  /// Returns the download link of a newer build, or null.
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
      return json['html_url']?.toString();
    } catch (_) {
      return null;
    } finally {
      client.close();
    }
  }
}
