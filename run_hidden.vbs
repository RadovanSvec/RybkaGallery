Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\majot\Desktop\antigravity\gallery"
WshShell.Run "cmd.exe /c npx vite preview --host 0.0.0.0 --port 5175", 0, False
