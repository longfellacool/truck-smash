import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'home_screen.dart';
import 'progress.dart';
import 'puzzle_screen.dart';
import 'sfx.dart';
import 'voice.dart';

// Kept so it stays alive for the whole app.
// ignore: unused_element
late final AppLifecycleListener _lifecycle;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  await Progress.init();
  await Sfx.init();
  await loadPuzzlePhotos();
  await Voice.init();
  _lifecycle = AppLifecycleListener(
    onHide: () {
      Sfx.appHidden();
      Voice.stop();
    },
    onShow: Sfx.appShown,
  );
  runApp(const TruckSmashApp());
}

class TruckSmashApp extends StatelessWidget {
  const TruckSmashApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Truck Smash',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        fontFamily: 'Fredoka',
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFFFF7043)),
        useMaterial3: true,
      ),
      home: const HomeScreen(),
    );
  }
}
