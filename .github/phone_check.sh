#!/bin/bash
# Installs the app on a virtual phone, opens Space Smash and takes pictures.
set -x
O=/tmp/shots/android; mkdir -p $O
adb install -r build/app/outputs/flutter-apk/app-debug.apk
adb shell settings put system accelerometer_rotation 0
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell am force-stop com.google.android.apps.nexuslauncher
adb logcat -c
adb shell monkey -p com.chrisesquivel.truck_smash -c android.intent.category.LAUNCHER 1
sleep 45; adb exec-out screencap -p > $O/1-home.png
read W H < <(python3 -c "import struct;d=open('$O/1-home.png','rb').read(24);print(*struct.unpack('>II',d[16:24]))")
adb shell input tap $((W*20/100)) $((H*55/100))
sleep 25; adb exec-out screencap -p > $O/2-loading.png
sleep 70; adb exec-out screencap -p > $O/2-space.png
for i in 1 2 3 4; do adb shell input tap $((W*88/100)) $((H*78/100)); sleep 3; done
adb exec-out screencap -p > $O/3-zap.png
sleep 30; adb exec-out screencap -p > $O/4-later.png
adb shell input tap $((W*4/100)) $((H*10/100)); sleep 10; adb exec-out screencap -p > $O/5-back.png
adb logcat -d | grep -E " (chromium|flutter|AndroidRuntime|cr_.*) *:|FATAL|Fatal signal|ANR in|Force finishing|Process com.chris|has died" | grep -vE 'primcount|cr_Cronet' | tail -120 > $O/log.txt
true
