@echo off
chcp 65001 >nul
cd /d "%~dp0"

:MENU
cls
echo ============================================================
echo        TRAM IELTS - KIEM TRA WEB TU DONG TANG 1 (0 TOKEN)
echo ============================================================
echo   [1] Quet nhanh code TREN MAY (truoc khi deploy) - KHUYEN DUNG
echo   [2] Quet truc tiep web LIVE (ielts-test15)
echo   [3] Chi quet kho de JSON & gioi han tu (sieu nhanh 1 giay)
echo   [0] Thoat
echo ============================================================
choice /c 1230 /n /m "Bam phim chon (1, 2, 3 hoac 0): "

if errorlevel 4 goto EXIT
if errorlevel 3 goto RUN_STATIC
if errorlevel 2 goto RUN_LIVE
if errorlevel 1 goto RUN_LOCAL

:RUN_LOCAL
echo.
echo Dang quet code tren may bang Chrome ngam (ton 0 token AI)...
node tools\student-qa.mjs
goto DONE

:RUN_LIVE
echo.
echo Dang quet truc tiep link live https://tramielts9-max.github.io/ielts-test15/ ...
node tools\student-qa.mjs --url=https://tramielts9-max.github.io/ielts-test15/
goto DONE

:RUN_STATIC
echo.
echo Dang quet toan bo kho de JSON, dap an & gioi han tu...
node tools\student-qa.mjs --static-only
goto DONE

:DONE
echo.
echo ============================================================
echo  Bao cao gon da luu tai: tools\last-qa-report.txt
echo  Neu co LOI, copy file do gui AI sua trong 1 not nhac!
echo ============================================================
pause >nul
goto EXIT

:EXIT
exit
