; Hooked into the NSIS installer template (see nsis/installer.nsi).
;
; The installer cannot tell an upgrade from a first install unless it is passed
; /UPDATE, and a manual run of the setup program does not pass it. So every
; update walks the first-install path, which creates a desktop shortcut the
; user may have deleted on purpose. Record what is on disk before the files are
; copied and tell the installer not to create one in that case.
;
; $NoShortcutMode is the template's own switch (also set by /NS); the finish
; page reads it to leave its checkbox clear, and CreateOrUpdateDesktopShortcut
; returns early on it.
!macro NSIS_HOOK_PREINSTALL
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    ${IfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
      StrCpy $NoShortcutMode 1
    ${EndIf}
  ${EndIf}
!macroend

; The app registers a logon task ("KestrelWatchdog") for its watchdog process,
; and older builds baked the absolute exe path of *that* install into it. Left
; behind, the task survives an uninstall/reinstall and still points at a binary
; that no longer exists, while the settings page (which only checked that the
; task name existed) kept claiming the watchdog was installed.
;
; Skip it on /UPDATE: the same uninstaller runs while upgrading, and the task
; must survive that. Deletion is best-effort -- a per-user uninstall cannot
; always delete a task an elevated run created.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    ExecShell "open" "$SYSDIR\schtasks.exe" "/Delete /F /TN KestrelWatchdog" SW_HIDE
  ${EndIf}
!macroend