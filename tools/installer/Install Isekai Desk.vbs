' Installs Isekai Desk for the current user (no admin rights needed):
'   - copies the game to %LOCALAPPDATA%\Programs\Isekai Desk
'   - adds Desktop and Start-menu shortcuts
'   - adds an entry in Settings > Apps so it can be uninstalled
'   - starts the game
' Saves are not touched (they live in %APPDATA%\Isekai Desk).
Option Explicit

Const APP = "Isekai Desk"
Dim sh, fso, here, src, dest, exe, icon, startMenu, uninstallKey

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

here = fso.GetParentFolderName(WScript.ScriptFullName)
src = fso.BuildPath(here, "files")
dest = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\" & APP)
exe = fso.BuildPath(dest, APP & ".exe")
icon = fso.BuildPath(dest, "resources\app\build\icon.ico")
startMenu = fso.BuildPath(sh.SpecialFolders("Programs"), APP)

If Not fso.FolderExists(src) Then
  MsgBox "The 'files' folder is missing next to this installer.", vbCritical, APP
  WScript.Quit 1
End If

' close a running copy so its files can be replaced
sh.Run "taskkill /f /im """ & APP & ".exe""", 0, True
WScript.Sleep 800

If fso.FolderExists(dest) Then fso.DeleteFolder dest, True
If Not fso.FolderExists(fso.GetParentFolderName(dest)) Then fso.CreateFolder fso.GetParentFolderName(dest)
fso.CopyFolder src, dest, True

If Not fso.FolderExists(startMenu) Then fso.CreateFolder startMenu
MakeShortcut fso.BuildPath(sh.SpecialFolders("Desktop"), APP & ".lnk"), exe, "", icon
MakeShortcut fso.BuildPath(startMenu, APP & ".lnk"), exe, "", icon
MakeShortcut fso.BuildPath(startMenu, "Uninstall " & APP & ".lnk"), "wscript.exe", _
  """" & fso.BuildPath(dest, "Uninstall " & APP & ".vbs") & """", icon

uninstallKey = "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\IsekaiDesk\"
sh.RegWrite uninstallKey & "DisplayName", APP, "REG_SZ"
sh.RegWrite uninstallKey & "DisplayIcon", icon, "REG_SZ"
sh.RegWrite uninstallKey & "Publisher", "Personal fan project", "REG_SZ"
sh.RegWrite uninstallKey & "InstallLocation", dest, "REG_SZ"
sh.RegWrite uninstallKey & "UninstallString", "wscript.exe """ & fso.BuildPath(dest, "Uninstall " & APP & ".vbs") & """", "REG_SZ"
sh.RegWrite uninstallKey & "NoModify", 1, "REG_DWORD"
sh.RegWrite uninstallKey & "NoRepair", 1, "REG_DWORD"

sh.CurrentDirectory = dest
sh.Run """" & exe & """", 1, False

Sub MakeShortcut(lnkPath, target, args, iconPath)
  Dim lnk
  Set lnk = sh.CreateShortcut(lnkPath)
  lnk.TargetPath = target
  lnk.Arguments = args
  lnk.WorkingDirectory = dest
  lnk.IconLocation = iconPath & ",0"
  lnk.Description = APP
  lnk.Save
End Sub
