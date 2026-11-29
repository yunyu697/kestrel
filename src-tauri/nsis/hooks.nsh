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
