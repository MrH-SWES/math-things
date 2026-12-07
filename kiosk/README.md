# Classroom Kiosk (Math Things, IMSE, Chess)

Shared launcher: https://mrh-swes.github.io/math-things/kiosk/

This page is a full-screen-friendly, touchscreen-first home screen with three choices:
- Math Things: https://mrh-swes.github.io/math-things/
- IMSE All-in-One: https://mrh-swes.github.io/imse_all_in_one/
- Chess: https://mrh-swes.github.io/chess/

Each app opens in the same browser window, with a persistent Home button. Both new machines and Caroline will load this same hosted launcher, so updating kiosk/index.html updates them all on the next page refresh.

## Ubuntu 24.04 GNOME kiosk setup

This installer is for **Ubuntu 24.04 with GDM3 and Google Chrome or Chromium installed**. It is not an all-Linux installer. Other machines need an OS check before running it. You need an existing administrator account with sudo.

From the administrator desktop, paste:

    mkdir -p ~/classroom-kiosk
    curl -fL https://raw.githubusercontent.com/MrH-SWES/math-things/main/kiosk/setup-kiosk.sh -o ~/classroom-kiosk/setup-kiosk.sh
    less ~/classroom-kiosk/setup-kiosk.sh

Review the script before running it; it installs packages, creates an account, and can change login settings. To prepare without enabling automatic login:

    bash ~/classroom-kiosk/setup-kiosk.sh prepare

Open the shared homepage and try all three tiles and the Home button. Check touchscreen accuracy and the browser fullscreen presentation. Make sure you can reach a text terminal (normally Ctrl+Alt+F3) and sign in with the existing administrator account BEFORE enabling kiosk autologin.

When the tests pass, run:

    bash ~/classroom-kiosk/setup-kiosk.sh enable
    sudo reboot

Expected startup: power on -> automatically log in as separate "kiosk" user -> Google Chrome or Chromium opens the hosted launcher in kiosk mode. The kiosk login requires no password prompt; the kiosk account itself gets a random strong password, not a blank password. The existing administrator account is not modified. Closing Chrome will automatically relaunch it.

## Fix: kiosk signs in and immediately returns to login screen

An earlier installer version could accidentally leave /home/kiosk/.local owned by root. This prevents GNOME Kiosk X11 from writing files such as ~/.local/share/xorg/Xorg.pid-*.log. If boot logs contain Cannot open log file or Permission denied under /home/kiosk/.local, sign in with your administrator account and run:

    sudo chown -R kiosk:kiosk /home/kiosk/.local
    sudo install -d -o kiosk -g kiosk /home/kiosk/.local/share/xorg /home/kiosk/.local/share/keyrings /home/kiosk/.local/state/wireplumber
    sudo -u kiosk test -w /home/kiosk/.local/share/xorg && echo "Kiosk permissions repaired"
    sudo reboot

The shared installer was updated to create these directories with correct ownership. For a new machine, download the current installer rather than using an old copy.

## Safely test a kiosk session before enabling autologin

If you have already repaired the kiosk account and installed the current setup script, you can test the actual GNOME kiosk session **without** changing boot behavior. From your existing administrator desktop, run:

    sudo passwd kiosk

Choose a temporary manual-login password for kiosk. Use Ubuntu's Switch User action (do not reboot or enable autologin yet), select kiosk, and choose **Kiosk Script Session (X11 Display Server)** using the gear icon on the login screen if it isn't already selected. Sign in with that password. Confirm Chrome opens the hosted three-app launcher, the Home button works, the touchscreen works, and no keyring/upgrade dialogs appear.

To escape a failed test, press Ctrl+Alt+F3, log in as your administrator account, and run:

    sudo loginctl terminate-user kiosk

If the kiosk runs correctly, return to the administrator desktop and run the current installer with enable, then reboot. Autologin bypasses the account password prompt. Keep the kiosk account unprivileged.

### CoolTouch on Caroline

The current installer recognizes Caroline's **Advanced Silicon S.A CoolTouch(TM) System** and automatically maps it to HDMI-3 (or the only connected monitor if there is exactly one and HDMI-3 isn't present). Other touchscreen models are unaffected and may need their own mapping.

## Chrome maintenance and fullscreen on Ubuntu 24.04

Chrome for Linux is updated from your Ubuntu administrator account, not by using the browser's in-app update download. Switch from the manual kiosk session back to your administrator desktop (on Caroline, Ctrl+Alt+F2 usually switches back to the original will session), open Terminal and run:

    sudo apt update
    sudo apt install --only-upgrade google-chrome-stable

If Chrome says there is no upgrade candidate, inspect your Google Chrome APT repository configuration before installing a downloaded .deb; older Ubuntu upgrades sometimes leave Google's package source disabled. An administrator can install the official downloaded .deb if needed.

On GNOME Kiosk 46 (Ubuntu 24.04), the latest shared installer now installs wmctrl, launches Chrome with --start-fullscreen, and asks the X11 window manager to fullscreen the specific window titled "Classroom Station". GNOME Kiosk's window-config.ini was not introduced until GNOME 48, so do not rely on that feature on Ubuntu 24.04. The normal F11 key can be used as a temporary test if Chrome opens windowed.

After pulling the latest setup-kiosk.sh and running prepare, the kiosk account must log out and sign back in for the newly installed startup script to take effect. From a separate administrator session:

    sudo loginctl terminate-user kiosk

Then switch to kiosk manually and verify the launch, touch, Home button, and Chrome version before enabling automatic login again.

## Fix: Classroom Chrome launches as a small window with a Welcome dialog behind it

GNOME Kiosk 46 may allow GNOME Initial Setup to display a first-login Welcome window on a new kiosk account. This can compete with the browser's fullscreen request. The current installer now stamps /home/kiosk/.config/gnome-initial-setup-done to prevent that onboarding screen for kiosk only.

For an already-prepared workstation, from the administrator session:

    sudo install -o kiosk -g kiosk -m 600 /dev/null /home/kiosk/.config/gnome-initial-setup-done
    sudo loginctl terminate-user kiosk

Then Switch User and sign into kiosk again. Closing the old kiosk session is necessary because the Welcome dialog is already running; the stamp prevents it on the next login. Test fullscreen and touch before enabling automatic login.

## Fix: prepare says "Another kiosk account already exists" and enable says "Run prepare first"

On older installer versions, the launcher check was performed as the regular administrator user. When /home/kiosk is mode 750, this check falsely fails even if the launcher exists. Download the current setup-kiosk.sh from GitHub and rerun prepare, then enable. The updated script performs these checks with administrative privileges and works with a previously prepared kiosk account. Do not delete or recreate the existing account.

## Undo automatic login

From a text terminal or another administrator session:

    sudo /usr/local/sbin/classroom-kiosk-control disable
    sudo reboot

This restores the original GDM configuration backed up at /etc/gdm3/custom.conf.classroom-kiosk-original. It does not delete the kiosk account.

If you installed an older kiosk version and the recovery command says the original GDM backup is missing, log in as your administrator at Ctrl+Alt+F3 and disable automatic login manually:

    sudo cp -a /etc/gdm3/custom.conf /etc/gdm3/custom.conf.before-recovery
    sudo sed -i -e 's/^AutomaticLoginEnable=true/AutomaticLoginEnable=false/' -e 's/^AutomaticLogin=kiosk/#AutomaticLogin=kiosk/' /etc/gdm3/custom.conf
    sudo reboot

The current installer no longer refuses recovery just because the backup is missing. Chrome now also uses the basic password store in the isolated student account to avoid prompting for a GNOME keyring on startup. Do not save personal or school credentials in this kiosk browser. If the key combination does not reach a terminal on your device, arrange another administrator recovery method before enabling autologin.

Show setup status:

    sudo /usr/local/sbin/classroom-kiosk-control status

## Important limits

- Requires internet access for the three hosted applications. No offline content is bundled.
- The GNOME kiosk session and Chrome --kiosk hide the normal desktop, but this is **not** a hardened website allowlist. A determined person with a keyboard or browser features may still navigate beyond the three apps. For an administratively managed school device, apply separate network/browser policies and physical-access controls.
- User data and app state may reset when an iframe is closed or the browser restarts. Do not depend on this kiosk for saved student work.
- The installer intentionally does not hard-code a hostname or administrator username. On Ubuntu versions or desktop environments other than the supported configuration, stop and adapt the script instead of forcing it to run.
- This folder does not change the existing Math Things launcher or any of the three application repositories.

## Updating

To change the kiosk homepage for every station, update kiosk/index.html in this repository. Devices already running the kiosk may need the page refreshed or Chrome restarted before the new design appears.

To update the installer on a new Ubuntu 24.04 machine, download setup-kiosk.sh again before running it.
