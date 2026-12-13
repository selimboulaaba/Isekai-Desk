' Recreates the "Isekai Desk" shortcut in the Play folder for wherever the folder is now
' (Windows shortcuts store absolute paths, so a moved folder needs this once).
Option Explicit
Dim sh, fso, game, play, lnk
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
game = fso.GetParentFolderName(WScript.ScriptFullName)
play = fso.GetParentFolderName(game)
Set lnk = sh.CreateShortcut(fso.BuildPath(play, "Isekai Desk.lnk"))
lnk.TargetPath = fso.BuildPath(game, "Isekai Desk.exe")
lnk.WorkingDirectory = game
lnk.IconLocation = fso.BuildPath(game, "resources\app\build\icon.ico") & ",0"
lnk.Description = "Play Isekai Desk"
lnk.Save
MsgBox "The Isekai Desk shortcut is fixed.", vbInformation, "Isekai Desk"
