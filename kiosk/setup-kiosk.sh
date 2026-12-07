#!/usr/bin/env bash
set -euo pipefail

# Classroom Kiosk installer for Ubuntu 24.04, GDM3 and GNOME X11.
# prepare -> test the hosted launcher -> enable -> reboot
# Recovery: sudo /usr/local/sbin/classroom-kiosk-control disable

KIOSK_USER=kiosk
KIOSK_HOME=/home/kiosk
KIOSK_URL=https://mrh-swes.github.io/math-things/kiosk/
GDM_CONFIG=/etc/gdm3/custom.conf
GDM_BACKUP=/etc/gdm3/custom.conf.classroom-kiosk-original

as_root() {
  if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi
}
check_system() {
  . /etc/os-release
  if [ "$ID" != ubuntu ] || [ "$VERSION_ID" != 24.04 ]; then
    echo "This installer supports Ubuntu 24.04 only; no changes made." >&2
    exit 1
  fi
  if [ ! -f "$GDM_CONFIG" ]; then
    echo "GDM3 missing at $GDM_CONFIG; refusing to change login." >&2
    exit 1
  fi
}
find_browser() {
  for name in google-chrome google-chrome-stable chromium chromium-browser; do
    if command -v "$name" >/dev/null 2>&1; then command -v "$name"; return 0; fi
  done
  echo "Install Google Chrome or Chromium before continuing." >&2
  return 1
}
prepare() {
  check_system
  local browser
  browser="$(find_browser)"
  echo "Using browser $browser"
  as_root apt-get update
  as_root apt-get install -y gnome-kiosk-script-session wmctrl
  if [ ! -f /usr/share/xsessions/gnome-kiosk-script-xorg.desktop ]; then
    echo "GNOME kiosk X11 session was not installed; stopping." >&2
    exit 1
  fi
  if id "$KIOSK_USER" >/dev/null 2>&1; then
    if ! as_root test -f "$KIOSK_HOME/.local/bin/gnome-kiosk-script"; then
      echo "Another kiosk account already exists; refusing to overwrite it." >&2
      exit 1
    fi
    echo "Updating existing classroom kiosk account."
  else
    as_root adduser --disabled-password --gecos 'Classroom Kiosk' "$KIOSK_USER"
    local secret
    secret="$(python3 -c 'import secrets;print(secrets.token_hex(32))')"
    printf '%s:%s\n' "$KIOSK_USER" "$secret" | as_root chpasswd
    unset secret
  fi
  if id -nG "$KIOSK_USER" | tr ' ' '\n' | grep -qx sudo; then
    echo "The kiosk account has sudo privileges; refusing." >&2
    exit 1
  fi
  # install -d may create intermediate directories as root. GNOME/Xorg
  # must be able to create files in ~/.local/share and ~/.local/state.
  as_root install -d -o "$KIOSK_USER" -g "$KIOSK_USER" -m 700 "$KIOSK_HOME/.local"
  as_root install -d -o "$KIOSK_USER" -g "$KIOSK_USER" -m 755 "$KIOSK_HOME/.local/bin"
  as_root install -d -o "$KIOSK_USER" -g "$KIOSK_USER" -m 700 \
    "$KIOSK_HOME/.local/share" \
    "$KIOSK_HOME/.local/share/xorg" \
    "$KIOSK_HOME/.local/share/keyrings" \
    "$KIOSK_HOME/.local/state" \
    "$KIOSK_HOME/.local/state/wireplumber"
  as_root chown -R "$KIOSK_USER:$KIOSK_USER" "$KIOSK_HOME/.local"
  # Prevent Ubuntu's interactive release-upgrade prompt from appearing in
  # the student kiosk. This override affects kiosk only, never the admin.
  as_root install -d -o "$KIOSK_USER" -g "$KIOSK_USER" -m 700 "$KIOSK_HOME/.config"
  as_root install -d -o "$KIOSK_USER" -g "$KIOSK_USER" -m 700 "$KIOSK_HOME/.config/autostart"
  printf '[Desktop Entry]\nType=Application\nName=Update Notifier (disabled in classroom kiosk)\nHidden=true\n' | \
    as_root tee "$KIOSK_HOME/.config/autostart/update-notifier.desktop" >/dev/null
  as_root chown -R "$KIOSK_USER:$KIOSK_USER" "$KIOSK_HOME/.config"
  # GNOME Initial Setup's 'Welcome' window competes with the classroom
  # browser for the single fullscreen slot in GNOME Kiosk 46.
  # Mark it complete for the disposable kiosk account only.
  as_root install -o "$KIOSK_USER" -g "$KIOSK_USER" -m 600 \
    /dev/null "$KIOSK_HOME/.config/gnome-initial-setup-done"
  local temp
  temp="$(mktemp)"
  cat > "$temp" <<EOF
#!/usr/bin/env bash
set -u
if command -v xset >/dev/null 2>&1; then
  xset s off >/dev/null 2>&1 || true
  xset s noblank >/dev/null 2>&1 || true
  xset -dpms >/dev/null 2>&1 || true
fi
if command -v gsettings >/dev/null 2>&1; then
  gsettings set org.gnome.desktop.session idle-delay 0 >/dev/null 2>&1 || true
  gsettings set org.gnome.desktop.screensaver lock-enabled false >/dev/null 2>&1 || true
fi
# On Caroline, keep the CoolTouch input mapped to its HDMI touchscreen.
# On other machines, change nothing unless this exact controller is present.
if command -v xinput >/dev/null 2>&1 && command -v xrandr >/dev/null 2>&1; then
  if xinput list --name-only | grep -Fxq 'Advanced Silicon S.A CoolTouch(TM) System'; then
    xinput enable 'Advanced Silicon S.A CoolTouch(TM) System' || true
    if xrandr --query | grep -q '^HDMI-3 connected'; then
      xinput map-to-output 'Advanced Silicon S.A CoolTouch(TM) System' HDMI-3 || true
    elif [ "\$(xrandr --query | grep -c ' connected')" -eq 1 ]; then
      xinput map-to-output 'Advanced Silicon S.A CoolTouch(TM) System' \
        "\$(xrandr --query | awk '\$2=="connected" {print \$1; exit}')" || true
    fi
  fi
fi
# On GNOME Kiosk 46, Chrome can fail to fill the display despite --kiosk.
# Request fullscreen through the X11 window manager for our specific page.
force_fullscreen() {
  command -v wmctrl >/dev/null 2>&1 || return 0
  local n id
  for n in {1..30}; do
    while IFS= read -r id; do
      [ -n "\$id" ] || continue
      wmctrl -ir "\$id" -b add,fullscreen >/dev/null 2>&1 || true
    done < <(wmctrl -l 2>/dev/null | grep -F 'Classroom Station' | awk '{print \$1}')
    sleep 1
  done
}
while true; do
  force_fullscreen &
  guard_pid=\$!
  "$browser" --kiosk --start-fullscreen --ozone-platform=x11 --no-first-run --no-default-browser-check \
    --password-store=basic \
    --noerrdialogs --disable-session-crashed-bubble \
    --overscroll-history-navigation=0 \
    --user-data-dir="\$HOME/.config/classroom-kiosk-chrome" \
    "$KIOSK_URL" || true
  kill "\$guard_pid" 2>/dev/null || true
  wait "\$guard_pid" 2>/dev/null || true
  sleep 2
done
EOF
  as_root install -o "$KIOSK_USER" -g "$KIOSK_USER" -m 755 "$temp" "$KIOSK_HOME/.local/bin/gnome-kiosk-script"
  rm -f "$temp"
  as_root install -d -m 755 /var/lib/AccountsService/users
  printf '[User]\nSession=gnome-kiosk-script-xorg\nXSession=gnome-kiosk-script-xorg\nSystemAccount=false\n' |
    as_root tee "/var/lib/AccountsService/users/$KIOSK_USER" >/dev/null
  as_root chmod 644 "/var/lib/AccountsService/users/$KIOSK_USER"
  as_root install -m 755 "$(readlink -f "$0")" /usr/local/sbin/classroom-kiosk-control
  echo "PREPARED; automatic login unchanged."
  echo "Test $KIOSK_URL in Chrome, then run: bash $0 enable"
}
enable() {
  check_system
  if ! as_root test -x "$KIOSK_HOME/.local/bin/gnome-kiosk-script"; then
    echo "Run prepare first." >&2
    exit 1
  fi
  if [ ! -f "$GDM_BACKUP" ]; then as_root cp -p "$GDM_CONFIG" "$GDM_BACKUP"; fi
  as_root python3 - "$GDM_CONFIG" <<'PY'
from pathlib import Path
import re,sys
p=Path(sys.argv[1])
s=p.read_text()
m=re.search(r'^\[daemon\][ \t]*(?:\r?\n|$)',s,re.M)
if not m: raise SystemExit('Missing [daemon] section; login unchanged.')
start=m.end()
n=re.search(r'^\[[^\r\n]+\]',s[start:],re.M)
end=start+n.start() if n else len(s)
section=s[start:end]
section=re.sub(r'^[ \t]*(?:AutomaticLoginEnable|AutomaticLogin)[ \t]*=.*(?:\r?\n|$)','',section,flags=re.M)
p.write_text(s[:start]+'AutomaticLoginEnable=true\nAutomaticLogin=kiosk\n'+section+s[end:])
PY
  echo "ENABLED. Reboot to start the kiosk with no password prompt."
}
disable() {
  check_system
  if [ -f "$GDM_BACKUP" ]; then
    as_root cp -p "$GDM_BACKUP" "$GDM_CONFIG"
    echo "Original login configuration restored. Reboot to apply."
  else
    # A previous/manual installation might have no backup. Safe fallback:
    # disable kiosk autologin without overwriting other GDM settings.
    as_root python3 - "$GDM_CONFIG" <<'PY'
from pathlib import Path
import re, sys
p = Path(sys.argv[1])
s = p.read_text()
m = re.search(r'^\[daemon\][ \t]*(?:\r?\n|$)', s, re.M)
if not m:
    raise SystemExit('Missing [daemon] section; no changes made.')
start = m.end()
next_section = re.search(r'^\[[^\r\n]+\]', s[start:], re.M)
end = start + next_section.start() if next_section else len(s)
section = s[start:end]
section = re.sub(r'^[ \t]*AutomaticLoginEnable[ \t]*=.*(?:\r?\n|$)', '', section, flags=re.M)
section = re.sub(r'^[ \t]*AutomaticLogin[ \t]*=[ \t]*kiosk[ \t]*(?:\r?\n|$)', '', section, flags=re.M)
p.write_text(s[:start] + 'AutomaticLoginEnable=false\n' + section + s[end:])
PY
    echo "Original backup not found; safely disabled automatic kiosk login."
    echo "Other GDM settings were preserved. Reboot to apply."
  fi
}
status() {
  check_system
  echo "Host: $(hostname)"
  if id "$KIOSK_USER" >/dev/null 2>&1; then echo 'Kiosk account exists'; else echo 'No kiosk account'; fi
  if as_root test -x "$KIOSK_HOME/.local/bin/gnome-kiosk-script"; then echo 'Kiosk script installed'; else echo 'No kiosk script'; fi
  if [ -r "$GDM_CONFIG" ]; then
    grep -E '^[[:space:]]*(AutomaticLogin|AutomaticLoginEnable)[[:space:]]*=' "$GDM_CONFIG" || true
  fi
}
case "$*" in
  prepare) prepare ;;
  enable) enable ;;
  disable) disable ;;
  status) status ;;
  *) echo 'Usage: bash setup-kiosk.sh {prepare|enable|disable|status}'; exit 2 ;;
esac
