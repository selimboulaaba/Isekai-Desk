Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
' Runs the development copy of Isekai Desk without a console window.
sh.Run """node_modules\electron\dist\electron.exe"" .", 0, False
