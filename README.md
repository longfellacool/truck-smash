# Truck Smash

A monster truck game for little builders (made for a 4-year-old).

Each truck goes through four steps:

1. **Build** – drag the parts (tyres, body, cab, roll bar, flames…) onto the truck shape. They snap into place.
2. **Bolt** – tap or twist the glowing bolts with a finger until they click tight. Then the engine revs.
3. **Paint** – pick a colour blob and tap (or rub) the body, cab, rims and more.
4. **Smash** – hold the green **GO** pedal, tap the orange arrow to jump, fly off ramps and crush junk cars. Reach the checkered flag and the truck blows apart in a big cartoon BOOM, then cheers "Great job, Isaiah! Smash on!" and wins a star.

Finishing a build gets a spoken cheer too (it uses the phone's own text-to-speech voice). To change the name, edit `kPlayerName` in `lib/voice.dart`.

### All in 3D

The whole game is in real 3D: building, bolting, painting, the smash track, the truck wash, the garage, the stadium and **Space Smash** on the moon. Trucks use PBR materials (metal, rubber, glass, rust, mud) and 14 skins: gloss, rainbow, lava, tiger, spots, stars, carbon, camo, flames, gator, rust, galaxy, chrome and gold.

The 3D code is in `space3d/` (three.js). After changing it, run `npm install && npm run build` in that folder: it packs everything into `assets/space/index.html`, which works offline. `node shoot.mjs` plays it and takes pictures, `node pictures.mjs` retakes the home screen and puzzle photos. Slower phones step down to lighter graphics by themselves. A phone that can't run 3D at all gets the flat version of the game (the other screens in `lib/`).

### Make a Truck and the Truck Show

- **Make a Truck** – pick a colour, pattern, face, topper and silly wheels, or roll the dice. Tap the two name words to mix a silly name (the phone says it out loud). Grown-ups can press and hold the name to type one. Three trucks are saved.
- **Truck Show** – free play in a stadium with no timer and no losing. Drop cars, melons, donuts, ducks, presents and eggs from the sky and drive over them. Tap the truck for a backflip, tap the sky for fireworks. The voice counts smashes, and at eight the truck goes MEGA. Eggs hatch baby dinos that follow the truck.
- **Truck wash** – the smash track has mud puddles now. Afterwards he scrubs the truck with a sponge and hoses it off.

There are 6 trucks, each one with a few more parts than the last. After truck 6 come 4 monster truck jigsaw puzzles with 4, 6, 9 and 12 pieces. No ads, no internet, no in-app purchases, no tracking.

Coded by Chris Esquivel.

## Get the app on your phone

Every push to `main` builds a new APK automatically (GitHub Actions):

1. Open the repo's **Releases** page (right side of the repo page on GitHub).
2. On the newest "Truck Smash build", download **app-release.apk** on the Android phone.
3. Open it and allow "install from this source" when Android asks.

The same APK is also attached to each run on the **Actions** tab.

### Updates

When a newer build is on GitHub, the home screen shows a green **New update!** button. A grown-up presses and holds it; the app downloads the new version itself (with a progress bar) and opens Android's "update this app?" screen. Tap **Update** and it installs over the old one, keeping stars and paint jobs. The very first time, Android asks to allow Truck Smash to install apps; turn that on once.

Updates only install over the old app when every build is signed with the same key. That key is stored in the repo secret `DEBUG_KEYSTORE_B64` (Settings → Secrets and variables → Actions). Don't delete it. If it's ever lost, uninstall the app once and install the newest build fresh.

## Run it from Android Studio

Needs Flutter 3.24 or newer.

```bash
flutter create --platforms=android --org com.chrisesquivel --project-name truck_smash .
flutter pub get
flutter run
```

The first command only adds the `android/` folder; it does not touch the game code. (That folder is not kept in git; the build robot makes it fresh each time.)

## Where things are

| File | What it does |
|---|---|
| `lib/trucks.dart` | The 6 trucks, their parts and all the truck drawing |
| `lib/game_screen.dart` | Build, bolt and paint steps |
| `lib/smash_screen.dart` | The driving and smashing game |
| `space3d/src/` | The 3D game: `truck.js`, `pbr.js` (materials and skins), and one file per place |
| `lib/world_screen.dart` | Opens the 3D game, plays its sounds and saves |
| `lib/my_truck.dart` | Home-made trucks: colours, faces, toppers, names |
| `lib/garage_screen.dart` | Make a Truck |
| `lib/stadium_screen.dart` | The Truck Show |
| `lib/wash_screen.dart` | Mud and the truck wash |
| `test/play_test.dart` | Plays the game automatically before every release |
| `lib/puzzle_screen.dart` | The 4 jigsaw puzzles and their pictures |
| `lib/home_screen.dart` | Truck picker with stars |
| `lib/scenery.dart` | Sky, hills and dirt track |
| `lib/sfx.dart` | Sound effects (files in `assets/sounds/`) |
| `android_res/` | App icon (regular and adaptive) |

Want a new truck? Add one to `truckLevels` in `lib/trucks.dart`. Want a longer track? Edit the car and ramp lists at the top of `_SmashScreenState`.

Font: Fredoka (SIL Open Font License, see `assets/fonts/OFL.txt`). Sounds were generated for this project.
