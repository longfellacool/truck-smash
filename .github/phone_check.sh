#!/bin/bash
# Installs the app on a virtual phone, opens a truck and the garage, and takes pictures.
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
N=0
# Waits until the next 3D place is open (up to 260 seconds), then takes a picture.
opened() { for i in $(seq 1 130); do c=$(adb logcat -d -s chromium | grep -c "space mode"); [ "$c" -gt "$N" ] && break; sleep 2; done; N=$c; sleep 12; adb exec-out screencap -p > $O/$1.png; }
home() { adb shell input tap $((W*78/1000)) $((H*12/100)); sleep 8; }
adb shell input swipe $((W*85/100)) $((H*60/100)) $((W*10/100)) $((H*60/100)) 1500; sleep 3; adb exec-out screencap -p > $O/2-cards.png
adb shell input tap $((W*75/100)) $((H*55/100)); opened 3-build; home
adb shell input swipe $((W*10/100)) $((H*60/100)) $((W*90/100)) $((H*60/100)) 300; sleep 4; adb exec-out screencap -p > $O/4-back.png
# Leaving while the garage is still loading must not spoil the truck's picture.
adb shell input tap $((W*60/100)) $((H*55/100)); sleep 45; home; adb exec-out screencap -p > $O/5-early.png
adb shell input tap $((W*60/100)) $((H*55/100)); opened 6-garage; home; adb exec-out screencap -p > $O/7-back.png
adb shell dumpsys meminfo com.chrisesquivel.truck_smash | head -40 > $O/mem.txt
adb logcat -d -b all > /tmp/full.txt
grep -E " (chromium|AndroidRuntime) *:" /tmp/full.txt | grep -v primcount | tail -60 > $O/log.txt
grep -iE "lowmemorykiller|killinfo|am_kill|am_anr|am_crash|am_proc_died|Fatal signal|backtrace|Abort message|watchdog|surfaceflinger.*(died|crash)|emuglConfig|RenderEngine|init *: (Service|Untracked)" /tmp/full.txt | tail -80 > $O/system.txt
true
