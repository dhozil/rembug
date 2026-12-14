@echo off
cd /d "%~dp0"
genlayer deploy --contract contracts\rembug.py --args 100 1209600 --fee-profile fee-profile.json
