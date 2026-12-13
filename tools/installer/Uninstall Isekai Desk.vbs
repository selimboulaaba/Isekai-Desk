' Removes the installed Isekai Desk (program files, shortcuts, Settings > Apps entry).
' Saves in %APPDATA%\Isekai Desk are kept.
Option Explicit

Const APP = "Isekai Desk"
Dim sh, fso, dest, startMenu, desktopLnk

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

If MsgBox("Uninstall " & APP & "? Your saves are kept.", vbYesNo + vbQuestion, APP) <> vbYes Then WScript.Quit 0

dest = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\" & APP)
startMenu = fso.BuildPath(sh.SpecialFolders("Programs"), APP)
desktopLnk = fso.BuildPath(sh.SpecialFolders("Desktop"), APP & ".lnk")

sh.Run "taskkill /f /im """ & APP & ".exe""", 0, True
WScript.Sleep 800

On Error Resume Next
If fso.FileExists(desktopLnk) Then fso.DeleteFile desktopLnk, True
If fso.FolderExists(startMenu) Then fso.DeleteFolder startMenu, True
sh.RegDelete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\IsekaiDesk\"
If fso.FolderExists(dest) Then fso.DeleteFolder dest, True
On Error GoTo 0

MsgBox APP & " was uninstalled.", vbInformation, APP
