@echo off
cd /d "%~dp0"
echo Deploying a separate Studionet test contract with a 300-second claim window.
genlayer deploy --contract contracts\rembug.py --args 100 300 --fee-profile fee-profile.json
