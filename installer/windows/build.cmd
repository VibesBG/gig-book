@echo off
rem Builds GigBookSetup.exe with the C# compiler that ships with Windows (.NET Framework 4.8). No SDK needed.
cd /d "%~dp0"
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /out:GigBookSetup.exe /win32icon:gigbook.ico /resource:gigbook.ico,gigbook.ico /resource:logo.png,logo.png /r:System.Windows.Forms.dll /r:System.Drawing.dll GigBookSetup.cs
