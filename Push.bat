@echo off
setlocal
cd /d "%~dp0"

git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo ERROR: This folder is not a Git repository.
  goto :finish
)

git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo ERROR: Git remote "origin" is not configured.
  goto :finish
)

for /f "delims=" %%B in ('git branch --show-current') do set "BRANCH=%%B"
if not defined BRANCH (
  echo ERROR: Could not determine the current branch.
  goto :finish
)

echo.
echo Repository: %CD%
echo Branch: %BRANCH%
echo.
git status --short
echo.
git add -A
if errorlevel 1 (
  echo ERROR: Could not stage changes.
  goto :finish
)

git diff --cached --quiet
if errorlevel 1 goto :commit_changes
echo No new changes to commit. Pushing existing commits.
goto :push_changes

:commit_changes
set "COMMIT_MESSAGE="
set /p "COMMIT_MESSAGE=Commit message [Update project]: "
if not defined COMMIT_MESSAGE set "COMMIT_MESSAGE=Update project"
git commit -m "%COMMIT_MESSAGE%"
if errorlevel 1 (
  echo ERROR: Commit failed.
  goto :finish
)

:push_changes
git push -u origin "%BRANCH%"
if errorlevel 1 (
  echo.
  echo ERROR: Push failed. Check your connection, GitHub login, and branch status.
  goto :finish
)

echo.
echo Push completed successfully.

:finish
echo.
pause
endlocal
