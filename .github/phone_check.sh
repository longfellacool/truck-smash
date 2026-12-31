#!/bin/bash
# Installs the app on a virtual phone, opens Space Smash and takes pictures.
set -x
O=/tmp/shots/android; mkdir -p $O
adb install -r build/app/outputs/flutter-apk/app-release.apk
adb shell settings put system accelerometer_rotation 0
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell am force-stop com.google.android.apps.nexuslauncher
adb logcat -G 16M
adb logcat -c
adb shell monkey -p com.chrisesquivel.truck_smash -c android.intent.category.LAUNCHER 1
sleep 30; adb exec-out screencap -p > $O/1-home.png
read W H < <(python3 -c "import struct;d=open('$O/1-home.png','rb').read(24);print(*struct.unpack('>II',d[16:24]))")
adb shell input tap $((W*20/100)) $((H*55/100))
sleep 25; adb exec-out screencap -p > $O/2-loading.png
sleep 70; adb exec-out screencap -p > $O/2-space.png
for i in 1 2 3 4; do adb shell input tap $((W*88/100)) $((H*78/100)); sleep 3; done
adb exec-out screencap -p > $O/3-zap.png
sleep 30; adb exec-out screencap -p > $O/4-later.png
adb shell input tap $((W*4/100)) $((H*10/100)); sleep 10; adb exec-out screencap -p > $O/5-back.png
# The garage is the second card, then the first truck after a swipe.
adb shell input tap $((W*60/100)) $((H*55/100)); sleep 75; adb exec-out screencap -p > $O/6-garage.png
adb shell input tap $((W*4/100)) $((H*10/100)); sleep 10; adb exec-out screencap -p > $O/7-back.png
adb shell input swipe $((W*85/100)) $((H*60/100)) $((W*10/100)) $((H*60/100)) 1500; sleep 3; adb exec-out screencap -p > $O/8-cards.png
adb shell input tap $((W*60/100)) $((H*55/100)); sleep 80; adb exec-out screencap -p > $O/9-build.png
adb shell dumpsys meminfo com.chrisesquivel.truck_smash | head -40 > $O/mem.txt
adb logcat -d -b all > /tmp/full.txt
grep -E " (chromium|AndroidRuntime) *:" /tmp/full.txt | grep -v primcount | tail -60 > $O/log.txt
grep -iE "lowmemorykiller|killinfo|am_kill|am_anr|am_crash|am_proc_died|Fatal signal|backtrace|Abort message|watchdog|surfaceflinger.*(died|crash)|emuglConfig|RenderEngine|init *: (Service|Untracked)" /tmp/full.txt | tail -80 > $O/system.txt
true
