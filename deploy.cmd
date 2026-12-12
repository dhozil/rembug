@echo off
cd /d "%~dp0"
genlayer deploy --contract contracts\rembug.py --args 100 --fees "{\"distribution\":{\"leaderTimeunitsAllocation\":\"100\",\"validatorTimeunitsAllocation\":\"200\",\"appealRounds\":\"0\",\"executionBudgetPerRound\":\"25000000000000000\",\"executionConsumed\":\"0\",\"totalMessageFees\":\"0\",\"rotations\":[\"3\"],\"maxPriceGenPerTimeUnit\":\"2\",\"storageFeeMaxGasPrice\":\"300000000\",\"receiptFeeMaxGasPrice\":\"300000000\"},\"feeValue\":\"100000000000010352\"}"
