; Hooked into the NSIS installer template (see nsis/installer.nsi).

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
