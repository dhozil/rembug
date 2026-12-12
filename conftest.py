"""Test-environment compatibility shims.

1. On Windows, genlayer-test's direct loader deletes the temporary stdin file
   right after `os.dup2(fd, 0)`, which Windows refuses (the handle is still
   open). We replace that helper with an equivalent one that keeps the file
   alive for the process lifetime.

Nothing here changes contract behaviour; it only makes the in-memory test VM
usable on Windows.
"""

import os
import tempfile

import gltest.direct.loader as _loader

_TEMP_FILES = []


def _inject_message_to_fd0_windows(vm) -> None:
    from genlayer.py import calldata
    from genlayer.py.types import Address

    sender_addr = vm.sender
    if isinstance(sender_addr, bytes):
        sender_addr = Address(sender_addr)

    contract_addr = vm._contract_address
    if isinstance(contract_addr, bytes):
        contract_addr = Address(contract_addr)

    origin_addr = vm.origin
    if isinstance(origin_addr, bytes):
        origin_addr = Address(origin_addr)

    message_data = {
        "contract_address": contract_addr,
        "sender_address": sender_addr,
        "origin_address": origin_addr,
        "stack": [],
        "value": vm._value,
        "datetime": vm._datetime,
        "is_init": False,
        "chain_id": vm._chain_id,
        "entry_kind": 0,
        "entry_data": b"",
        "entry_stage_data": None,
    }

    encoded = calldata.encode(message_data)
    fd, path = tempfile.mkstemp()
    _TEMP_FILES.append(path)
    try:
        os.write(fd, encoded)
        os.lseek(fd, 0, os.SEEK_SET)
        vm._original_stdin_fd = os.dup(0)
        os.dup2(fd, 0)
    finally:
        os.close(fd)


if os.name == "nt":
    _loader._inject_message_to_fd0 = _inject_message_to_fd0_windows
